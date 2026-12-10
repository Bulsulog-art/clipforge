import { z } from "zod";

/**
 * What the inspector reports about one rendered video. The model's reply is
 * parsed with this schema; anything that does not parse is "not clean".
 */
export const CATEGORIES = ["text", "caption", "imagery", "logo", "frames", "claims", "polish", "audio", "script"] as const;
export type Category = (typeof CATEGORIES)[number];

/**
 * How the pipeline can fix a finding:
 *   repick_clip   another stock clip for a footage scene
 *   repick_photo  other library photos behind the cards
 *   retime        cards re-fitted to the narration's pauses
 *   rewrite       the text goes back through the writer and the compliance / clinical reviewers
 *   revoice       the narration is made again (paid, once per video)
 *   rerender      the same plan rendered again (a render glitch, loudness)
 *   none          nothing automatic: the video is held
 */
export const ACTIONS = ["repick_clip", "repick_photo", "retime", "rewrite", "revoice", "rerender", "none"] as const;
export type Action = (typeof ACTIONS)[number];

export const SEVERITIES = ["blocker", "major", "minor"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const findingSchema = z.object({
  category: z.enum(CATEGORIES),
  severity: z.enum(SEVERITIES),
  /** 0-based scene index, when the finding belongs to one scene. */
  scene: z.number().int().min(0).max(40).nullable().optional(),
  /** Seconds from the start, when the finding belongs to a moment. */
  atSec: z.number().min(0).max(600).nullable().optional(),
  /** What is wrong, concretely (quote the text, name the frame). */
  problem: z.string().min(3).max(600),
  /** The KNOWN_MISTAKES id this is an instance of, when it is one. */
  knownMistake: z.string().regex(/^KM-\d{1,4}$/).nullable().optional(),
  fix: z.object({ action: z.enum(ACTIONS), instruction: z.string().min(3).max(400) }),
});
export type Finding = z.infer<typeof findingSchema> & { source?: "model" | "check" };

export const reportSchema = z.object({
  verdict: z.enum(["clean", "not_clean"]),
  /** How many frames the model looked at: must equal the number sent. */
  framesSeen: z.number().int().min(0).max(200),
  /** The model went through the known-mistakes register. */
  registerChecked: z.literal(true),
  findings: z.array(findingSchema).max(40),
  summary: z.string().max(600).optional(),
});
export type ModelReport = z.infer<typeof reportSchema>;

/** A finding that keeps a video from the clinic. Minor notes are logged, not blocking. */
export const isBlocking = (f: Pick<Finding, "severity">) => f.severity === "blocker" || f.severity === "major";

export type ParsedReport = { ok: true; report: ModelReport } | { ok: false; error: string };

/**
 * The model's reply as a report. Fails closed: no JSON, a schema miss, a
 * frame count that does not match, or "clean" next to a blocking finding are
 * all errors, and an error is never "clean".
 */
export function parseReport(text: string, framesSent: number): ParsedReport {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "the inspector's reply was not JSON" };
  }
  const r = reportSchema.safeParse(raw);
  if (!r.success) return { ok: false, error: `the inspector's reply did not match the schema: ${r.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` };
  if (r.data.framesSeen !== framesSent) return { ok: false, error: `the inspector looked at ${r.data.framesSeen} of ${framesSent} frames` };
  if (r.data.verdict === "clean" && r.data.findings.some(isBlocking)) return { ok: false, error: 'the inspector said "clean" and listed a blocking finding' };
  return { ok: true, report: r.data };
}
