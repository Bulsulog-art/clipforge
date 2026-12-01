import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { MemoryStore, slidingWindow } from "@/lib/rate-limit";
import {
  NO_CREDITS_MESSAGE,
  RAW_BUCKET as BUCKET,
  TOO_BIG_MESSAGE,
  UPLOAD_MAX_BYTES,
  contentTypeFor,
  directUploadPath,
  normaliseExtension,
  uploadLimits,
} from "@/lib/upload-guard";

// Direct-to-storage upload, step 1 of 2.
//
// The phone sends the video straight to Supabase Storage with a one-time
// signed upload URL, so the bytes never pass through this server (no Next
// body limit, no memory spike, no proxy timeout). Step 2,
// POST /api/jobs/direct-upload/complete, checks the stored object and only
// then creates the job.
//
// This route sits behind the middleware (per-IP flood limit, Origin check for
// cookie requests); its body is a few bytes of JSON.

/** Signed URLs per user per hour: each one can carry a file up to the storage limit. */
const PER_USER = { limit: 20, windowSec: 60 * 60 };
const userBuckets = new MemoryStore(50_000);

/** GET: the upload limits, so the app never hard-codes them (lib/upload-guard). */
export async function GET() {
  return NextResponse.json(uploadLimits(), { headers: { "cache-control": "public, max-age=300" } });
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { ext?: unknown; bytes?: unknown } | null;
  const ext = normaliseExtension(body?.ext);
  const bytes = Number(body?.bytes);
  if (!ext || !Number.isFinite(bytes) || bytes <= 0) {
    return NextResponse.json({ error: "Pick a video file (MP4 or MOV) and try again.", code: "bad_request" }, { status: 400 });
  }
  if (bytes > UPLOAD_MAX_BYTES) {
    return NextResponse.json({ error: TOO_BIG_MESSAGE, code: "too_big", ...uploadLimits() }, { status: 413 });
  }

  const limited = await slidingWindow(userBuckets, `direct-upload:${user.id}`, PER_USER);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many uploads started in the last hour. Wait a little and try again.", code: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  const svc = createServiceClient();
  const { data: quota } = await svc.from("v_user_quota").select("*").eq("user_id", user.id).single();
  if (quota && quota.videos_used >= quota.videos_limit) {
    return NextResponse.json({ error: "Monthly limit reached. Upgrade your plan to continue.", code: "quota" }, { status: 402 });
  }
  // Say "no credits" before the person waits for an upload the worker would refuse.
  const { data: balanceRow } = await svc.from("profiles").select("credits_balance").eq("id", user.id).maybeSingle();
  const balance = (balanceRow as { credits_balance?: number } | null)?.credits_balance;
  if (typeof balance === "number" && balance < 1) {
    return NextResponse.json({ error: NO_CREDITS_MESSAGE, code: "no_credits" }, { status: 402 });
  }

  const path = directUploadPath(user.id, ext);
  const { data, error } = await svc.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data?.token || !data?.signedUrl) {
    console.error("[jobs/direct-upload] could not sign", error?.message);
    return NextResponse.json({ error: "We could not start the upload. Please try again in a minute.", code: "storage" }, { status: 503 });
  }
  return NextResponse.json(
    { path, uploadUrl: data.signedUrl, token: data.token, contentType: contentTypeFor(ext), maxBytes: UPLOAD_MAX_BYTES },
    { headers: { "cache-control": "no-store" } },
  );
}
