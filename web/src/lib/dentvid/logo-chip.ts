/**
 * The chip a clinic's logo sits on anywhere the app shows it (Settings
 * preview, the wizard's summary, /admin): the one the videos draw. A cleaned
 * logo is often a white mark whose background was removed, so drawn on plain
 * white it would vanish. `decision` is its stored plate decision
 * (logo_quality.treatment / .plate, or the PNG's own marker); unknown → white,
 * as before.
 */
export type LogoDecision = { treatment?: "light" | "dark" | "none"; plate?: string } | null | undefined;

/** The dark chip outside a video (no theme to take it from): a near-black, as remotion/logo-normalise.ts DARK_PLATE. */
export const APP_DARK_CHIP = "#0F172A";

export function logoChipBackground(decision: LogoDecision): string {
  if (!decision?.treatment) return "#FFFFFF";
  if (decision.plate && /^#[0-9A-Fa-f]{6}$/.test(decision.plate)) return decision.plate;
  if (decision.treatment === "dark") return APP_DARK_CHIP;
  return decision.treatment === "none" ? "transparent" : "#FFFFFF";
}
