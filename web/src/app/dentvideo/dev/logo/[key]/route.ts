import { notFound } from "next/navigation";
import { DEV_LOGOS, type DevLogo } from "../../logo-fixtures";

/** Dev-only: a harness logo as a same-origin PNG. 404 unless DENTVIDEO_DEV_PREVIEW=1. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  if (process.env.DENTVIDEO_DEV_PREVIEW !== "1") notFound();
  const logo = DEV_LOGOS[(await params).key as DevLogo];
  if (!logo) notFound();
  const bytes = Buffer.from(logo.data.replace(/^data:image\/png;base64,/, ""), "base64");
  return new Response(new Uint8Array(bytes), { headers: { "content-type": "image/png", "cache-control": "no-store" } });
}
