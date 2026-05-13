/**
 * Typed exception hierarchy. Catch `N0BrainsError` for any API failure, or the
 * specific subclass when you want to react differently to e.g. rate limits.
 */

export class N0BrainsError extends Error {
  status?: number;
  retryAfter?: number;
  constructor(message: string, opts: { status?: number; retryAfter?: number } = {}) {
    super(message);
    this.name = "N0BrainsError";
    this.status = opts.status;
    this.retryAfter = opts.retryAfter;
  }
}

/** 401 — missing or invalid API key. */
export class AuthError extends N0BrainsError {
  constructor(message: string, status = 401) {
    super(message, { status });
    this.name = "AuthError";
  }
}

/** 403 — endpoint requires Pro tier. Do not retry; surface upgrade link. */
export class TierError extends N0BrainsError {
  constructor(message: string, status = 403) {
    super(message, { status });
    this.name = "TierError";
  }
}

/** 404 — signal expired, coin not tracked, etc. */
export class NotFoundError extends N0BrainsError {
  constructor(message: string, status = 404) {
    super(message, { status });
    this.name = "NotFoundError";
  }
}

/** 429 — exceeded tier rate limit. `retryAfter` (seconds) populated when known. */
export class RateLimitError extends N0BrainsError {
  constructor(message: string, status = 429, retryAfter?: number) {
    super(message, { status, retryAfter });
    this.name = "RateLimitError";
  }
}
