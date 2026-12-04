import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { videoQueue } from "@/lib/queue";
import { allowedOrigins, isBadOrigin } from "@/lib/origin-guard";
import { API_GLOBAL_PER_IP, MemoryStore, clientIp, slidingWindow } from "@/lib/rate-limit";
import { NO_CREDITS_MESSAGE, contentLengthError, fileSizeError } from "@/lib/upload-guard";

// This route is excluded from the middleware matcher (src/middleware.ts): with
// middleware in front, Next.js hands a route only the first 10 MB of the body,
// so every real phone video arrived truncated and failed. The two checks the
// middleware did for it, the per-IP flood limit and the Origin (CSRF) guard,
// run here instead, before any auth or database work.
const buckets = new MemoryStore(50_000);

export async function POST(req: Request) {
  const limited = await slidingWindow(buckets, `upload:${clientIp(req.headers)}`, API_GLOBAL_PER_IP);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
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
    return NextResponse.json({ error: "Bad Origin" }, { status: 403 });
  }
  // Refuse an oversized upload before reading a byte of it.
  const declaredTooBig = contentLengthError(req.headers.get("content-length"));
  if (declaredTooBig) {
    return NextResponse.json({ error: declaredTooBig, code: "too_big" }, { status: 413 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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
    return NextResponse.json(
      { error: "Monthly limit reached. Upgrade your plan to continue." },
      { status: 402 },
    );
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
    return NextResponse.json({ error: NO_CREDITS_MESSAGE, code: "no_credits" }, { status: 402 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    // A body cut off in transit or a malformed multipart payload. Without this
    // the route threw and the app could only say "Server returned 500".
    return NextResponse.json(
      { error: "The upload did not arrive complete. Check your connection and try again.", code: "bad_body" },
      { status: 400 },
    );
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
    return NextResponse.json({ error: "file missing" }, { status: 400 });
  }
  const sizeError = fileSizeError(file.size);
  if (sizeError) {
    return NextResponse.json({ error: sizeError, code: file.size > 0 ? "too_big" : "empty" }, { status: file.size > 0 ? 413 : 400 });
  }

  // The extension comes from the file's name: plain letters and digits only, so the path stays one the
  // worker accepts as this user's own (worker/src/lib/clipforge-ownership.ts isOwnStoragePath).
  const nameExt = (file.name.split(".").pop() ?? "").toLowerCase();
  const ext = /^[a-z0-9]{1,8}$/.test(nameExt) ? nameExt : "mp4";
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;

  const { error: upErr } = await svc.storage
    .from("clipforge-videos-raw")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) {
    console.error("[jobs/upload] storage upload failed", upErr.message);
    return NextResponse.json(
      { error: "We could not store the video. Please try again in a minute.", code: "storage" },
      { status: 500 },
    );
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
  if (error || !job) return NextResponse.json({ error: error?.message ?? "db" }, { status: 500 });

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
    return NextResponse.json({ error: "Could not enqueue job, please try again" }, { status: 503 });
  }

  return NextResponse.json({ jobId: job.id });
}
