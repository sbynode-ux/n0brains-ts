/**
 * @n0brains/client — official TypeScript client for the n0brains Signals API.
 *
 * Runtime: Node 18+, Bun, Deno, Cloudflare Workers, browsers.
 *
 * @example REST
 *   import { N0Brains } from "@n0brains/client";
 *   const nb = new N0Brains({ apiKey: process.env.NB_API_KEY! });
 *   const { signals } = await nb.getSignals({ asset: "BTC", urgency: "high" });
 *
 * @example Live stream (Pro tier)
 *   for await (const sig of nb.streamSignals({ minScore: 1.3 })) {
 *     console.log(sig.asset, sig.direction, sig.summary);
 *   }
 */
export { N0Brains } from "./client.js";
export {
  N0BrainsError,
  AuthError,
  TierError,
  NotFoundError,
  RateLimitError,
} from "./errors.js";
export type {
  Signal,
  SignalType,
  Direction,
  Urgency,
  ActionHint,
  MarketOpen,
  MarketOpens,
  SignalsResponse,
  LevelsResponse,
  MarketOpensResponse,
  GetSignalsParams,
  StreamOptions,
  ClientOptions,
} from "./types.js";

export const VERSION = "1.0.0";
