import { beforeEach, describe, expect, it, vi } from "vitest";
import { LOCALES } from "@/content/dentvideo-locales";
import { ACCOUNT_NUDGE_TEXT } from "@/content/dentvideo-account-nudge";
import {
  ACCOUNT_OPT_OUT,
  ACCOUNT_STEPS,
  accountExcluded,
  accountNudgeEmail,
  accountUnsubToken,
  dueAccountNudges,
  handleAccountUnsubscribe,
  runAccountNudges,
  verifyAccountUnsubToken,
  AccountLogMissingError,
  type AccountForMail,
  type AccountLogRow,
  type AccountNudgeStore,
} from "./account-nudge";
import type { LifecycleConfig } from "./lifecycle";
import { internalPatterns } from "./internal-traffic";
import { signupAppMetadata } from "./membership";
import { unsubscribeToken, verifyUnsubscribeToken } from "./unsubscribe-token";

/**
 * The two reminders for an account that never saved a clinic. Every address a reminder could go
 * to is Resend's sink (delivered@resend.dev, plus-tagged); the internal and test addresses exist
 * only to prove they get nothing. Nothing is sent: `send` is a spy.
 */
const sink = (tag: string) => `delivered+${tag}@resend.dev`;
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
// Wednesday 10:00 UTC: inside 08:00 to 20:00 in every zone the languages map to.
const NOW = new Date("2026-12-09T10:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3600_000).toISOString();
const CFG: LifecycleConfig = { enabled: true, base: "https://dentvideo.com", apiOrigin: "https://dentvideo.com", secret: "test-secret", maxPerRun: 50 };

const account = (n: number, ageH: number, over: Partial<AccountForMail> & { lang?: string | null; verified?: boolean; meta?: Record<string, unknown> } = {}): AccountForMail => {
  const email = over.email === undefined ? sink(`a${n}`) : over.email;
  const { lang = "en", verified = true, meta = {}, ...rest } = over;
  return {
    id: uid(n),
    email,
    created_at: hoursAgo(ageH),
    app_metadata: { product: "dentvideo", ...(lang ? { dv_lang: lang } : {}), ...(verified && email ? { email_verified_at: hoursAgo(ageH), email_verified_for: email } : {}), ...meta },
    ...rest,
  };
};

function world(accounts: AccountForMail[], opts: { clinics?: string[]; logs?: AccountLogRow[]; missing?: boolean } = {}) {
  const users = new Map(accounts.map((a) => [a.id, a]));
  const clinics = new Set(opts.clinics ?? []);
  const logs: AccountLogRow[] = [...(opts.logs ?? [])];
  const store: AccountNudgeStore = {
    accounts: async (after, before) => [...users.values()].filter((a) => Date.parse(a.created_at!) >= after.getTime() && Date.parse(a.created_at!) <= before.getTime()),
    account: async (id) => users.get(id) ?? null,
    withClinic: async (ids) => new Set(ids.filter((i) => clinics.has(i))),
    logs: async (ids) => {
      if (opts.missing) throw new AccountLogMissingError();
      return logs.filter((l) => ids.includes(l.user_id));
    },
    claim: async (userId, kind) => {
      if (logs.some((l) => l.user_id === userId && l.kind === kind)) return false;
      logs.push({ user_id: userId, kind, sent_at: NOW.toISOString() });
      return true;
    },
    release: async (userId, kind) => {
      const i = logs.findIndex((l) => l.user_id === userId && l.kind === kind);
      if (i >= 0) logs.splice(i, 1);
    },
  };
  return { store, users, clinics, logs };
}

let send: ReturnType<typeof vi.fn>;
const run = (w: ReturnType<typeof world>, over: Partial<Parameters<typeof runAccountNudges>[0]> = {}) => runAccountNudges({ store: w.store, send: send as never, allow: async () => true, now: NOW, config: CFG, ...over });
type Call = [string, { subject: string; text: string; html: string }, { headers: Record<string, string>; idempotencyKey: string; log: { clinicId: null; kind: string; language: string } }];
const calls = () => send.mock.calls as unknown as Call[];

beforeEach(() => {
  send = vi.fn(async () => true);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("who is due (pure)", () => {
  const due = (accounts: AccountForMail[], logs: AccountLogRow[] = [], clinics: string[] = [], at = NOW) => dueAccountNudges(accounts, new Set(clinics), logs, at, internalPatterns({}));

  it("the first reminder a day after sign-up, the last one after four days, and nothing outside the windows", () => {
    const ages: [number, string | null][] = [
      [2, null],
      [23.9, null],
      [24, "nudge_clinic_first"],
      [71.9, "nudge_clinic_first"],
      [72, null],
      [95.9, null],
      [96, "nudge_clinic_last"],
      [191.9, "nudge_clinic_last"],
      [192, null],
      [24 * 60, null],
    ];
    for (const [age, kind] of ages) expect(due([account(1, age)]).jobs.map((j) => j.kind), `${age} h`).toEqual(kind ? [kind] : []);
  });

  it("never more than two, each once, the last at least two days after the first", () => {
    expect(ACCOUNT_STEPS).toHaveLength(2);
    const a = account(1, 30);
    expect(due([a], [{ user_id: a.id, kind: "nudge_clinic_first", sent_at: hoursAgo(1) }])).toEqual({ jobs: [], skipped: { "already sent": 1 } });
    const b = account(2, 100);
    // The first went out late (70 h after sign-up, 30 h ago): the last waits.
    expect(due([b], [{ user_id: b.id, kind: "nudge_clinic_first", sent_at: hoursAgo(30) }]).skipped).toEqual({ "too soon": 1 });
    expect(due([b], [{ user_id: b.id, kind: "nudge_clinic_first", sent_at: hoursAgo(49) }]).jobs.map((j) => j.kind)).toEqual(["nudge_clinic_last"]);
    expect(due([b], [{ user_id: b.id, kind: "nudge_clinic_first", sent_at: hoursAgo(76) }, { user_id: b.id, kind: "nudge_clinic_last", sent_at: hoursAgo(1) }]).jobs).toEqual([]);
  });

  it("never to an internal or test account: built-in patterns, the env list, app_metadata.internal, e2e addresses", () => {
    const internal = [
      account(1, 30, { email: "someone@dentvideo.com" }),
      account(2, 30, { email: "qa+signup@example.com" }),
      account(3, 30, { email: "e2e-monitor+1@example.com" }),
      account(4, 30, { email: "e2e-abc@example.com" }),
      account(5, 30, { meta: { internal: true } }),
    ];
    for (const a of internal) expect(accountExcluded(a, internalPatterns({})), a.email ?? "").toBe("internal");
    expect(due(internal)).toEqual({ jobs: [], skipped: { internal: 5 } });
    // DENTVID_INTERNAL_EMAIL_PATTERNS: an address that is real traffic by default becomes internal.
    const owner = account(6, 30, { email: sink("owner") });
    expect(accountExcluded(owner, internalPatterns({}))).toBeNull();
    expect(accountExcluded(owner, internalPatterns({ DENTVID_INTERNAL_EMAIL_PATTERNS: "delivered+owner@resend.dev" }))).toBe("internal");
    expect(dueAccountNudges([owner], new Set(), [], NOW, internalPatterns({ DENTVID_INTERNAL_EMAIL_PATTERNS: "*@resend.dev" })).jobs).toEqual([]);
  });

  it("never to: an unconfirmed address, another app's user, an account with a clinic, one that unsubscribed, one whose language is unknown", () => {
    expect(due([account(1, 30, { verified: false })]).skipped).toEqual({ unverified: 1 });
    expect(due([account(2, 30, { meta: { product: "studio" } })]).skipped).toEqual({ "not dentvideo": 1 });
    expect(due([account(3, 30)], [], [uid(3)]).skipped).toEqual({ "has clinic": 1 });
    expect(due([account(4, 30)], [{ user_id: uid(4), kind: ACCOUNT_OPT_OUT, sent_at: hoursAgo(5) }]).skipped).toEqual({ "opted out": 1 });
    expect(due([account(5, 30, { lang: null })]).skipped).toEqual({ "no language": 1 });
    expect(due([account(6, 30, { lang: "xx" })]).skipped).toEqual({ "no language": 1 });
    expect(due([account(7, 30, { email: null })]).skipped).toEqual({ "no email": 1 });
  });

  it("only in daytime where the language is read", () => {
    // 22:00 UTC is 07:00 in Tokyo and 23:00 in Berlin.
    const night = new Date("2026-12-09T22:00:00Z");
    const mk = (n: number, lang: string) => ({ ...account(n, 30, { lang }), created_at: new Date(night.getTime() - 30 * 3600_000).toISOString() });
    expect(due([mk(1, "ja"), mk(2, "de"), mk(3, "en")], [], [], night)).toEqual({ jobs: [], skipped: { "outside hours": 3 } });
    const morning = new Date("2026-12-09T23:30:00Z"); // 08:30 in Tokyo
    expect(due([{ ...account(1, 30, { lang: "ja" }), created_at: new Date(morning.getTime() - 30 * 3600_000).toISOString() }], [], [], morning).jobs).toHaveLength(1);
  });
});

describe("the run", () => {
  it("success: one email in the account's language, with the unsubscribe link and one-click headers, claimed in the log", async () => {
    const w = world([account(1, 30, { lang: "de" }), account(2, 100, { lang: "en" })]);
    const res = await run(w);
    expect(res).toMatchObject({ due: 2, sent: 2, failed: 0 });
    expect(calls().map((c) => c[0])).toEqual([sink("a1"), sink("a2")]);
    const [first, last] = calls();
    expect(first[1].subject).toBe(ACCOUNT_NUDGE_TEXT.de.first.subject);
    expect(last[1].subject).toBe(ACCOUNT_NUDGE_TEXT.en.last.subject);
    const unsub = `https://dentvideo.com/api/dentvideo/unsubscribe/account?t=${encodeURIComponent(accountUnsubToken(uid(1), "test-secret"))}`;
    expect(first[1].text).toContain(unsub);
    expect(first[1].text).toContain("https://dentvideo.com/start?step=clinic&lang=de");
    expect(first[2].headers["List-Unsubscribe"]).toContain(`<${unsub}>`);
    expect(first[2].headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(first[2].log).toEqual({ clinicId: null, kind: "nudge_clinic_first", language: "de" });
    expect(first[2].idempotencyKey).toBe(`dentvideo-nudge_clinic_first-user-${uid(1)}`);
    expect(w.logs.map((l) => `${l.user_id}:${l.kind}`)).toEqual([`${uid(1)}:nudge_clinic_first`, `${uid(2)}:nudge_clinic_last`]);
  });

  it("the next hour sends nothing again (the log dedupes)", async () => {
    const w = world([account(1, 30)]);
    await run(w);
    send.mockClear();
    const again = await run(w);
    expect(again).toMatchObject({ due: 0, sent: 0, skipped: { "already sent": 1 } });
    expect(send).not.toHaveBeenCalled();
  });

  it("failure: the send fails or throws → counted as failed, the claim is released, and the next run may try again", async () => {
    for (const impl of [async () => false, async () => Promise.reject(new Error("resend down"))]) {
      send = vi.fn(impl);
      const w = world([account(1, 30)]);
      expect(await run(w)).toMatchObject({ due: 1, sent: 0, failed: 1 });
      expect(w.logs).toEqual([]);
      send = vi.fn(async () => true);
      expect(await run(w)).toMatchObject({ sent: 1 });
    }
  });

  it("only ever writes to the sink in these tests, and never to an internal, test, unconfirmed or foreign account", async () => {
    const w = world([
      account(1, 30),
      account(2, 30, { email: "qa+x@example.com" }),
      account(3, 30, { email: "e2e-x@example.com" }),
      account(4, 30, { email: "team@bulsulabs.com" }),
      account(5, 30, { meta: { internal: true } }),
      account(6, 30, { verified: false }),
      account(7, 30, { meta: { product: "studio" } }),
      account(8, 100),
    ]);
    const res = await run(w, { patterns: internalPatterns({}) });
    expect(res).toMatchObject({ due: 2, sent: 2, skipped: { internal: 4, unverified: 1, "not dentvideo": 1 } });
    for (const [to] of calls()) expect(to).toMatch(/^delivered\+[a-z0-9]+@resend\.dev$/);
  });

  it("re-checks right before the send: a clinic saved, an unsubscribe or a deletion since the list was made stops it", async () => {
    const w = world([account(1, 30), account(2, 30), account(3, 30)]);
    const listed = w.store.logs;
    let first = true;
    w.store.logs = async (ids) => {
      const r = await listed(ids);
      if (first) {
        // After the selection's last read: 1 saves a clinic, 2 unsubscribes, 3 deletes the account.
        first = false;
        w.clinics.add(uid(1));
        w.logs.push({ user_id: uid(2), kind: ACCOUNT_OPT_OUT, sent_at: NOW.toISOString() });
        w.users.delete(uid(3));
      }
      return r;
    };
    expect(await run(w)).toMatchObject({ due: 3, sent: 0, failed: 0, skipped: { "has clinic": 1, "opted out": 1, deleted: 1 } });
    expect(send).not.toHaveBeenCalled();
  });

  it("stops: disabled, no secret (no unsubscribe link), the table not there yet, the hourly cap, the run cap", async () => {
    const w = world([account(1, 30), account(2, 30)]);
    expect(await run(w, { config: { ...CFG, enabled: false } })).toMatchObject({ sent: 0, stopped: "disabled" });
    expect(await run(w, { config: { ...CFG, secret: null } })).toMatchObject({ sent: 0, stopped: "no unsubscribe secret" });
    expect(await run(world([account(1, 30)], { missing: true }))).toMatchObject({ sent: 0, stopped: "migration missing" });
    expect(await run(w, { allow: async () => false })).toMatchObject({ sent: 0, stopped: "hourly cap" });
    expect(send).not.toHaveBeenCalled();
    expect(w.logs).toEqual([]);
    expect(await run(w, { config: { ...CFG, maxPerRun: 1 } })).toMatchObject({ sent: 1, stopped: "run cap" });
  });

  it("a claim that cannot be written is a failure for that account, not for the others", async () => {
    const w = world([account(1, 30), account(2, 30)]);
    const claim = w.store.claim;
    w.store.claim = async (id, kind) => (id === uid(1) ? Promise.reject(new Error("db down")) : claim(id, kind));
    expect(await run(w)).toMatchObject({ sent: 1, failed: 1 });
    expect(calls().map((c) => c[0])).toEqual([sink("a2")]);
  });
});

describe("unsubscribe", () => {
  const SECRET = "test-secret";
  const link = (w: ReturnType<typeof world>, method: "GET" | "POST", token: string, accept: string | null = "text/html") =>
    handleAccountUnsubscribe({ method, url: `https://dentvideo.com/api/dentvideo/unsubscribe/account?t=${encodeURIComponent(token)}`, accept }, { store: () => w.store, secret: SECRET, homeUrl: "https://dentvideo.com" });

  it("the token is the account's own and is not the clinic token (neither opens the other's link)", () => {
    const t = accountUnsubToken(uid(1), SECRET);
    expect(verifyAccountUnsubToken(t, SECRET)).toBe(uid(1));
    expect(verifyAccountUnsubToken(t, "other")).toBeNull();
    expect(verifyAccountUnsubToken(`${uid(2)}.${t.split(".")[1]}`, SECRET)).toBeNull();
    expect(verifyAccountUnsubToken(unsubscribeToken(uid(1), SECRET), SECRET)).toBeNull();
    expect(verifyUnsubscribeToken(t, SECRET)).toBeNull();
    for (const bad of [null, "", "x.y", `${uid(1)}.short`]) expect(verifyAccountUnsubToken(bad, SECRET)).toBeNull();
  });

  it("GET shows the confirmation page in the account's language and changes nothing", async () => {
    const w = world([account(1, 30, { lang: "de" })]);
    const r = await link(w, "GET", accountUnsubToken(uid(1), SECRET));
    expect(r.status).toBe(200);
    expect(r.body).toContain('lang="de"');
    expect(r.body).toContain('<form method="post"');
    expect(w.logs).toEqual([]);
  });

  it("POST opts the account out (once), and the next run sends it nothing", async () => {
    const w = world([account(1, 30)]);
    const t = accountUnsubToken(uid(1), SECRET);
    expect(await link(w, "POST", t, "*/*")).toEqual({ status: 200, contentType: "text/plain", body: "unsubscribed" });
    expect((await link(w, "POST", t)).status).toBe(200);
    expect(w.logs.map((l) => l.kind)).toEqual([ACCOUNT_OPT_OUT]);
    expect(await run(w)).toMatchObject({ due: 0, sent: 0, skipped: { "opted out": 1 } });
    expect(send).not.toHaveBeenCalled();
  });

  it("a forged or foreign token is invalid and opts nobody out; a database failure is an error, not a false 'done'", async () => {
    const w = world([account(1, 30), account(2, 30)]);
    const forged = `${uid(2)}.${accountUnsubToken(uid(1), SECRET).split(".")[1]}`;
    for (const t of [forged, "garbage", accountUnsubToken(uid(1), "wrong")]) expect((await link(w, "POST", t)).status).toBe(400);
    expect(w.logs).toEqual([]);
    const broken = world([account(1, 30)]);
    broken.store.claim = async () => Promise.reject(new Error("db down"));
    const r = await link(broken, "POST", accountUnsubToken(uid(1), SECRET));
    expect(r.status).toBe(503);
    // A deleted account: confirmed, nothing written.
    const gone = world([]);
    expect((await link(gone, "POST", accountUnsubToken(uid(9), SECRET))).status).toBe(200);
    expect(gone.logs).toEqual([]);
  });
});

describe("the words, in all eight languages", () => {
  const leaves = (o: unknown): string[] => (typeof o === "string" ? [o] : Object.values(o as object).flatMap(leaves));

  it("every language has every line, translated", () => {
    const en = leaves(ACCOUNT_NUDGE_TEXT.en);
    for (const l of LOCALES) {
      const t = leaves(ACCOUNT_NUDGE_TEXT[l]);
      expect(t.length, l).toBe(en.length);
      t.forEach((s, i) => {
        expect(s.trim(), l).not.toBe("");
        if (l !== "en") expect(s, l).not.toBe(en[i]);
      });
    }
  });

  it("no discount, no deadline, no pressure, no outcome claim, no em dash", () => {
    for (const l of LOCALES)
      for (const s of leaves(ACCOUNT_NUDGE_TEXT[l]))
        expect(s, l).not.toMatch(/—|%|\d+\s?(€|\$|₺)|free\b|gratis|ücretsiz|kostenlos|gratuit|discount|rabatt|indirim|descuento|coupon|guarantee|garant|hurry|last chance|only today|expires|more patients|mehr patienten|daha fazla hasta|#1|best\b/i);
  });

  it("both emails render in every language with the button, the unsubscribe link and the 'at most two' footer", () => {
    for (const l of LOCALES)
      for (const kind of ["nudge_clinic_first", "nudge_clinic_last"] as const) {
        const m = accountNudgeEmail({ kind, language: l, startUrl: "https://dentvideo.com/start?step=clinic", unsubscribeUrl: "https://dentvideo.com/u" });
        expect(m.text, `${l} ${kind}`).toContain("https://dentvideo.com/start?step=clinic");
        expect(m.text, `${l} ${kind}`).toContain("https://dentvideo.com/u");
        expect(m.text, `${l} ${kind}`).toContain(ACCOUNT_NUDGE_TEXT[l].footer);
        expect(m.html, `${l} ${kind}`).not.toMatch(/\{\w+\}/);
      }
    expect(accountNudgeEmail({ kind: "nudge_clinic_first", language: "ar", startUrl: "https://x.example", unsubscribeUrl: "https://x.example/u" }).html).toContain('dir="rtl"');
  });
});

describe("the language marker written at sign-up", () => {
  it("is one of the site's locale codes and nothing else", () => {
    expect(signupAppMetadata(false, null, "tr")).toEqual({ product: "dentvideo", dv_lang: "tr" });
    expect(signupAppMetadata(true, null, "de")).toEqual({ product: "dentvideo", internal: true, dv_lang: "de" });
    for (const bad of [null, undefined, "", "en-US", "<x>", "english"]) expect(signupAppMetadata(false, null, bad as never)).toEqual({ product: "dentvideo" });
  });
});
