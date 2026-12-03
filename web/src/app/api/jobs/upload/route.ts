import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { videoQueue } from "@/lib/queue";
import { allowedOrigins, isBadOrigin } from "@/lib/origin-guard";
import { API_GLOBAL_PER_IP, MemoryStore, clientIp, slidingWindow } from "@/lib/rate-limit";
import {
  NO_CREDITS_MESSAGE,
  contentLengthError,
  contentTypeFor,
  fileSizeError,
  normaliseExtension,
} from "@/lib/upload-guard";
import { isOwnedStoragePath } from "@/lib/security";
import { sizeBucket, type UploadRefusal } from "@/lib/upload-refusal";

// This route is excluded from the middleware matcher (src/middleware.ts): with
// middleware in front, Next.js hands a route only the first 10 MB of the body,
// so every real phone video arrived truncated and failed. The two checks the
// middleware did for it, the per-IP flood limit and the Origin (CSRF) guard,
// run here instead, before any auth or database work.
const buckets = new MemoryStore(50_000);

/**
 * Record one refused upload (CF-FR-1: 9 of 12 people who pressed Start never
 * got a job row, and nothing said why). Writes one app_events row and one log
 * line. Never throws and never changes the response: a logging failure is
 * swallowed. 429s are logged only, so a flood cannot become a flood of writes.
 * No token, email or file name is recorded.
 */
async function recordRefusal(req: Request, code: UploadRefusal, status: number, userId: string | null) {
  const props = {
    code,
    status,
    size_bucket: sizeBucket(req.headers.get("content-length")),
    client: (req.headers.get("authorization") ?? "").toLowerCase().startsWith("bearer ") ? "ios" : "web",
  };
  console.warn("[jobs/upload] refused", JSON.stringify(props));
  if (status === 429) return;
  try {
    await createServiceClient().from("app_events").insert({ user_id: userId, event: "upload_refused", props });
  } catch {
    // Logging must never change what the caller gets back.
  }
}

async function refuse(
  req: Request,
  code: UploadRefusal,
  status: number,
  userId: string | null,
  body: Record<string, unknown>,
  headers?: Record<string, string>,
) {
  await recordRefusal(req, code, status, userId);
  return NextResponse.json(body, { status, headers });
}

export async function POST(req: Request) {
  const limited = await slidingWindow(buckets, `upload:${clientIp(req.headers)}`, API_GLOBAL_PER_IP);
  if (!limited.ok) {
    return refuse(req, "rate_limited", 429, null, { error: "Too many requests" }, {
      "Retry-After": String(limited.retryAfterSec),
    });
  }
  if (
    isBadOrigin({
      pathname: new URL(req.url).pathname,
      method: req.method,
      origin: req.headers.get("origin"),
      authorization: req.headers.get("authorization"),
      allowed: allowedOrigins(process.env),
    })
  ) {
    return refuse(req, "bad_origin", 403, null, { error: "Bad Origin" });
  }
  // Refuse an oversized upload before reading a byte of it.
  const declaredTooBig = contentLengthError(req.headers.get("content-length"));
  if (declaredTooBig) {
    return refuse(req, "too_big_declared", 413, null, { error: declaredTooBig, code: "too_big" });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return refuse(req, "unauthorized", 401, null, { error: "Unauthorized" });

  // Enforce the monthly video quota BEFORE we parse the (up to 4GB) body and
  // upload it to storage. The URL-source route (api/jobs/route.ts) already does
  // this; the upload route skipped it entirely, so a free/over-limit user could
  // bypass the limit and burn a 4GB upload + a full render. Same check, earliest
  // possible point.
  const svc = createServiceClient();
  const { data: quota } = await svc
    .from("v_user_quota")
    .select("*")
    .eq("user_id", user.id)
    .single();
  if (quota && quota.videos_used >= quota.videos_limit) {
    return refuse(req, "quota", 402, user.id, { error: "Monthly limit reached. Upgrade your plan to continue." });
  }

  // The worker charges one credit per render and fails a job it cannot pay
  // for. Say so now, before the person waits for a 50 MB upload.
  const { data: balanceRow } = await svc
    .from("profiles")
    .select("credits_balance")
    .eq("id", user.id)
    .maybeSingle();
  const balance = (balanceRow as { credits_balance?: number } | null)?.credits_balance;
  if (typeof balance === "number" && balance < 1) {
    return refuse(req, "no_credits", 402, user.id, { error: NO_CREDITS_MESSAGE, code: "no_credits" });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    // A body cut off in transit or a malformed multipart payload. Without this
    // the route threw and the app could only say "Server returned 500".
    return refuse(req, "bad_body", 400, user.id, {
      error: "The upload did not arrive complete. Check your connection and try again.",
      code: "bad_body",
    });
  }
  const file = form.get("file");
  const niche = String(form.get("niche") ?? "motivation");
  const language = String(form.get("language") ?? "en");
  // Optional ClipAnything brief — only clip moments matching this request.
  const clipPrompt = String(form.get("prompt") ?? "").trim().slice(0, 280);
  // Optional caption style.
  const CAPTION_STYLES = ["bold-pop", "clean", "neon", "hype", "minimal"] as const;
  const rawCaptionStyle = String(form.get("captionStyle") ?? "");
  const captionStyle = (CAPTION_STYLES as readonly string[]).includes(rawCaptionStyle)
    ? rawCaptionStyle
    : undefined;
  // Optional output aspect.
  const ASPECTS = ["9:16", "1:1", "16:9"] as const;
  const rawAspect = String(form.get("aspect") ?? "");
  const aspect = (ASPECTS as readonly string[]).includes(rawAspect) ? rawAspect : undefined;
  // Optional thumbnail style. Worker switches FFmpeg recipe on this.
  const rawThumbStyle = String(form.get("thumbnailStyle") ?? "");
  const thumbnailStyle: "mrbeast" | "cinematic" | "minimal" | undefined =
    rawThumbStyle === "mrbeast" || rawThumbStyle === "cinematic" || rawThumbStyle === "minimal"
      ? rawThumbStyle
      : undefined;

  if (!(file instanceof File)) {
    return refuse(req, "missing_file", 400, user.id, { error: "file missing" });
  }
  const sizeError = fileSizeError(file.size);
  if (sizeError) {
    const tooBig = file.size > 0;
    return refuse(req, tooBig ? "too_big" : "empty", tooBig ? 413 : 400, user.id, {
      error: sizeError,
      code: tooBig ? "too_big" : "empty",
    });
  }

  // The extension goes into a storage path, so it must be one of the known
  // video containers (CF-SEC-1: a "%2e%2e" file name used to reach the storage
  // URL unencoded and could plant files in any bucket or folder). A name with
  // no dot, or an unknown extension, is stored as mp4: ffmpeg reads the
  // container, not the name, so legitimate uploads keep working.
  const ext = normaliseExtension(file.name.includes(".") ? file.name.split(".").pop() : "mp4") ?? "mp4";
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  if (!isOwnedStoragePath(path, user.id)) {
    return refuse(req, "bad_type", 400, user.id, { error: "Use an mp4, mov, m4v, webm or mkv file", code: "bad_type" });
  }
  // Re-type the Blob without copying it: storage-js ignores the contentType
  // option for Blob bodies, so a client-chosen type (text/html) would stick.
  const body = file.slice(0, file.size, contentTypeFor(ext));

  const { error: upErr } = await svc.storage
    .from("clipforge-videos-raw")
    .upload(path, body, { contentType: contentTypeFor(ext), upsert: false });
  if (upErr) {
    console.error("[jobs/upload] storage upload failed", upErr.message);
    return refuse(req, "storage", 500, user.id, {
      error: "We could not store the video. Please try again in a minute.",
      code: "storage",
    });
  }

  const { data: job, error } = await svc
    .from("video_jobs")
    .insert({
      user_id: user.id,
      source_type: "upload",
      storage_path: path,
      title: file.name,
      niche, language,
      clip_prompt: clipPrompt || null,
      caption_style: captionStyle ?? null,
      aspect_ratio: aspect ?? null,
      status: "queued",
    })
    .select("id")
    .single();
  if (error || !job) {
    if (error) console.error("[jobs/upload] job insert failed", error.message);
    await svc.storage.from("clipforge-videos-raw").remove([path]).then(() => {}, () => {});
    return refuse(req, "db", 500, user.id, { error: "We could not start the job. Please try again." });
  }

  // Match the URL-source priority bands (see api/jobs/route.ts). Plus
  // users render first when the queue is congested.
  const { data: profile } = await svc
    .from("profiles")
    .select("tier")
    .eq("id", user.id)
    .maybeSingle();
  const tier = (profile?.tier as string | undefined) ?? "free";
  const priority =
    tier === "agency" ? 1 :
    tier === "pro"    ? 5 :
    tier === "starter" ? 10 : 100;

  try {
    await videoQueue.add(
      "ingest",
      {
        jobId: job.id,
        userId: user.id,
        sourceType: "upload",
        storagePath: path,
        niche,
        language,
        clipPrompt: clipPrompt || undefined,
        captionStyle,
        aspect,
        thumbnailStyle,
      },
      { jobId: job.id, attempts: 3, backoff: { type: "exponential", delay: 5000 }, priority },
    );
  } catch {
    // Queue hiccup: mark the row failed and drop the uploaded raw file so we
    // don't leave a stuck "queued" job + orphaned storage object.
    await svc
      .from("video_jobs")
      .update({ status: "failed", error_message: "Could not start the job — please try again" })
      .eq("id", job.id);
    await svc.storage.from("clipforge-videos-raw").remove([path]).then(() => {}, () => {});
    return refuse(req, "queue", 503, user.id, { error: "Could not enqueue job, please try again" });
  }

  return NextResponse.json({ jobId: job.id });
}
