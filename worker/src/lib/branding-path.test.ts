import { describe, expect, test } from "vitest";
import { isOwnBrandingLogoPath } from "./branding-path.js";

const ME = "1c9b4d7f-2e3a-4b6c-8d9e-0f1a2b3c4d5e";
const OTHER = "2d0c5e8a-3f4b-4c7d-9e0f-1a2b3c4d5e6f";

describe("ClipForge branding logo path is the user's own branding file", () => {
  test("the path the upload route writes is accepted", () => {
    for (const ext of ["png", "jpg", "jpeg", "webp"]) expect(isOwnBrandingLogoPath(ME, `${ME}/branding/logo.${ext}`)).toBe(true);
  });

  test("anything else in the bucket is refused (other users' faces, traversal, subfolders)", () => {
    const bad: unknown[] = [
      `${OTHER}/branding/logo.png`,
      `${OTHER}/faces/selfie.jpg`,
      `${ME}/faces/selfie.jpg`,
      `${ME}/branding/../../${OTHER}/faces/a.jpg`,
      `${ME}/branding/sub/logo.png`,
      `/${ME}/branding/logo.png`,
      `${ME}/branding/logo.svg`,
      `${ME}/branding/.png`,
      `${ME}/branding/logo.png?x=1`,
      `${ME}/branding/logo.png/`,
      `${ME}x/branding/logo.png`,
      "",
      null,
      undefined,
      42,
    ];
    for (const p of bad) expect(isOwnBrandingLogoPath(ME, p), String(p)).toBe(false);
  });

  test("a malformed user id never matches", () => {
    expect(isOwnBrandingLogoPath("../x", "../x/branding/logo.png")).toBe(false);
    expect(isOwnBrandingLogoPath("", "/branding/logo.png")).toBe(false);
  });
});
