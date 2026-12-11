import { NextResponse } from "next/server";
import { dvSession } from "@/lib/dentvid/auth";
import { dvErrors } from "@/lib/dentvid/locale-server";
import { LIMITS } from "@/lib/rate-limit";
import { rateLimited } from "@/lib/rate-limit-server";
import { adminClient } from "@/lib/dentvid/clinic-requests";
import { sendEmail } from "@/lib/dentvid/email";
import { lifecycleConfig } from "@/lib/dentvid/lifecycle";
import { unsubscribeSecret } from "@/lib/dentvid/unsubscribe-token";
import { deleteRecipient, getRecipient, putRecipient, supabaseRecipientStore } from "@/lib/dentvid/extra-recipient";

// The clinic's second recipient for the Monday email (lib/dentvid/extra-recipient.ts). Owner-only.
// PUT { email } stores the address unconfirmed and emails it one confirmation link; DELETE removes it.
export const dynamic = "force-dynamic";

async function guard(write: boolean) {
  const { db, user } = await dvSession();
  const err = await dvErrors();
  if (!user) return { stop: NextResponse.json({ error: err.signIn }, { status: 401 }) } as const;
  if (write) {
    // Each PUT can send an email to an address that is not the account's: few per hour, few per day.
    const limited = await rateLimited(
      [
        { key: `rl:recipient:user:${user.id}`, rule: LIMITS.recipientUser },
        { key: `rl:recipient:user-day:${user.id}`, rule: LIMITS.recipientUserDay },
      ],
      () => err.tooMany,
    );
    if (limited) return { stop: limited } as const;
  }
  const admin = await adminClient();
  return { actor: { db, user }, store: supabaseRecipientStore(db, () => admin) } as const;
}

export async function GET() {
  const g = await guard(false);
  if ("stop" in g) return g.stop;
  return getRecipient(g.actor, g.store);
}

export async function PUT(req: Request) {
  const g = await guard(true);
  if ("stop" in g) return g.stop;
  if (Number(req.headers.get("content-length") ?? "0") > 1024) return NextResponse.json({ code: "too_large" }, { status: 413 });
  return putRecipient(g.actor, g.store, await req.json().catch(() => null), { send: sendEmail, secret: unsubscribeSecret(), base: lifecycleConfig().apiOrigin });
}

export async function DELETE() {
  const g = await guard(true);
  if ("stop" in g) return g.stop;
  return deleteRecipient(g.actor, g.store);
}
