import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NO_CREDITS_MESSAGE, RAW_BUCKET, TOO_BIG_MESSAGE, UPLOAD_MAX_BYTES, isOwnUploadPath } from "@/lib/upload-guard";
import { UploadJobOptions, startUploadJob } from "@/lib/upload-job";

// Direct-to-storage upload, step 2 of 2: the phone has PUT the file to the
// signed URL from POST /api/jobs/direct-upload. Only now is a job created, and
// only after the server has checked the object itself:
//
//  - the path is in the caller's own folder and has the shape this API hands
//    out (another account's file can never be named here);
//  - the object exists and its stored size is within UPLOAD_MAX_BYTES (a file
//    that slipped past is deleted);
//  - quota and credits, as for every job.
//
// The duration is checked by the worker's ffprobe as its first step, before
// any transcription is paid for: under 4 s the job fails with the credit
// returned, and a free account's source is clipped to its first 5 minutes.
//
// Idempotent per path: a retry after the app was woken in the background
// returns the job already created for that file.

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const raw = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!raw) return NextResponse.json({ error: "Invalid body", code: "bad_request" }, { status: 400 });
  const path = raw.path;
  if (!isOwnUploadPath(user.id, path)) {
    return NextResponse.json({ error: "That upload does not belong to this account.", code: "forbidden" }, { status: 403 });
  }
  const opts = UploadJobOptions.parse(raw);

  const svc = createServiceClient();

  const { data: existing } = await svc
    .from("video_jobs")
    .select("id")
    .eq("user_id", user.id)
    .eq("storage_path", path)
    .maybeSingle();
  if (existing?.id) return NextResponse.json({ jobId: existing.id, existing: true });

  const storage = svc.storage.from(RAW_BUCKET);
  const { data: info, error: infoErr } = await storage.info(path);
  if (infoErr || !info) {
    return NextResponse.json(
      { error: "The video did not finish uploading. Check your connection and try again.", code: "not_uploaded" },
      { status: 409 },
    );
  }
  const size = Number((info as { size?: number }).size ?? 0);
  if (!Number.isFinite(size) || size <= 0) {
    await storage.remove([path]).then(() => {}, () => {});
    return NextResponse.json({ error: "That file looks empty. Pick another video.", code: "empty" }, { status: 400 });
  }
  if (size > UPLOAD_MAX_BYTES) {
    await storage.remove([path]).then(() => {}, () => {});
    return NextResponse.json({ error: TOO_BIG_MESSAGE, code: "too_big" }, { status: 413 });
  }

  const { data: quota } = await svc.from("v_user_quota").select("*").eq("user_id", user.id).single();
  if (quota && quota.videos_used >= quota.videos_limit) {
    return NextResponse.json({ error: "Monthly limit reached. Upgrade your plan to continue.", code: "quota" }, { status: 402 });
  }
  const { data: balanceRow } = await svc.from("profiles").select("credits_balance").eq("id", user.id).maybeSingle();
  const balance = (balanceRow as { credits_balance?: number } | null)?.credits_balance;
  if (typeof balance === "number" && balance < 1) {
    // The file stays stored: after buying credits the app can finish this same upload.
    return NextResponse.json({ error: NO_CREDITS_MESSAGE, code: "no_credits" }, { status: 402 });
  }

  const started = await startUploadJob(svc, { userId: user.id, path, opts });
  if (!started.ok) return NextResponse.json({ error: started.error, code: started.code }, { status: started.status });
  return NextResponse.json({ jobId: started.jobId });
}
