/** Counts failed attempts in memory. Enough for one server process on one PC. */
import { isDemo } from "../demo";

export class AttemptLimiter {
  private readonly failures = new Map<string, number[]>();

  constructor(
    private readonly maxFailures = 5,
    private readonly windowMs = 15 * 60 * 1000,
  ) {}

  private recent(key: string, now: number): number[] {
    const times = (this.failures.get(key) ?? []).filter((time) => now - time < this.windowMs);
    if (times.length === 0) this.failures.delete(key);
    return times;
  }

  isBlocked(key: string, now = Date.now()): boolean {
    return this.recent(key, now).length >= this.maxFailures;
  }

  recordFailure(key: string, now = Date.now()): void {
    // Stop made-up phone numbers from growing the map without limit.
    if (this.failures.size >= 10_000) {
      for (const existing of this.failures.keys()) this.recent(existing, now);
    }
    this.failures.set(key, [...this.recent(key, now), now]);
  }

  reset(key: string): void {
    this.failures.delete(key);
  }
}

// Server actions and route handlers are bundled separately; share one instance.
const globalForLimiter = globalThis as unknown as { loginLimiter?: AttemptLimiter };
export const loginLimiter = (globalForLimiter.loginLimiter ??= new AttemptLimiter());

// The demo passwords are public: a lockout would protect nothing and block every visitor.
export const isSignInLocked = (phone: string) => !isDemo() && loginLimiter.isBlocked(phone);
