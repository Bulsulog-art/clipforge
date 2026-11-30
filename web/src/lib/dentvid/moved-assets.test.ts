import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GONE_ASSETS, MOVED_ASSETS, movedAsset } from "./moved-assets";

const PUBLIC = path.resolve(__dirname, "../../../public/dentvideo");

describe("moved sample files", () => {
  it("redirects each old address to a file that exists", () => {
    for (const [from, to] of Object.entries(MOVED_ASSETS)) {
      expect(movedAsset(from)).toEqual({ kind: "moved", location: to });
      expect(fs.existsSync(path.join(PUBLIC, to)), to).toBe(true);
      // The old address must really be gone, or the rule would hide a live file.
      expect(fs.existsSync(path.join(PUBLIC, from)), from).toBe(false);
    }
  });

  it("answers 410 only for files that no longer exist", () => {
    for (const p of GONE_ASSETS) {
      expect(movedAsset(p)).toEqual({ kind: "gone" });
      expect(fs.existsSync(path.join(PUBLIC, p)), p).toBe(false);
    }
  });

  it("leaves every other address alone", () => {
    expect(movedAsset("/samples/en/whitening-myths-debunked.mp4")).toBeNull();
    expect(movedAsset("/samples/fr/detartrage.mp4")).toBeNull();
    expect(movedAsset("/")).toBeNull();
    expect(movedAsset("/SAMPLES/whitening-myths-debunked.mp4")).toBeNull();
  });
});
