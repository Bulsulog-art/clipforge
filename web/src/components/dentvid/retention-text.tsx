"use client";

import { createContext, useContext } from "react";
import type { RetentionText } from "@/content/dentvideo-retention";

/**
 * The words for the calendar file, the services hint, the "still worth posting" list and a posted
 * video's results, in the page's language, handed over by the server page
 * (content/dentvideo-retention.ts holds all eight languages and stays on the server). Without a
 * provider these parts are simply not shown.
 */
export type RetentionUi = Pick<RetentionText, "calendar" | "services" | "backlog" | "results">;

const Ctx = createContext<RetentionUi | null>(null);

export function RetentionTextProvider({ text, children }: { text: RetentionUi; children: React.ReactNode }) {
  return <Ctx.Provider value={text}>{children}</Ctx.Provider>;
}

export const useRetentionText = () => useContext(Ctx);
