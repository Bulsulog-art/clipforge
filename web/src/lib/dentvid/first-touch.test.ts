import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FIRST_TOUCH_KEY, firstTouchFrom, firstTouchOf, firstTouchPatch, hasCampaignTags, ownerFirstTouch, withAccountFirstTouch } from "./first-touch";
import { DV_APP_METADATA_KEYS, isDentvideoOnly, signupAppMetadata, withoutDentvideo } from "./membership";
import { recordEvent, _resetEventBackoff } from "./events-server";
import { ATTR_KEY, captureAttribution, readAttribution } from "./attribution";
import { trackDv } from "./events-client";

/**
 * Funnel gaps G4 and G5 (2026-12-03), ahead of the first paid Meta campaign
 * (utm_source=meta, utm_medium=paid, utm_campaign=dv_us_lpv, utm_content=final).
 *
 * G4: the campaign credit lived in one browser tab. The sign-up now keeps the
 * visit's utm tags on the account (app_metadata.dv_first_touch, written once),
 * and later events of that account fall back to them when their own request
 * carries none.
 * G5: the funnel requests carry the browser's device kind, from the same
 * classifier as the browser's own events.
 */

const META = { utm_source: "meta", utm_medium: "paid", utm_campaign: "dv_us_lpv", utm_content: "final" };
const user = (app: Record<string, unknown> | null, meta: Record<string, unknown> = {}) => ({ email: "dr@clinic.example", app_metadata: app, user_metadata: meta });

describe("the first touch kept at sign-up", () => {
  it("is the visit's utm tags only, each through the event allow-list", () => {
    expect(firstTouchFrom({ ...META, utm_term: "dental video".replace(" ", "-") })).toEqual({ ...META, utm_term: "dental-video" });
    // Slugs are lower-cased; utm_content keeps its case (a demo token rides there).
    expect(firstTouchFrom({ utm_source: "Meta", utm_content: "Ad_A" })).toEqual({ utm_source: "meta", utm_content: "Ad_A" });
    // Never the referrer, the device, a click id, the internal flag or anything else.
    expect(firstTouchFrom({ ...META, ref: "l.instagram.com", device: "mobile", fbclid: "IwAR0abc", gclid: "Cj0KCQiA", internal: true, email: "dr@clinic.example", utm_from: "account" })).toEqual(META);
  });

  it("names a source, or is not kept at all", () => {
    // utm_term or utm_content alone is no source (as in the browser's attributionFrom).
    expect(firstTouchFrom({ utm_term: "dental" })).toBeNull();
    expect(firstTouchFrom({ utm_content: "final" })).toBeNull();
    // A referrer host alone, the device alone, nothing.
    expect(firstTouchFrom({ ref: "google.com" })).toBeNull();
    expect(firstTouchFrom({ device: "mobile" })).toBeNull();
    for (const raw of [undefined, null, {}, [], "utm_source=meta", 42, [META]]) expect(firstTouchFrom(raw), JSON.stringify(raw)).toBeNull();
  });

  it("rejects invalid or oversized tags, one by one", () => {
    const at40 = "a".repeat(40);
    expect(firstTouchFrom({ utm_source: at40 })).toEqual({ utm_source: at40 });
    // 41 characters, 80 (what a tab keeps at most), 10 000: refused.
    for (const n of [41, 80, 10_000]) expect(firstTouchFrom({ utm_source: "a".repeat(n) }), String(n)).toBeNull();
    expect(firstTouchFrom({ utm_source: "meta", utm_content: "b".repeat(41) })).toEqual({ utm_source: "meta" });
    // Free text, an email, a phone number, markup, non-strings: never kept.
    expect(firstTouchFrom({ utm_source: "dr.weber@praxis.de" })).toBeNull();
    expect(firstTouchFrom({ utm_source: "dr.weber%40praxis.de" })).toBeNull();
    expect(firstTouchFrom({ utm_campaign: "+49 170 1234567" })).toBeNull();
    expect(firstTouchFrom({ utm_campaign: "Dr Anna Weber" })).toBeNull();
    expect(firstTouchFrom({ utm_source: "<script>" })).toBeNull();
    expect(firstTouchFrom({ utm_source: 7, utm_medium: { x: 1 }, utm_campaign: ["dv_us_lpv"] })).toBeNull();
    // One bad tag drops only itself.
    expect(firstTouchFrom({ ...META, utm_medium: "paid social!" })).toEqual({ utm_source: "meta", utm_campaign: "dv_us_lpv", utm_content: "final" });
  });

  it("is written once and never overwritten", () => {
    const tags = firstTouchFrom(META);
    expect(firstTouchPatch({ product: "dentvideo" }, tags)).toEqual({ [FIRST_TOUCH_KEY]: META });
    expect(firstTouchPatch(null, tags)).toEqual({ [FIRST_TOUCH_KEY]: META });
    // Already set: nothing to write, whatever the new visit says (even a malformed stored value counts as set).
    expect(firstTouchPatch({ [FIRST_TOUCH_KEY]: { utm_source: "google" } }, tags)).toBeNull();
    expect(firstTouchPatch({ [FIRST_TOUCH_KEY]: "garbage" }, tags)).toBeNull();
    // No tags: nothing.
    expect(firstTouchPatch({}, null)).toBeNull();
    // The new account's metadata carries it, under DentVideo's own key.
    expect(signupAppMetadata(false, tags)).toEqual({ product: "dentvideo", [FIRST_TOUCH_KEY]: META });
    expect(signupAppMetadata(true, null)).toEqual({ product: "dentvideo", internal: true });
    expect(signupAppMetadata(false)).toEqual({ product: "dentvideo" });
  });

  it("is DentVideo's key: listed, kept on a DentVideo-only login, removed from a shared one", () => {
    expect(DV_APP_METADATA_KEYS).toContain(FIRST_TOUCH_KEY);
    for (const k of Object.keys(signupAppMetadata(true, firstTouchFrom(META)))) expect(DV_APP_METADATA_KEYS as readonly string[]).toContain(k);
    const app = { provider: "email", providers: ["email"], ...signupAppMetadata(false, firstTouchFrom(META)) };
    expect(isDentvideoOnly({ email: "dr@clinic.example", app_metadata: app, user_metadata: {} })).toBe(true);
    expect(withoutDentvideo({ ...app, products: ["dentvideo", "aires"] })).toMatchObject({ [FIRST_TOUCH_KEY]: null });
  });
});

describe("reading an account's first touch", () => {
  it("comes from app_metadata only, never from user_metadata (which the user can rewrite)", () => {
    expect(firstTouchOf(user({ product: "dentvideo", [FIRST_TOUCH_KEY]: META }))).toEqual(META);
    // PUT /auth/v1/user { data: { dv_first_touch: … } } writes user_metadata: ignored.
    expect(firstTouchOf(user({ product: "dentvideo" }, { [FIRST_TOUCH_KEY]: META }))).toBeNull();
    expect(firstTouchOf(user(null, { [FIRST_TOUCH_KEY]: META }))).toBeNull();
    // A generic key another app might use is not DentVideo's.
    expect(firstTouchOf(user({ product: "dentvideo", first_touch: META }))).toBeNull();
    expect(firstTouchOf(null)).toBeNull();
    expect(firstTouchOf(undefined)).toBeNull();
  });

  it("is checked again on read", () => {
    expect(firstTouchOf(user({ [FIRST_TOUCH_KEY]: { ...META, ref: "x.com", device: "mobile", internal: true } }))).toEqual(META);
    expect(firstTouchOf(user({ [FIRST_TOUCH_KEY]: { utm_source: "Dr Anna Weber" } }))).toBeNull();
    expect(firstTouchOf(user({ [FIRST_TOUCH_KEY]: "meta/paid" }))).toBeNull();
  });

  it("for a payment, is the clinic's own owner's, and a failed lookup is no first touch", async () => {
    const asked: string[] = [];
    const db = (users: Record<string, Record<string, unknown>>) =>
      ({
        auth: {
          admin: {
            getUserById: async (id: string) => {
              asked.push(id);
              return users[id] ? { data: { user: { id, ...users[id] } }, error: null } : { data: { user: null }, error: { message: "User not found" } };
            },
          },
        },
      }) as unknown as SupabaseClient;
    const both = db({ "owner-a": { app_metadata: { [FIRST_TOUCH_KEY]: META } }, "owner-b": { app_metadata: {}, user_metadata: { [FIRST_TOUCH_KEY]: META } } });
    expect(await ownerFirstTouch(both, "owner-a")).toEqual(META);
    expect(await ownerFirstTouch(both, "owner-b")).toBeNull();
    expect(await ownerFirstTouch(both, "owner-c")).toBeNull();
    expect(asked).toEqual(["owner-a", "owner-b", "owner-c"]);
    expect(await ownerFirstTouch(both, null)).toBeNull();
    expect(asked).toHaveLength(3);
    const throwing = { auth: { admin: { getUserById: async () => Promise.reject(new Error("liman down")) } } } as unknown as SupabaseClient;
    expect(await ownerFirstTouch(throwing, "owner-a")).toBeNull();
    expect(await ownerFirstTouch({} as SupabaseClient, "owner-a")).toBeNull();
  });
});

describe("the fallback on later events", () => {
  const ft = firstTouchFrom(META);

  it("is used only when the request carries no utm tag of its own", () => {
    // Another device, no tags: the account's, marked as such.
    expect(withAccountFirstTouch({ device: "desktop", geo: "US" }, ft)).toEqual({ ...META, device: "desktop", geo: "US", utm_from: "account" });
    // A bare referrer host is a later visit's, not a tag: the account's first touch takes its place.
    expect(withAccountFirstTouch({ ref: "mail.google.com", device: "desktop" }, ft)).toEqual({ ...META, device: "desktop", utm_from: "account" });
    // The request's own tags win, all of them, unchanged — even a lone utm_term or utm_content.
    const own = { utm_source: "newsletter", utm_medium: "email", device: "mobile" };
    expect(withAccountFirstTouch(own, ft)).toBe(own);
    expect(withAccountFirstTouch({ utm_term: "dental" }, ft)).toEqual({ utm_term: "dental" });
    expect(withAccountFirstTouch({ utm_content: "final" }, ft)).toEqual({ utm_content: "final" });
    // An account without a first touch, or an unreadable one: the request's props as they were.
    expect(withAccountFirstTouch({ ref: "google.com" }, null)).toEqual({ ref: "google.com" });
    expect(withAccountFirstTouch({ ref: "google.com" }, { utm_source: "Not A Slug" })).toEqual({ ref: "google.com" });
    // Only the five tags come from the account, checked again: nothing else rides along.
    expect(withAccountFirstTouch({}, { ...META, internal: true, ref: "evil.example", tier: "practice" })).toEqual({ ...META, utm_from: "account" });
    expect(hasCampaignTags({ utm_source: "" })).toBe(false);
  });

  it("goes through recordEvent: the stored row has the account's tags, the request's device, and the event's own props", async () => {
    _resetEventBackoff();
    const rows: { name: string; props: Record<string, unknown>; clinic_id: string | null }[] = [];
    const db = { from: () => ({ insert: (row: (typeof rows)[number]) => (rows.push(row), Promise.resolve({ error: null })) }) } as unknown as SupabaseClient;
    const CLINIC = "0b8a3c6e-1d2f-4a5b-9c8d-7e6f5a4b3c2d";
    await recordEvent("clinic_saved", { db, clinicId: CLINIC, props: { device: "desktop", country: "us", language: "en" }, geo: "US", firstTouch: ft });
    await recordEvent("clinic_saved", { db, clinicId: CLINIC, props: { utm_source: "newsletter", device: "mobile" }, firstTouch: ft });
    // Browser-sent utm_from and device values outside the three kinds are dropped by the allow-list.
    await recordEvent("code_verified", { db, props: { utm_from: "account", device: "iPhone 15" }, firstTouch: null });
    // A server-only event keeps its own props only.
    await recordEvent("video_declined", { db, clinicId: CLINIC, props: { reason: "look" }, firstTouch: ft });
    expect(rows.map((r) => [r.name, r.props])).toEqual([
      ["clinic_saved", { ...META, device: "desktop", country: "US", language: "en", geo: "US", utm_from: "account" }],
      ["clinic_saved", { utm_source: "newsletter", device: "mobile" }],
      ["code_verified", {}],
      ["video_declined", { reason: "look" }],
    ]);
  });
});

describe("the device kind on funnel requests (G5)", () => {
  const win = (coarse: boolean, fine: boolean, w: number, h: number) => ({
    matchMedia: (q: string) => ({ matches: q === "(pointer: coarse)" ? coarse : q === "(any-pointer: fine)" ? fine : false }),
    screen: { width: w, height: h },
  });
  const memory = () => {
    const m = new Map<string, string>();
    return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  afterEach(() => vi.unstubAllGlobals());

  it("rides in the attribution the sign-up, code and clinic requests send, from the browser events' classifier", () => {
    const s = memory();
    vi.stubGlobal("window", win(true, false, 390, 844));
    expect(readAttribution(s)).toEqual({ device: "mobile" });
    // The tab's first touch is still kept on a device that has a kind (a stored device would have blocked it).
    expect(captureAttribution(META, s)).toEqual(META);
    expect(JSON.parse(s.m.get(ATTR_KEY)!)).toEqual(META);
    expect(readAttribution(s)).toEqual({ ...META, device: "mobile" });
    vi.stubGlobal("window", win(true, false, 820, 1180));
    expect(readAttribution(s).device).toBe("tablet");
    vi.stubGlobal("window", win(false, true, 1440, 900));
    expect(readAttribution(s).device).toBe("desktop");
    // A later visit never replaces the first one, device or not.
    captureAttribution({ utm_source: "google" }, s);
    expect(JSON.parse(s.m.get(ATTR_KEY)!)).toEqual(META);
  });

  it("is absent on the server and where the browser cannot tell", () => {
    vi.unstubAllGlobals();
    expect(typeof window).toBe("undefined");
    expect(readAttribution(null)).toEqual({});
    vi.stubGlobal("window", { matchMedia: () => { throw new Error("no media queries"); }, screen: {} });
    expect(readAttribution(null)).toEqual({});
  });

  it("is sent once on the browser's own events (no second copy)", () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    const s = memory();
    s.setItem(ATTR_KEY, JSON.stringify(META));
    vi.stubGlobal("window", { ...win(true, false, 390, 844), sessionStorage: s });
    vi.stubGlobal("sessionStorage", s);
    vi.stubGlobal("navigator", { webdriver: false });
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    vi.stubGlobal("fetch", fetchMock);
    trackDv("landing_view", { locale: "en" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body).toEqual({ name: "landing_view", locale: "en", props: { ...META, device: "mobile" } });
  });
});

describe("no client-writable path sets a first touch", () => {
  const SRC = path.resolve(__dirname, "../..");
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "node_modules" ? [] : files(path.join(dir, e.name))) : /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));
  const all = files(SRC).map((f) => [path.relative(SRC, f), fs.readFileSync(f, "utf8")] as const);

  it("only the sign-up and the join at sign-up write it (app_metadata, service role)", () => {
    // Who builds the write: signupAppMetadata (sign-up) and firstTouchPatch (sign-up and join).
    const writers = all.filter(([, src]) => /\bsignupAppMetadata\(|\bfirstTouchPatch\(/.test(src)).map(([f]) => f).sort();
    expect(writers).toEqual(["lib/dentvid/first-touch.ts", "lib/dentvid/handlers/signup.ts", "lib/dentvid/join.ts", "lib/dentvid/membership.ts"]);
    // Nothing else spells the key out: first-touch.ts, and membership.ts's list of DentVideo's keys (removed on leave).
    const named = all.filter(([, src]) => src.includes('"dv_first_touch"')).map(([f]) => f).sort();
    expect(named).toEqual(["lib/dentvid/first-touch.ts", "lib/dentvid/membership.ts"]);
    // No browser module imports the server-side one.
    const client = all.filter(([, src]) => /^\s*["']use client["']/.test(src) && /from\s+["'][^"']*\/(first-touch|join|membership)["']/.test(src)).map(([f]) => f);
    expect(client).toEqual([]);
  });

  it("never reads it from user_metadata", () => {
    const src = all.find(([f]) => f === "lib/dentvid/first-touch.ts")![1];
    expect(src).not.toMatch(/user_metadata\s*\?*\.\s*\[?\s*FIRST_TOUCH_KEY/);
    expect(src).toMatch(/const app = user\?\.app_metadata;/);
  });
});
