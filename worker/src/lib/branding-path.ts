/**
 * The ClipForge branding logo's storage path: `<user id>/branding/<name>.<png|jpg|jpeg|webp>`, as
 * /api/branding/upload writes it (`<user id>/branding/logo.<ext>`), and nothing else. The
 * clip_branding row is writable by its user (policy "branding self all") and the worker signs
 * logo_path with the service role: without this check a user could point it at any object in the
 * private clipforge-faces bucket (other users' face images among them) and have it drawn on their
 * own clips. One file name, no "..", no leading slash. Same rule on the web: web/src/lib/branding-path.ts.
 */
export function isOwnBrandingLogoPath(userId: string, logoPath: unknown): logoPath is string {
  if (typeof logoPath !== "string" || !/^[A-Za-z0-9-]{1,64}$/.test(userId)) return false;
  const prefix = `${userId}/branding/`;
  return logoPath.startsWith(prefix) && /^[A-Za-z0-9_-]{1,64}\.(png|jpe?g|webp)$/.test(logoPath.slice(prefix.length));
}
