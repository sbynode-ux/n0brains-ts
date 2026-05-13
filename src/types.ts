/**
 * Public type surface — mirrors the n0brains.com/docs/ response shapes.
 * Pro-only fields are optional so the same types describe both tiers.
 */

// ── enums ──────────────────────────────────────────────────────────────

export type SignalType =
  | "regulatory" | "whale"      | "sentiment" | "price"   | "hack"
  | "listing"    | "macro"      | "liquidation" | "funding" | "other";

export type Direction = "bullish" | "bearish" | "neutral";
export type Urgency   = "high" | "medium" | "low";
export type ActionHint = "trade_signal" | "alert" | "monitor" | "ignore";

// ── objects ────────────────────────────────────────────────────────────

/** One classified signal. Pro-only fields are optional. */
export interface Signal {
  id:           number;
  asset:        string | null;        // null = market-wide
  signal_type:  SignalType;
  direction:    Direction;
  urgency:      Urgency;
  summary:      string;
  confidence:   number;                // 0.0–1.0
  action_hint:  ActionHint;
  corroborated: boolean;
  score:        number;                // source_weight × urgency × confidence
  entry_price:  number | null;
  stop_loss:    number | null;
  take_profit:  number | null;
  timestamp:    number;                // unix seconds
  expires_at:   number;
  disclaimer:   string;
  // Pro tier only:
  sources?:     string[];
  source?:      string;
  channel?:     string;
}

export interface MarketOpen {
  BTC: number;
  ETH: number;
  SOL: number;
  timestamp: number;
}

export interface MarketOpens {
  tokyo?:     MarketOpen;
  shanghai?:  MarketOpen;
  hong_kong?: MarketOpen;
  london?:    MarketOpen;
  new_york?:  MarketOpen;
}

export interface SignalsResponse {
  count:        number;
  signals:      Signal[];
  market_opens: MarketOpens;
}

export interface LevelsResponse {
  coin:               string;
  current_price:      number;
  nearest_resistance: number;
  nearest_support:    number;
  all_resistance:     number[];
  all_support:        number[];
}

export interface MarketOpensResponse {
  market_opens: MarketOpens;
}

// ── request shapes ─────────────────────────────────────────────────────

export interface GetSignalsParams {
  asset?:         string;
  signal_type?:   SignalType;
  direction?:     Direction;
  urgency?:       Urgency;
  /** 1–200, default 50 */
  limit?:         number;
  offset?:        number;
  include_opens?: boolean;
}

export interface StreamOptions {
  /** Client-side filter on `signal.score`. Default 0 — yields everything. */
  minScore?:     number;
  /** Auto-reconnect with exponential backoff on drop. Default true. */
  reconnect?:    boolean;
  /** Heartbeat period in ms. Must be < 60_000. Default 30_000. */
  pingInterval?: number;
}

// ── client config ──────────────────────────────────────────────────────

export interface ClientOptions {
  apiKey:    string;
  baseUrl?:  string;   // default https://api.n0brains.com
  timeout?:  number;   // default 10_000 ms
  retries?:  number;   // default 3
  fetch?:    typeof fetch;  // override for tests / Cloudflare Workers / Deno
}
