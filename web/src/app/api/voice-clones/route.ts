import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * GET /api/voice-clones
 *
 * Lists the calling user's voice clones (with stable id + display name).
 * Used by AvatarStudio's voice picker to surface clones at the top.
 */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase
    .schema("clipforge")
    .from("voice_clones")
    .select("id, name, elevenlabs_voice_id, status, error_message, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[voice-clones] list failed", error.message);
    return NextResponse.json({ error: "Could not load your voices." }, { status: 500 });
  }

  return NextResponse.json({ clones: data ?? [] });
}

/**
 * POST /api/voice-clones — switched off (CF-COST-8, 2026-12-03).
 *
 * It added an ElevenLabs voice to the company account on every call, with no
 * count limit, no credit charge and no consumer (nothing in the worker reads
 * elevenlabs_voice_id since the translation voice clone was removed). That
 * account also narrates DentVideo. The endpoint now refuses before reading the
 * body, touching storage or calling ElevenLabs. GET and DELETE stay, so anyone
 * who added a voice before can still remove it. Bringing cloning back needs a
 * real consumer, a per-user cap, pricing and a consent step: an owner decision.
 */
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(
    {
      error: "Voice cloning is not available. You can still delete any voice you added before.",
      code: "voice_clone_unavailable",
    },
    { status: 410 },
  );
}
