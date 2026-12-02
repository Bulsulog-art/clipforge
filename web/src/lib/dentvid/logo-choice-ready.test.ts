import { beforeEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { _resetLogoChoiceReady, logoChoiceReady } from "./logo-url";

/** A db whose select of logo_quality answers as given, counting the calls. */
function db(answer: "ok" | "missing" | "throws") {
  let calls = 0;
  const d = {
    from: () => ({
      select: (cols: string) => {
        expect(cols).toBe("logo_quality");
        return {
          limit: async () => {
            calls++;
            if (answer === "throws") throw new Error("network");
            return { data: [], error: answer === "missing" ? { message: 'column dentvid_clinics.logo_quality does not exist' } : null };
          },
        };
      },
    }),
  };
  return { db: d as unknown as SupabaseClient, calls: () => calls };
}

describe("logoChoiceReady: 'Use my original file' only once migration 0032 is live (review M4)", () => {
  beforeEach(() => _resetLogoChoiceReady());

  it("false before the migration, or when the check itself fails", async () => {
    expect(await logoChoiceReady(db("missing").db)).toBe(false);
    _resetLogoChoiceReady();
    expect(await logoChoiceReady(db("throws").db)).toBe(false);
  });

  it("true once the column exists, and then it is not asked again", async () => {
    const d = db("ok");
    expect(await logoChoiceReady(d.db)).toBe(true);
    expect(await logoChoiceReady(d.db)).toBe(true);
    expect(d.calls()).toBe(1);
  });
});
