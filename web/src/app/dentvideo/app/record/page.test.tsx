import { beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
(globalThis as unknown as { React: typeof React }).React = React;

// Review of PR #332: the record page reads the recording status in PARALLEL with the plan, so a
// slow queue (bounded at 1.5 s) never adds to the plan read; and only a plan that can record shows it.

const events: string[] = [];
let tier = "practice";
const gate = <T,>(name: string, value: T, ms: number) =>
  new Promise<T>((r) => {
    events.push(`${name}:start`);
    setTimeout(() => (events.push(`${name}:end`), r(value)), ms);
  });

vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); } }));
vi.mock("@/lib/dentvid/auth", () => ({
  dvSession: async () => ({
    user: { id: "owner-1" },
    db: { from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "clinic-1", profile: {} } }) }; return q; } },
  }),
}));
vi.mock("@/lib/dentvid/items", () => ({ loadShootCards: async () => [] }));
vi.mock("@/lib/dentvid/locale-server", () => ({ dvLocale: async () => "en", clinicLocale: async () => "en" }));
vi.mock("@/lib/dentvid/plan", () => ({ loadClinicPlan: () => gate("plan", { plan: "active", tier }, 30) }));
vi.mock("@/lib/dentvid/recording-status", () => ({ recordingFailureOrNull: () => gate("status", { uploadedAt: "2026-12-04T09:00:00Z", reason: "too_long" }, 30) }));
vi.mock("@/lib/dentvid/storage-quota", () => ({ canRecord: (_p: string, t: string) => t === "practice" }));
vi.mock("@/lib/dentvid/dodo-account", () => ({ dodoApiKey: () => null }));
vi.mock("@/lib/queue", () => ({ dentvidQueue: {} }));
vi.mock("@/components/dentvid/app-screens", () => ({ RecordView: (p: unknown) => p }));

beforeEach(() => {
  events.length = 0;
  tier = "practice";
});

describe("record page", () => {
  it("starts the recording-status read before the plan read finishes", async () => {
    const { default: RecordPage } = await import("./page");
    const el = (await RecordPage()) as unknown as { props: { recordingFailure: unknown } };
    expect(events.indexOf("status:start")).toBeLessThan(events.indexOf("plan:end"));
    expect(el.props.recordingFailure).toMatchObject({ reason: "too_long" });
  });
  it("a plan that cannot record shows no failure", async () => {
    tier = "starter";
    const { default: RecordPage } = await import("./page");
    const el = (await RecordPage()) as unknown as { props: { recordingFailure: unknown } };
    expect(el.props.recordingFailure).toBeNull();
  });
});
