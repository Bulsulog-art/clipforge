import { describe, expect, it } from "vitest";
import { keepChoice, resumeAfterVerified, shouldOpenResume } from "./checkout-resume";

describe("the plan chosen before the email was confirmed", () => {
  it("keeps Starter and Practice, monthly", () => {
    expect(keepChoice({ tier: "practice", interval: "month" })).toEqual({ tier: "practice", interval: "month" });
    expect(keepChoice({ tier: "starter", interval: "month" })).toEqual({ tier: "starter", interval: "month" });
  });

  it("never keeps Group (contact sales) or a missing or broken choice", () => {
    expect(keepChoice({ tier: "group", interval: "month" })).toBeNull();
    expect(keepChoice(null)).toBeNull();
    expect(keepChoice(undefined)).toBeNull();
    expect(keepChoice({ tier: "practice", interval: "week" as never })).toBeNull();
    expect(keepChoice({ tier: "enterprise" as never, interval: "month" })).toBeNull();
  });

  it("opens checkout for the kept plan once the code is confirmed", () => {
    const r = resumeAfterVerified({ tier: "practice", interval: "month" }, 7);
    expect(r).toEqual({ tier: "practice", interval: "month", id: 7 });
    expect(shouldOpenResume(r, null, false)).toBe(true);
  });

  it("does nothing when the code was confirmed before any plan was chosen", () => {
    const r = resumeAfterVerified(null, 1);
    expect(r).toBeNull();
    expect(shouldOpenResume(r, null, false)).toBe(false);
  });

  it("opens each request once, and not while a checkout is already opening", () => {
    const r = resumeAfterVerified({ tier: "starter", interval: "month" }, 3)!;
    expect(shouldOpenResume(r, 3, false)).toBe(false);
    expect(shouldOpenResume(r, null, true)).toBe(false);
    const again = resumeAfterVerified({ tier: "starter", interval: "month" }, 4)!;
    expect(shouldOpenResume(again, 3, false)).toBe(true);
  });
});
