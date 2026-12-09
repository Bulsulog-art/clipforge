/** Fills {placeholders}; an unknown one is left as is (the parity tests catch it). */
export function fillText(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
