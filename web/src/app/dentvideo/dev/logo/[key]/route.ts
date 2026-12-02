import { notFound } from "next/navigation";
import { DEV_LOGOS, type DevLogo } from "../../logo-fixtures";

/** Dev-only: a harness logo as a same-origin PNG. 404 unless DENTVIDEO_DEV_PREVIEW=1. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  if (process.env.DENTVIDEO_DEV_PREVIEW !== "1") notFound();
  const key = (await params).key;
  // Own keys only: "constructor" or "__proto__" are not logos.
  if (!Object.hasOwn(DEV_LOGOS, key)) notFound();
  const logo = DEV_LOGOS[key as DevLogo];
  const bytes = Buffer.from(logo.data.replace(/^data:image\/png;base64,/, ""), "base64");
  return new Response(new Uint8Array(bytes), { headers: { "content-type": "image/png", "cache-control": "no-store" } });
}
