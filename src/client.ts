/**
 * REST client — `fetch`-based, runtime-agnostic (Node 18+, Bun, Deno, Workers).
 *
 * Usage:
 *   import { N0Brains } from "@n0brains/client";
 *   const nb = new N0Brains({ apiKey: process.env.NB_API_KEY! });
 *   const { signals } = await nb.getSignals({ asset: "BTC", urgency: "high" });
 */
import {
  AuthError,
  N0BrainsError,
  NotFoundError,
  RateLimitError,
  TierError,
} from "./errors.js";
import type {
  ClientOptions,
  GetSignalsParams,
  LevelsResponse,
  MarketOpensResponse,
  Signal,
  SignalsResponse,
  StreamOptions,
} from "./types.js";

const DEFAULT_BASE   = "https://api.n0brains.com";
const DEFAULT_RETRIES = 3;
const DEFAULT_TIMEOUT = 10_000;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function buildSignalParams(p: GetSignalsParams): URLSearchParams {
  const sp = new URLSearchParams();
  if (p.asset)        sp.set("asset", p.asset);
  if (p.signal_type)  sp.set("signal_type", p.signal_type);
  if (p.direction)    sp.set("direction", p.direction);
  if (p.urgency)      sp.set("urgency", p.urgency);
  if (p.limit !== undefined)  sp.set("limit",  String(p.limit));
  if (p.offset !== undefined) sp.set("offset", String(p.offset));
  if (p.include_opens !== undefined) sp.set("include_opens", String(p.include_opens));
  return sp;
}

async function asJsonOrText(resp: Response): Promise<unknown> {
  const ct = resp.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    try { return await resp.json(); } catch { /* fall through */ }
  }
  return await resp.text();
}

function throwForStatus(status: number, body: unknown): never {
  const detail =
    (typeof body === "object" && body !== null && "detail" in body
      ? String((body as Record<string, unknown>).detail)
      : typeof body === "string" ? body : `HTTP ${status}`);

  if (status === 401) throw new AuthError(detail);
  if (status === 403) throw new TierError(detail);
  if (status === 404) throw new NotFoundError(detail);
  if (status === 429) throw new RateLimitError(detail);
  throw new N0BrainsError(detail, { status });
}

export class N0Brains {
  private readonly key:     string;
  private readonly base:    string;
  private readonly timeout: number;
  private readonly retries: number;
  private readonly fetch:   typeof fetch;

  constructor(opts: ClientOptions) {
    if (!opts.apiKey) throw new Error("apiKey is required");
    this.key     = opts.apiKey;
    this.base    = (opts.baseUrl   ?? DEFAULT_BASE).replace(/\/+$/, "");
    this.timeout = opts.timeout   ?? DEFAULT_TIMEOUT;
    this.retries = opts.retries   ?? DEFAULT_RETRIES;
    this.fetch   = opts.fetch     ?? globalThis.fetch.bind(globalThis);
  }

  // ── core request loop ──────────────────────────────────────────────

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const url = `${this.base}${path}`;
    let lastErr: unknown;

    for (let attempt = 0; attempt <= this.retries; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.timeout);

      let resp: Response;
      try {
        resp = await this.fetch(url, {
          ...init,
          signal: ctrl.signal,
          headers: {
            "X-API-Key":  this.key,
            "User-Agent": "n0brains-ts/1.0",
            ...(init.headers || {}),
          },
        });
      } catch (e) {
        clearTimeout(timer);
        lastErr = e;
        if (attempt < this.retries) {
          await sleep(2 ** attempt * 500);
          continue;
        }
        throw new N0BrainsError(`network error: ${(e as Error).message}`);
      }
      clearTimeout(timer);

      // 5xx → retry
      if (resp.status >= 500 && attempt < this.retries) {
        await sleep(2 ** attempt * 500);
        continue;
      }

      const body = await asJsonOrText(resp);

      if (resp.status === 429) {
        // Throw with retryAfter if available
        const retryAfterRaw = resp.headers.get("Retry-After");
        const retryAfter = retryAfterRaw ? parseFloat(retryAfterRaw) : undefined;
        throw new RateLimitError(
          (typeof body === "object" && body && "detail" in body
            ? String((body as Record<string, unknown>).detail)
            : "Rate limited"),
          429,
          retryAfter,
        );
      }
      if (!resp.ok) throwForStatus(resp.status, body);

      return body as T;
    }

    throw new N0BrainsError(`exhausted retries: ${(lastErr as Error)?.message ?? "unknown"}`);
  }

  // ── public surface ────────────────────────────────────────────────

  /** `GET /signals` — list active signals, optionally filtered. */
  async getSignals(params: GetSignalsParams = {}): Promise<SignalsResponse> {
    const qs = buildSignalParams(params).toString();
    return this.request<SignalsResponse>(`/signals${qs ? `?${qs}` : ""}`);
  }

  /** `GET /signals/{id}` — fetch one signal by ID. Throws `NotFoundError` on miss. */
  async getSignal(id: number): Promise<Signal> {
    return this.request<Signal>(`/signals/${encodeURIComponent(String(id))}`);
  }

  /** `GET /levels/{coin}` — nearest S/R from the Hyperliquid order book. */
  async getLevels(coin: string): Promise<LevelsResponse> {
    return this.request<LevelsResponse>(`/levels/${encodeURIComponent(coin.toUpperCase())}`);
  }

  /** `GET /market-opens` — BTC/ETH/SOL at Tokyo / Shanghai / HK / London / NY opens. */
  async getMarketOpens(): Promise<MarketOpensResponse> {
    return this.request<MarketOpensResponse>("/market-opens");
  }

  /**
   * `WSS /stream` — async iterator of live signals. Pro tier only.
   *
   * Uses the platform WebSocket where available (browsers, Bun, Deno) and
   * falls back to the `ws` peer dep on Node.
   *
   * @example
   *   for await (const sig of nb.streamSignals({ minScore: 1.3 })) {
   *     if (sig.action_hint === "trade_signal") await onSignal(sig);
   *   }
   */
  async *streamSignals(opts: StreamOptions = {}): AsyncIterable<Signal> {
    const minScore     = opts.minScore     ?? 0;
    const reconnect    = opts.reconnect    ?? true;
    const pingInterval = opts.pingInterval ?? 30_000;

    const wsBase = this.base
      .replace(/^https:\/\//, "wss://")
      .replace(/^http:\/\//,  "ws://");
    const url = `${wsBase}/stream?api_key=${encodeURIComponent(this.key)}`;

    // Lazy-load WS implementation
    type WSCtor = new (url: string) => WebSocket;
    let WS: WSCtor;
    if (typeof WebSocket !== "undefined") {
      WS = WebSocket as unknown as WSCtor;
    } else {
      try {
        const mod = await import("ws");
        WS = (mod.default || mod) as unknown as WSCtor;
      } catch {
        throw new N0BrainsError("WebSocket not available — install `ws` on Node < 22");
      }
    }

    let attempt = 0;
    while (true) {
      let ws: WebSocket;
      try {
        ws = new WS(url);
      } catch (e) {
        if (!reconnect) throw e;
        attempt++;
        await sleep(Math.min(2 ** attempt * 1000, 30_000));
        continue;
      }

      const queue: Signal[] = [];
      let resolveNext: ((s: Signal | null) => void) | null = null;
      let closed = false;
      let connectError: Error | null = null;

      const push = (sig: Signal) => {
        if (resolveNext) { const r = resolveNext; resolveNext = null; r(sig); }
        else queue.push(sig);
      };
      const finish = () => {
        closed = true;
        if (resolveNext) { const r = resolveNext; resolveNext = null; r(null); }
      };

      ws.addEventListener("open", () => { attempt = 0; });
      ws.addEventListener("message", (ev: MessageEvent) => {
        try {
          const raw = typeof ev.data === "string" ? ev.data : "";
          if (!raw || raw === "pong") return;
          const msg = JSON.parse(raw) as { type?: string; data?: Signal };
          if (msg.type !== "signal" || !msg.data) return;
          if ((msg.data.score ?? 0) < minScore) return;
          push(msg.data);
        } catch { /* ignore malformed */ }
      });
      ws.addEventListener("close", (ev: CloseEvent) => {
        if (ev.code === 1008 || ev.code === 4003) {
          // policy violation / Pro-only — surface as TierError
          connectError = new TierError("WebSocket stream requires Pro tier");
        }
        finish();
      });
      ws.addEventListener("error", () => { finish(); });

      const heartbeat = setInterval(() => {
        try { ws.send("ping"); } catch { /* socket may be closing */ }
      }, pingInterval);

      try {
        while (true) {
          if (queue.length) { yield queue.shift()!; continue; }
          if (closed) break;
          const next = await new Promise<Signal | null>((res) => { resolveNext = res; });
          if (next) yield next;
          else break;
        }
      } finally {
        clearInterval(heartbeat);
        try { ws.close(); } catch { /* */ }
      }

      if (connectError) throw connectError;
      if (!reconnect)   return;
      attempt++;
      await sleep(Math.min(2 ** attempt * 1000, 30_000));
    }
  }
}
