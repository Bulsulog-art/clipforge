"use client";

import { useEffect, useState, type ComponentType } from "react";

// Meta (docs/ADS_TRACKING.md §9): the logic is its own chunk, fetched only with a pixel id set at build.
export function MetaPixel() {
  const [Run, setRun] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_META_PIXEL_ID) import("./meta-pixel-run").then((m) => setRun(() => m.MetaPixelRun), () => {});
  }, []);
  return Run ? <Run /> : null;
}
