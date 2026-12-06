import { NextResponse } from "next/server";
import { z } from "zod";
import { assistantText } from "@/content/dentvideo-assistant";
import { dvLocale } from "@/lib/dentvid/locale-server";
import { rateLimited } from "@/lib/rate-limit-server";
import { assistantEnabled } from "@/lib/dentvid/assistant-config";
import { assistantWho } from "@/lib/dentvid/assistant-server";
import { confirmAction } from "@/lib/dentvid/assistant-tools";

export const dynamic = "force-dynamic";

const RATE = { limit: 30, windowSec: 600 };

const Body = z.object({ tool: z.string().min(1).max(40), input: z.unknown() }).strict();

/**
 * The dentist tapped Confirm on a button the assistant offered. No model is involved here: the
 * input is validated again, checked again against the signed-in owner's own data, and then the
 * app's own server function runs (the one the app's own button calls), with its own rules.
 * A tool name that is not an action, or a video of another clinic, changes nothing.
 */
export async function POST(req: Request) {
  if (!assistantEnabled()) return NextResponse.json({ error: assistantText(await dvLocale()).errors.off, code: "off" }, { status: 503 });
  const who = await assistantWho();
  if (who.state !== "ok") {
    const t = assistantText(await dvLocale());
    return NextResponse.json({ error: who.state === "signedOut" ? t.errors.signIn : t.errors.off, code: who.state }, { status: who.state === "signedOut" ? 401 : 400 });
  }
  const { ctx } = who;
  const t = assistantText(ctx.locale);
  const limited = await rateLimited([{ key: `rl:asst:act:${ctx.user.id}`, rule: RATE }], () => t.errors.tooMany);
  if (limited) return limited;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: t.errors.actionFailed, code: "invalid" }, { status: 400 });
  const done = await confirmAction(ctx, parsed.data.tool, parsed.data.input);
  if (!done.ok) return NextResponse.json({ error: done.error, code: "refused" }, { status: 409 });
  return NextResponse.json({ ok: true, message: done.message ?? t.done });
}
