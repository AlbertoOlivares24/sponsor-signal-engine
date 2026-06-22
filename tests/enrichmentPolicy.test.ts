import { describe, expect, it } from "vitest";
import { shouldEnrichCompany } from "../src/enrichment/enrichmentPolicy.js";

describe("enrichment skip policy", () => {
  const now = new Date("2026-06-22T12:00:00.000Z");

  it("skips companies researched within the refresh window", () => {
    expect(
      shouldEnrichCompany({
        lastCompletedAt: "2026-06-20T12:00:00.000Z",
        refreshDays: 14,
        force: false,
        now
      })
    ).toEqual({ shouldEnrich: false, skippedReason: "searched_recently" });
  });

  it("allows stale companies and forced refreshes", () => {
    expect(
      shouldEnrichCompany({
        lastCompletedAt: "2026-05-01T12:00:00.000Z",
        refreshDays: 14,
        force: false,
        now
      }).shouldEnrich
    ).toBe(true);

    expect(
      shouldEnrichCompany({
        lastCompletedAt: "2026-06-20T12:00:00.000Z",
        refreshDays: 14,
        force: true,
        now
      }).shouldEnrich
    ).toBe(true);
  });
});
