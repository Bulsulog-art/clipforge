/**
 * The `dir` of a free-text field the clinic may fill in another script. Empty, it follows the page
 * (`dir="auto"` on an empty field resolves to left-to-right, so an Arabic page showed its example
 * left-aligned with the full stop on the wrong side); once something is typed, the text decides.
 */
export function fieldDir(value: string): "auto" | undefined {
  return value ? "auto" : undefined;
}
