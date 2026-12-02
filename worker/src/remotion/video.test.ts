import { describe, expect, it } from "vitest";
import { asStatic, shownPhotos } from "./Video.js";

describe("asStatic", () => {
  it("resolves a staged file against the public folder", () => {
    expect(asStatic("abc/voiceover.mp3")).toBe("/abc/voiceover.mp3");
  });
  it("passes URLs through, including the browser preview's blob: and data: logos", () => {
    for (const src of ["https://x.test/logo.png", "http://x.test/a.mp3", "blob:https://dentvideo.com/123", "data:image/png;base64,AAAA"])
      expect(asStatic(src)).toBe(src);
  });
});

describe("shownPhotos", () => {
  it("draws the staged files when there are any, else the plan's paths", () => {
    expect(shownPhotos({ backgrounds: ["/dentvideo/backgrounds/clinic-01.jpg"] }, ["r1/clinic-01.jpg"])).toEqual(["r1/clinic-01.jpg"]);
    expect(shownPhotos({ backgrounds: ["/dentvideo/backgrounds/clinic-01.jpg"] })).toEqual(["/dentvideo/backgrounds/clinic-01.jpg"]);
    expect(shownPhotos({})).toEqual([]);
  });

  it("never draws a photo retired after the audit (KM-85), from a stored plan or a staged file", () => {
    const stored = ["/dentvideo/backgrounds/clinic-07.jpg", "/dentvideo/backgrounds/kids-01.jpg", "/dentvideo/backgrounds/implants-03.jpg"];
    expect(shownPhotos({ backgrounds: stored })).toEqual(["/dentvideo/backgrounds/kids-01.jpg"]);
    expect(shownPhotos({ backgrounds: stored }, ["r1/clinic-07.jpg", "r1/kids-01.jpg"])).toEqual(["r1/kids-01.jpg"]);
    // Only retired photos: no photo layer, the plain theme background as before photos existed.
    expect(shownPhotos({ backgrounds: ["/dentvideo/backgrounds/clinic-07.jpg"] })).toEqual([]);
  });

  it("never ends on a stock treatment room (KM-67, KM-97: the sign-off with the clinic's logo and name), whoever ordered it", () => {
    const stock = "/dentvideo/backgrounds/clinic-42.jpg";
    const room = "/dentvideo/backgrounds/clinic-01.jpg";
    const brush = "/dentvideo/backgrounds/hygiene-13.jpg";
    const chair = "/dentvideo/backgrounds/clinic-13.jpg";
    // A clinic's own order or a stored plan ending on one: it trades places with the nearest photo before it that
    // is not a stock room, never with the opener (frame 0 and the poster stay).
    expect(shownPhotos({ backgrounds: [brush, chair, stock] })).toEqual([brush, stock, chair]);
    const other = "/dentvideo/backgrounds/clinic-40.jpg";
    expect(shownPhotos({ backgrounds: [brush, chair, other, stock] })).toEqual([brush, stock, other, chair]);
    // Anywhere else it stays where it was; clinic-01 (generated, not a real practice) may close a video.
    expect(shownPhotos({ backgrounds: [stock, brush, chair] })).toEqual([stock, brush, chair]);
    expect(shownPhotos({ backgrounds: [brush, chair, room] })).toEqual([brush, chair, room]);
    // Nothing but the opener to trade with: the trailing stock rooms are not drawn (never a room on frame 0
    // that the clinic did not put there), in the render and the browser preview alike.
    expect(shownPhotos({ backgrounds: [brush, stock] })).toEqual([brush]);
    expect(shownPhotos({ backgrounds: [brush, stock] }, ["r1/hygiene-13.jpg", "r1/clinic-42.jpg"])).toEqual(["r1/hygiene-13.jpg"]);
    expect(shownPhotos({ backgrounds: [brush, other, stock] })).toEqual([brush]);
    // Only stock rooms, or one alone: they stay (a photo rather than none).
    expect(shownPhotos({ backgrounds: [stock] })).toEqual([stock]);
    expect(shownPhotos({ backgrounds: [other, stock] })).toEqual([other, stock]);
    // With the never-open rule first: the dark photo moves behind the brush, then the room trades with it.
    expect(shownPhotos({ backgrounds: ["/dentvideo/backgrounds/cleaning-42.jpg", brush, stock] })).toEqual([brush, stock, "/dentvideo/backgrounds/cleaning-42.jpg"]);
  });

  it("never opens on a photo that must not open a video (cleaning-42, dark: frame 0 and the poster), whoever ordered it", () => {
    const dark = "/dentvideo/backgrounds/cleaning-42.jpg";
    const room = "/dentvideo/backgrounds/clinic-01.jpg";
    const brush = "/dentvideo/backgrounds/hygiene-13.jpg";
    // A clinic's own order or a stored plan with it first: it moves behind the first photo that may open.
    expect(shownPhotos({ backgrounds: [dark, room, brush] })).toEqual([room, dark, brush]);
    expect(shownPhotos({ backgrounds: [dark, room] }, ["r1/cleaning-42.jpg", "r1/clinic-01.jpg"])).toEqual(["r1/clinic-01.jpg", "r1/cleaning-42.jpg"]);
    // Anywhere else it stays where it was.
    expect(shownPhotos({ backgrounds: [room, brush, dark] })).toEqual([room, brush, dark]);
    // Alone it is not drawn at all (the plain theme background), and a retired photo does not count as an opener.
    expect(shownPhotos({ backgrounds: [dark] })).toEqual([]);
    expect(shownPhotos({ backgrounds: [dark, "/dentvideo/backgrounds/clinic-07.jpg"] })).toEqual([]);
  });
});
