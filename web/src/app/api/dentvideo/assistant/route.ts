import { NextResponse } from "next/server";
import { z } from "zod";
import { assistantText } from "@/content/dentvideo-assistant";
import { dvLocale } from "@/lib/dentvid/locale-server";
import { rateLimited } from "@/lib/rate-limit-server";
import { ASSISTANT_MAX_CHARS, ASSISTANT_MAX_TURNS, assistantEnabled, unitsOf } from "@/lib/dentvid/assistant-config";
import { beginTurn, budgetStore, endTurn, reserveMessage, settleUnits } from "@/lib/dentvid/assistant-budget";
import { assistantWho } from "@/lib/dentvid/assistant-server";
import { runAssistant } from "@/lib/dentvid/assistant";
import { logAssistantUsage, usageRow } from "@/lib/dentvid/assistant-usage";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Per person: a brake on bursts, in front of the spend caps (assistant-budget.ts). */
const RATE = { limit: 8, windowSec: 60 };

const Body = z
  .object({
    messages: z
      .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().min(1).max(ASSISTANT_MAX_CHARS * 4) }).strict())
      .min(1)
      .max(ASSISTANT_MAX_TURNS * 2),
  })
  .strict();

/**
 * One message to the in-app assistant. Cheapest refusal first, and nothing is sent to the provider
 * until every gate has passed:
 * kill switch -> session -> own clinic -> rate limit -> body -> one message at a time -> spend caps
 * (the message's reserve is held) -> the model -> the reserve is corrected to the real cost.
 * The reply's action buttons are proposals; they run only through ./action after a tap.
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

  const limited = await rateLimited([{ key: `rl:asst:user:${ctx.user.id}`, rule: RATE }], () => t.errors.tooMany);
  if (limited) return limited;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.messages[parsed.data.messages.length - 1].role !== "user") return NextResponse.json({ error: t.errors.failed, code: "invalid" }, { status: 400 });

  // An account without an active plan gets lower caps and its own shared pool (assistant-config.ts).
  const free = !ctx.plan.canMake;
  const store = await budgetStore().catch(() => null);
  const turn = await beginTurn(store, ctx.clinic.id);
  if (turn === "busy") return NextResponse.json({ error: t.errors.busy, code: "busy" }, { status: 429 });
  if (turn === "unavailable") return NextResponse.json({ error: t.errors.off, code: "cap_unavailable" }, { status: 503 });
  try {
    const budget = await reserveMessage(store, ctx.clinic.id, new Date(), undefined, free);
    if (!budget.ok) {
      const error = budget.reason === "day" ? t.errors.day : budget.reason === "month" ? t.errors.month : budget.reason === "global" ? t.errors.resting : t.errors.off;
      return NextResponse.json({ error, code: `cap_${budget.reason}` }, { status: budget.reason === "unavailable" ? 503 : 429 });
    }

    const reply = await runAssistant(ctx, parsed.data.messages, { apiKey: process.env.ANTHROPIC_API_KEY!.trim() });
    // A provider failure (a timeout above all) may have been billed without a usage report: it is
    // charged the flat reserve at least. Everything else is charged what the provider reported.
    const units = reply.outcome === "provider_error" ? Math.max(unitsOf(reply.usage), budget.reserved) : unitsOf(reply.usage);
    await settleUnits(store, ctx.clinic.id, budget.reserved, units, new Date(), undefined, free);
    await logAssistantUsage({ ...usageRow({ clinicId: ctx.clinic.id, ownerId: ctx.user.id, outcome: reply.outcome, rounds: reply.rounds, usage: reply.usage, tools: reply.tools, locale: ctx.locale }), units });

    if (reply.outcome === "internal_error") return NextResponse.json({ error: reply.text, code: reply.outcome }, { status: 500 });
    if (reply.outcome === "provider_error" || reply.outcome === "refused") return NextResponse.json({ error: reply.text, code: reply.outcome }, { status: 502 });
    return NextResponse.json({ reply: reply.text, buttons: reply.buttons });
  } finally {
    await endTurn(store, ctx.clinic.id);
  }
}
