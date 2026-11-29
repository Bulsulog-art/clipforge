import { NextResponse, type NextRequest } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { SIGNABLE_BUCKETS, isOwnedStoragePath } from "@/lib/security";

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const path = url.searchParams.get("path");
  const bucket = url.searchParams.get("bucket") ?? "clipforge-videos-rendered";
  const download = url.searchParams.get("download") === "1";
  if (!path) return NextResponse.json({ error: "path missing" }, { status: 400 });

  // `bucket` is fully attacker-controllable and goes into the storage URL
  // unencoded: a prefix check let "clipforge-x/../<other bucket>/<file>?"
  // sign any object on the project (other users' and other apps' files).
  // Exact names only.
  if (!SIGNABLE_BUCKETS.has(bucket)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // Ownership + path-traversal guard: plain segments under the caller's own
  // `${userId}/` (no `..`, and no `%2e%2e` the URL parser would turn into one).
  if (!isOwnedStoragePath(path, user.id)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const svc = createServiceClient();
  const { data, error } = await svc.storage
    .from(bucket)
    .createSignedUrl(path, 60 * 15, { download });
  if (error || !data) return NextResponse.json({ error: error?.message ?? "sign" }, { status: 500 });

  return NextResponse.redirect(data.signedUrl);
}
