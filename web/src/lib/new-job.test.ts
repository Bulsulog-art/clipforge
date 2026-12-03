import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, jobErrorMessage, uploadSizeError } from "./new-job";

describe("uploadSizeError", () => {
  it("accepts a normal file and one exactly at the cap", () => {
    expect(uploadSizeError(50 * 1024 * 1024)).toBeNull();
    expect(uploadSizeError(MAX_UPLOAD_BYTES)).toBeNull();
  });

  it("refuses an empty file and one over the cap before uploading", () => {
    expect(uploadSizeError(0)).toMatch(/empty/);
    expect(uploadSizeError(NaN)).toMatch(/empty/);
    expect(uploadSizeError(MAX_UPLOAD_BYTES + 1)).toMatch(/over 50 MB/);
  });
});

describe("jobErrorMessage", () => {
  it("shows the API's own message when there is one", () => {
    expect(jobErrorMessage(402, "Monthly limit reached. Upgrade your plan to continue.", "Upload failed")).toBe(
      "Monthly limit reached. Upgrade your plan to continue.",
    );
  });

  it("explains a proxy 413 that carries no JSON", () => {
    expect(jobErrorMessage(413, undefined, "Upload failed")).toMatch(/too big/);
  });

  it("explains an expired session", () => {
    expect(jobErrorMessage(401, "Unauthorized", "Upload failed")).toMatch(/Log in again/);
  });

  it("says a 5xx is on our side", () => {
    expect(jobErrorMessage(502, null, "Upload failed")).toMatch(/^Upload failed\. Our side/);
  });

  it("falls back to the given text otherwise", () => {
    expect(jobErrorMessage(400, { nested: true }, "Failed to create job")).toBe("Failed to create job");
  });
});

describe("needsCredits (CF-MW-3)", () => {
  it("offers a way to buy credits on a 402 / no_credits refusal", async () => {
    const { needsCredits } = await import("./new-job");
    expect(needsCredits(402, "no_credits")).toBe(true);
    expect(needsCredits(402, undefined)).toBe(true);
    expect(needsCredits(400, "bad_body")).toBe(false);
    expect(needsCredits(413, "too_big")).toBe(false);
    expect(needsCredits(500, undefined)).toBe(false);
  });
});
