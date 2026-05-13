# `@n0brains/client` — TypeScript client

> `// crypto signals for your agents & automations`

Official TypeScript client for the [n0brains Signals API](https://n0brains.com/docs/). Runtime-agnostic — works on Node 18+, Bun, Deno, Cloudflare Workers, and browsers. Full typings, retries, and a WebSocket helper for the real-time stream.

> **⚠️ Not yet published to npm.** `@n0brains/client` is the intended package name but isn't claimed yet. For now install from source:
> ```bash
> npm install github:sbynode-ux/n0brains-ts
> ```

## Install

```bash
# once published to npm:
npm  install @n0brains/client
pnpm add @n0brains/client
bun  add @n0brains/client
```

On Node < 22 you also need `ws` for the live stream:

```bash
npm install ws
```

Newer runtimes (Node 22+, Bun, Deno, browsers) use the platform `WebSocket` automatically.

## Quickstart

```typescript
import { N0Brains } from "@n0brains/client";

const nb = new N0Brains({ apiKey: process.env.NB_API_KEY! });

const { signals } = await nb.getSignals({
  asset: "BTC",
  urgency: "high",
  limit: 5,
});

for (const s of signals) {
  console.log(`${s.direction}  score=${s.score.toFixed(2)}  ${s.summary}`);
}
```

## Live stream (Pro tier)

```typescript
for await (const sig of nb.streamSignals({ minScore: 1.3 })) {
  if (sig.action_hint === "trade_signal") {
    await tradingAgent.consider(sig);
  }
}
```

The iterator auto-reconnects with exponential backoff. Heartbeats every 30s by default. Pair with REST backfill on reconnect for at-least-once delivery — see `examples/stream-and-react.md` in the n0brains-signals skill.

## All five tools

| Method | Endpoint | Tier |
| --- | --- | --- |
| `getSignals(params?)` | `GET /signals` | free + pro |
| `getSignal(id)` | `GET /signals/{id}` | free + pro |
| `getLevels(coin)` | `GET /levels/{coin}` | free + pro |
| `getMarketOpens()` | `GET /market-opens` | free + pro |
| `streamSignals(opts?)` | `WSS /stream` | **pro only** |

## Errors

```typescript
import { N0Brains, TierError, RateLimitError } from "@n0brains/client";

try {
  for await (const sig of nb.streamSignals()) { /* ... */ }
} catch (e) {
  if (e instanceof TierError) {
    console.log("Pro tier required — upgrade at https://n0brains.com/#pricing");
  } else if (e instanceof RateLimitError) {
    console.log(`Backing off ${e.retryAfter}s`);
  } else {
    throw e;
  }
}
```

## Configuration

| Option | Default | Notes |
| --- | --- | --- |
| `apiKey`  | required | Read from env (`NB_API_KEY`) — never hard-code. |
| `baseUrl` | `https://api.n0brains.com` | Override for staging or self-host. |
| `timeout` | `10_000` (ms) | Per-request abort timer. |
| `retries` | `3` | Network errors + 5xx, with exponential backoff. |
| `fetch`   | `globalThis.fetch` | Override for tests, Workers, polyfills. |

## Runtime support

- **Node** 18+ — uses native `fetch`. Install `ws` for streams on < 22.
- **Bun**, **Deno** — native fetch + WebSocket. Zero extra deps.
- **Cloudflare Workers** — fetch native. WebSocket via Workers' upgrade API; pass your own `fetch` if needed.
- **Browsers** — works as-is with the platform `WebSocket`.

## Links

- Docs: <https://n0brains.com/docs/>
- Source: <https://github.com/sbynode-ux/n0brains-ts>
- Skill (for agents): [n0brains-signals on Clawhub](../clawhub/listing.html)
- License: MIT
