import { atomFeed } from "@/lib/dentvid/feed";

// dentvideo.com/feed.xml (the middleware maps every dentvideo.com path into /dentvideo):
// an Atom feed of the newest guides and /videos pages (lib/dentvid/feed.ts).
export const dynamic = "force-static";

export function GET() {
  return new Response(atomFeed(), {
    headers: { "content-type": "application/atom+xml; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}
