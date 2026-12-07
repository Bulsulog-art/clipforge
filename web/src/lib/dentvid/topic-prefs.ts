import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  AVOID_MAX,
  AVOID_MAX_LEN,
  AVOID_MIN_LEN,
  IDEA_TEXT,
  choiceLocale,
  TOPIC_IDEAS,
  TOPIC_MODES,
  topicChoiceText,
  type TopicChoiceText,
  type TopicMode,
} from "@/content/dentvideo-topic-choice";
import { strongTopics } from "./backgrounds/suggest";
import { isMissing, plainText, type DvActor, type OwnClinic } from "./clinic-requests";

/**
 * "Who chooses the topics?" (migration 0039, table dentvid_topic_prefs):
 *
 *   mode   "auto" (default)  DentVideo plans the week; up to 3 of the clinic's
 *                            own topics are made first.
 *          "own"             up to 5 of the clinic's topics fill the week, in
 *                            the order added; DentVideo plans the rest.
 *   avoid  up to 5 short phrases the weekly plan stays away from.
 *
 * Neither changes what a video may say: a topic the clinic picked or typed is
 * still planned, written and reviewed like any other (hard ad rules, the
 * clinical and advertising reviewers, the known-mistake checks), and a phrase
 * to leave out only ever removes topics. The worker reads the row when the
 * week is planned (worker/src/dentvid/topic-prefs.ts).
 *
 * On the card (components/dentvid/topic-choice.tsx, owner direction 2026-12-06):
 *   TopicModeChoice  "Who chooses the topics?" DentVideo (default) or the clinic
 *   TopicIdeas       topic ideas to tap instead of typing one; an idea about a
 *                    service the clinic does not list cannot be picked
 *   TopicAvoid       topics to leave out
 * All text arrives there as props in the one language shown; the copy stays
 * on the server (content/dentvideo-topic-choice.ts).
 *
 * Owner-scoped like every request: the clinic is looked up by owner_id = the
 * session's user, the row is keyed by that clinic, reads go through the
 * user's client (RLS) and writes through the service role (0039 has no write
 * policy). Before 0039 is applied the answers say "not available" and the
 * week is planned as before.
 */

export type TopicPrefs = { mode: TopicMode; avoid: string[] };
export const DEFAULT_TOPIC_PREFS: TopicPrefs = { mode: "auto", avoid: [] };

export interface PrefsStore {
  clinic(ownerId: string): Promise<OwnClinic | null>;
  /** The owner's row; null when there is none yet; "missing" when 0039 is not applied. */
  prefs(ownerId: string): Promise<TopicPrefs | null | "missing">;
  /** Writes only the parts given: a part left out keeps what is stored (or the column default on a first row). */
  savePrefs(row: { clinic_id: string; owner_id: string } & Partial<TopicPrefs>): Promise<"ok" | "missing">;
}

const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

const isMode = (v: unknown): v is TopicMode => typeof v === "string" && (TOPIC_MODES as readonly string[]).includes(v);

/** Compared without case or accents, so "Implants" and "implants" are one phrase. */
export const foldPhrase = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export type AvoidCheck = { ok: true; avoid: string[] } | { ok: false; error: "length" | "plain" | "tooMany" };

/** The phrases to leave out: an array of at most AVOID_MAX plain texts of 2–60 characters, each once. */
export function checkAvoid(raw: unknown): AvoidCheck {
  if (!Array.isArray(raw)) return { ok: false, error: "length" };
  if (raw.length > AVOID_MAX) return { ok: false, error: "tooMany" };
  const out: string[] = [];
  for (const item of raw) {
    const c = plainText(item, AVOID_MAX_LEN, AVOID_MIN_LEN);
    if (!c.ok) return { ok: false, error: c.error === "plain" ? "plain" : "length" };
    if (!out.some((x) => foldPhrase(x) === foldPhrase(c.text))) out.push(c.text);
  }
  return { ok: true, avoid: out };
}

/** A stored row as the app reads it: anything unexpected falls back to the default. */
export function readPrefs(row: { mode?: unknown; avoid?: unknown } | null | undefined): TopicPrefs {
  const avoid = checkAvoid(Array.isArray(row?.avoid) ? row.avoid.slice(0, AVOID_MAX) : []);
  return { mode: isMode(row?.mode) ? row.mode : "auto", avoid: avoid.ok ? avoid.avoid : [] };
}

/** GET: the clinic's choice (the default when it never chose). */
export async function getTopicPrefs(actor: DvActor, store: PrefsStore): Promise<NextResponse> {
  const prefs = await store.prefs(actor.user.id);
  if (prefs === "missing") return json({ prefs: DEFAULT_TOPIC_PREFS, available: false });
  return json({ prefs: prefs ?? DEFAULT_TOPIC_PREFS, available: true });
}

/** PUT { mode?, avoid? }: what is sent replaces that part; what is left out is kept. */
export async function saveTopicPrefs(actor: DvActor, store: PrefsStore, body: unknown, opts: { locale?: string } = {}): Promise<NextResponse> {
  const clinic = await store.clinic(actor.user.id);
  const t = topicChoiceText(opts.locale ?? clinic?.language);
  if (!clinic) return json({ error: t.unavailable, code: "not_found" }, 404);
  const asked = (body ?? {}) as { mode?: unknown; avoid?: unknown };
  if (asked.mode === undefined && asked.avoid === undefined) return json({ error: t.mode.failed, code: "empty" }, 400);
  if (asked.mode !== undefined && !isMode(asked.mode)) return json({ error: t.mode.failed, code: "mode" }, 400);
  const avoid = asked.avoid === undefined ? undefined : checkAvoid(asked.avoid);
  if (avoid && !avoid.ok) return json({ error: t.avoid.errors[avoid.error], code: avoid.error }, 400);
  const stored = await store.prefs(actor.user.id);
  if (stored === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
  const prefs: TopicPrefs = {
    mode: (asked.mode as TopicMode | undefined) ?? stored?.mode ?? "auto",
    avoid: avoid?.ok ? avoid.avoid : (stored?.avoid ?? []),
  };
  // The clinic and the owner come from the session, never from the body. Only what was sent is written, so
  // two requests at once (the mode from one tab, the list from another) cannot write each other's old value back.
  const saved = await store.savePrefs({
    clinic_id: clinic.id,
    owner_id: actor.user.id,
    ...(asked.mode !== undefined ? { mode: prefs.mode } : {}),
    ...(avoid?.ok ? { avoid: prefs.avoid } : {}),
  });
  if (saved === "missing") return json({ error: t.unavailable, code: "unavailable" }, 503);
  return json({ ok: true, prefs, message: t.mode.saved });
}

/* -------------------------------------------------------------- Liman (Supabase) */

/** Reads as the owner (`db`, RLS); writes with the service role (`admin`). */
export function supabasePrefsStore(db: SupabaseClient, admin: () => SupabaseClient | null): PrefsStore {
  return {
    async clinic(ownerId) {
      const { data } = await db.from("dentvid_clinics").select("*").eq("owner_id", ownerId).maybeSingle();
      if (!data) return null;
      const p = (data.profile ?? {}) as { country?: string; language?: string };
      return { id: data.id as string, plan: (data.plan as string) ?? "trial", country: p.country, language: p.language, adminPaused: !!(data as { admin_paused_at?: string | null }).admin_paused_at };
    },
    async prefs(ownerId) {
      const { data, error } = await db.from("dentvid_topic_prefs").select("mode, avoid").eq("owner_id", ownerId).maybeSingle();
      if (error) {
        if (isMissing(error)) return "missing";
        // Never "no choice yet": a save after a failed read would wipe the list.
        throw new Error(`topic prefs: ${error.message}`);
      }
      return data ? readPrefs(data as { mode?: unknown; avoid?: unknown }) : null;
    },
    async savePrefs(row) {
      const a = admin();
      if (!a) throw new Error("DentVideo backend is not configured");
      const { error } = await a.from("dentvid_topic_prefs").upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "clinic_id" });
      if (error) {
        if (isMissing(error)) return "missing";
        throw new Error(`topic prefs: ${error.message}`);
      }
      return "ok";
    },
  };
}

/** The clinic's choice for a page; null when 0039 is not applied (the page then shows the ideas only). */
export async function loadTopicPrefs(db: SupabaseClient, ownerId: string): Promise<TopicPrefs | null> {
  try {
    const prefs = await supabasePrefsStore(db, () => null).prefs(ownerId);
    return prefs === "missing" ? null : (prefs ?? DEFAULT_TOPIC_PREFS);
  } catch {
    return null;
  }
}

/* ----------------------------------------------------------------- for the pages */

export type TopicIdeaView = { id: string; text: string; fits: boolean };
/** Everything the topics card shows, in one language (the card is a client component: it gets this as props). */
export type TopicChoiceView = {
  text: TopicChoiceText;
  ideas: TopicIdeaView[];
  /** null: 0039 is not applied, so only the ideas are shown. */
  prefs: TopicPrefs | null;
  limits: { avoidMax: number; avoidMaxLen: number; avoidMinLen: number };
};

/**
 * The ideas in a language, those about the clinic's own services first. An
 * idea "fits" when it is general or one of the services names its treatment
 * (the photo library's service matcher, every language).
 */
export function ideasFor(locale: string | null | undefined, services: readonly string[] | undefined): TopicIdeaView[] {
  const text = IDEA_TEXT[choiceLocale(locale)];
  const offered = new Set<string>();
  for (const s of services ?? []) for (const c of strongTopics({ service: s })) offered.add(c);
  const all = TOPIC_IDEAS.map((i) => ({ id: i.id, text: text[i.id], fits: i.group !== "general" && offered.has(i.group), general: i.group === "general" }));
  // The clinic's treatments, then the everyday questions, then the rest.
  return [...all.filter((i) => i.fits), ...all.filter((i) => i.general), ...all.filter((i) => !i.fits && !i.general)].map(({ id, text: sentence, fits, general }) => ({ id, text: sentence, fits: fits || general }));
}

export function topicChoiceView(locale: string | null | undefined, services: readonly string[] | undefined, prefs: TopicPrefs | null): TopicChoiceView {
  return {
    text: topicChoiceText(locale),
    ideas: ideasFor(locale, services),
    prefs,
    limits: { avoidMax: AVOID_MAX, avoidMaxLen: AVOID_MAX_LEN, avoidMinLen: AVOID_MIN_LEN },
  };
}
