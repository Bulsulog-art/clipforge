import { serveSharePage } from "@/lib/dentvid/share-links-server";

// The waiting-room page (lib/dentvid/share-links.ts): a clinic's approved videos on a loop, by a
// signed link the clinic can turn off. A route handler, not a page: it stands outside the site's
// layout on purpose (no header, footer, cookie banner, ad capture or pixel on a screen patients see).
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return serveSharePage(req, "playlist", (await params).token);
}
