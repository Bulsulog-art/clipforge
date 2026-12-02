import { describe, it, expect } from "vitest";
import { chosenPhotoIds, cleanPhotoIds, withBackgrounds } from "./index";
import { photosFor } from "../items";

describe("photo helpers", () => {
  it("keeps known ids only, once each, at most four", () => {
    expect(cleanPhotoIds(["implants-05", "implants-05", "nope-01", 7, "whitening-01", "whitening-03", "whitening-07", "whitening-08"])).toEqual([
      "implants-05",
      "whitening-01",
      "whitening-03",
      "whitening-07",
    ]);
    expect(cleanPhotoIds("implants-05")).toEqual([]);
  });

  it("drops photos retired after the audit (KM-85): a clinic cannot pick them, a stored plan does not show them as chosen", () => {
    expect(cleanPhotoIds(["clinic-07", "clinic-01", "hygiene-04", "kids-02", "kids-01"])).toEqual(["clinic-01", "kids-01"]);
    expect(withBackgrounds({ title: "t" }, ["clinic-07"])).toEqual({ title: "t" });
    expect(chosenPhotoIds({ backgrounds: ["/dentvideo/backgrounds/clinic-07.jpg", "/dentvideo/backgrounds/clinic-01.jpg"] })).toEqual(["clinic-01"]);
  });

  it("puts photos on a plan and takes them off again", () => {
    const plan = { title: "t", scenes: [] as unknown[] };
    const on = withBackgrounds(plan, ["implants-05"]);
    expect(on).toEqual({ ...plan, backgrounds: ["/dentvideo/backgrounds/implants-05.jpg"] });
    expect(chosenPhotoIds(on)).toEqual(["implants-05"]);
    expect("backgrounds" in withBackgrounds(on, [])).toBe(false);
  });
});

describe("photosFor (library card data)", () => {
  const plan = { title: "Zahnimplantat", scenes: [{ kind: "hook", text: "Ein Implantat aus Titan" }], backgrounds: ["/dentvideo/backgrounds/implants-07.jpg"] };

  it("uses stored suggestions, with the photos in use first", () => {
    const p = photosFor({ kind: "generated", plan, suggested_backgrounds: ["implants-05", "implants-07", "bogus-01"], restyle_status: "queued", restyle_requested_at: new Date().toISOString() })!;
    expect(p.suggested).toEqual(["implants-07", "implants-05"]);
    expect(p.chosen).toEqual(["implants-07"]);
    expect(p.status).toBe("queued");
  });

  it("a re-render queued for more than 30 minutes shows as failed (the clinic can try again)", () => {
    const old = new Date(Date.now() - 31 * 60_000).toISOString();
    expect(photosFor({ kind: "generated", plan, restyle_status: "queued", restyle_requested_at: old })!.status).toBe("failed");
    expect(photosFor({ kind: "generated", plan, restyle_status: "queued", restyle_requested_at: null })!.status).toBe("failed");
    expect(photosFor({ kind: "generated", plan, restyle_status: null })!.status).toBeUndefined();
  });

  it("computes suggestions for videos made before there were any", () => {
    const p = photosFor({ kind: "generated", plan, topic: { service: "Implantologie" } })!;
    expect(p.suggested.length).toBeGreaterThanOrEqual(10);
    expect(p.suggested[0]).toBe("implants-07");
  });

  it("a stored strip from before the audit (KM-85) loses its retired photos, chosen or suggested", () => {
    const old = { ...plan, backgrounds: ["/dentvideo/backgrounds/clinic-07.jpg", "/dentvideo/backgrounds/implants-07.jpg"] };
    const p = photosFor({ kind: "generated", plan: old, suggested_backgrounds: ["implants-03", "implants-04", "clinic-07", "implants-05"] })!;
    expect(p.chosen).toEqual(["implants-07"]);
    expect(p.suggested).toEqual(["implants-07", "implants-05"]);
  });

  it("offers nothing for recordings", () => {
    expect(photosFor({ kind: "recording", plan: null })).toBeUndefined();
  });
});
