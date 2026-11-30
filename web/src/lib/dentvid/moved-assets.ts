/**
 * Sample files that Google crawled at an older address. Without these rules the
 * old address answered 404, and Search Console reported "Not found (404)" for
 * dentvideo.com (2026-11-19).
 * - Moved: answered with a permanent redirect to the file's current address.
 * - Removed with no successor: answered with 410 Gone, which tells Google the
 *   file is gone on purpose. A redirect to an unrelated page would be a soft 404.
 * Paths are as visitors see them on dentvideo.com (no /dentvideo prefix).
 */
const MOVED: Record<string, string> = {
  "/samples/caring-for-clear-aligners.jpg": "/samples/en/caring-for-clear-aligners.jpg",
  "/samples/caring-for-clear-aligners.mp4": "/samples/en/caring-for-clear-aligners.mp4",
  "/samples/proper-brushing-technique.jpg": "/samples/en/proper-brushing-technique.jpg",
  "/samples/proper-brushing-technique.mp4": "/samples/en/proper-brushing-technique.mp4",
  "/samples/whitening-myths-debunked.jpg": "/samples/en/whitening-myths-debunked.jpg",
  "/samples/whitening-myths-debunked.mp4": "/samples/en/whitening-myths-debunked.mp4",
};

const GONE = new Set<string>([
  "/samples/fr/visites-dentiste.jpg",
  "/samples/fr/visites-dentiste.mp4",
  "/samples/tr/dis-beyazlatma.jpg",
  "/samples/tr/dis-beyazlatma.mp4",
]);

export type MovedAsset = { kind: "moved"; location: string } | { kind: "gone" };

/** What an old sample address should answer, or null when it is not one. */
export function movedAsset(pathname: string): MovedAsset | null {
  const to = MOVED[pathname];
  if (to) return { kind: "moved", location: to };
  if (GONE.has(pathname)) return { kind: "gone" };
  return null;
}

export const MOVED_ASSETS = MOVED;
export const GONE_ASSETS = GONE;
