import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ db: { user: { findUnique } } }));

import { authenticate } from "./login";
import { AttemptLimiter, loginLimiter } from "./rate-limit";

const user = { id: "u1", name: "A", active: true, sessionVersion: 2, passwordHash: bcrypt.hashSync("Right-pass-1", 4) };
const phone = "9000000001";

beforeEach(() => {
  loginLimiter.reset(phone);
  findUnique.mockResolvedValue(user);
});

describe("authenticate", () => {
  it("signs in with the right password", async () => {
    expect(await authenticate({ phone, password: "Right-pass-1" })).toEqual({
      status: "ok",
      user: { id: "u1", name: "A", sessionVersion: 2 },
    });
  });

  it.each([
    ["a wrong password", user, "nope"],
    ["a deactivated user", { ...user, active: false }, "Right-pass-1"],
    ["an unknown phone", null, "Right-pass-1"],
  ])("refuses %s", async (_label, record, password) => {
    findUnique.mockResolvedValue(record);
    expect(await authenticate({ phone, password })).toEqual({ status: "invalid" });
  });

  it("locks the phone after five failures, even for the right password", async () => {
    for (let i = 0; i < 5; i += 1) await authenticate({ phone, password: "nope" });
    expect(await authenticate({ phone, password: "Right-pass-1" })).toEqual({ status: "rate_limited" });
  });
});

describe("AttemptLimiter", () => {
  it("forgets failures after the window", () => {
    const limiter = new AttemptLimiter(2, 1000);
    limiter.recordFailure("k", 0);
    limiter.recordFailure("k", 10);
    expect(limiter.isBlocked("k", 500)).toBe(true);
    expect(limiter.isBlocked("k", 1500)).toBe(false);
  });
});
