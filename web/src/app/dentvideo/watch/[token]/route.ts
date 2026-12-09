import { serveSharePage } from "@/lib/dentvid/share-links-server";

// One approved video for a patient (lib/dentvid/share-links.ts), by a signed link the clinic can
// turn off. A route handler, not a page: it stands outside the site's layout on purpose (no header,
// footer, cookie banner, ad capture or pixel), and it collects nothing about who opens it.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return serveSharePage(req, "video", (await params).token);
}
