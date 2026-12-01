// The landing's Meta events (docs/ADS_TRACKING.md §9): fetched only with a pixel id set at build; sent only after consent.
export function metaPreviewEvent(kind: "view" | "lead"): void {
  if (process.env.NEXT_PUBLIC_META_PIXEL_ID) import("./meta-client").then((m) => (kind === "lead" ? m.metaLead() : m.metaTrack("ViewContent", { content_name: "logo_preview" })), () => {});
}
