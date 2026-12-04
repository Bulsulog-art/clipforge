import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { derivativeQueue } from "@/lib/queue";
import { TRANSLATION_CREDITS } from "@/lib/credit-pricing";
import { LIMITS } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";

const Body = z.object({
  targetLanguage: z.enum([
    "en", "tr", "es", "fr", "de", "pt", "ar",
    "ru", "ja", "ko", "it", "nl", "pl", "id", "hi",
  ]),
  voiceClone: z.boolean().optional().default(false),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ clipId: string }> },
) {
  const { clipId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: z.infer<typeof Body>;
  try { body = Body.parse(await req.json()); }
  catch { return NextResponse.json({ error: "Invalid body" }, { status: 400 }); }

  // "Clone my voice" (5 credits, "mouth-synced new audio") was sold but never
  // built: the worker ignored it and returned the same captioned clip. Older
  // app builds still offer the toggle, so say so instead of charging for it.
  if (body.voiceClone) {
    return NextResponse.json(
      {
        error: `Translating in your own voice is not available. Turn off "Clone my voice" to translate the captions for ${TRANSLATION_CREDITS} credits.`,
        code: "voice_clone_unavailable",
      },
      { status: 409 },
    );
  }

  const svc = createServiceClient();

  const { data: clip, error } = await svc
    .from("clips")
    .select("id, user_id, status")
    .eq("id", clipId)
    .eq("user_id", user.id)
    .single();
  if (error || !clip || clip.status !== "ready") {
    return NextResponse.json({ error: "Clip not ready" }, { status: 404 });
  }

  // Pre-flight credit check; the worker's deduction is the one that counts.
  const cost = TRANSLATION_CREDITS;
  const { data: profile } = await svc
    .from("profiles")
    .select("credits_balance")
    .eq("id", user.id)
    .single();
  if (!profile || (profile.credits_balance as number) < cost) {
    return NextResponse.json(
      { error: `Insufficient credits — need ${cost}`, code: "credits" },
      { status: 402 },
    );
  }

  // Each translation is a paid model call and a failed one is refunded, so a script looping this
  // costs its caller nothing: braked per user (security round 2026-12-03, re-review). Counted only
  // for translations that are queued.
  const limited = await rateLimited(
    [
      { key: `rl:cf-translate:user:${user.id}`, rule: LIMITS.translateUser },
      { key: `rl:cf-translate:userday:${user.id}`, rule: LIMITS.translateUserDay },
    ],
    () => "Too many translations for now. Try again in a while.",
  );
  if (limited) return limited;

  const { data: derivative, error: dErr } = await svc
    .from("clip_derivatives")
    .insert({
      source_clip_id: clipId,
      user_id: user.id,
      kind: "translation",
      target_language: body.targetLanguage,
      voice_clone: false,
      status: "queued",
    })
    .select("id")
    .single();
  if (dErr || !derivative) {
    return NextResponse.json({ error: dErr?.message ?? "queue error" }, { status: 500 });
  }

  await derivativeQueue.add(
    "derivative",
    { derivativeId: derivative.id, userId: user.id, kind: "translation" },
    { jobId: derivative.id, attempts: 2, backoff: { type: "exponential", delay: 6000 } },
  );

  return NextResponse.json({ derivativeId: derivative.id });
}
