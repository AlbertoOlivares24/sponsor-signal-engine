import { describe, expect, it } from "vitest";
import { signalFingerprint } from "../src/domain/signalFingerprint.js";
import type { SponsorSignal } from "../src/domain/types.js";

describe("signal fingerprinting", () => {
  const baseSignal: SponsorSignal = {
    companyDomain: "nvidia.com",
    kind: "hiring_page",
    title: "Internships and new college grads",
    evidence: "NVIDIA lists internships and new college graduate roles.",
    source: "manual",
    url: "https://www.nvidia.com/en-us/about-nvidia/careers/?utm_source=test",
    capturedAt: "2026-06-22T00:00:00.000Z",
    confidence: 0.94
  };

  it("keeps the same fingerprint when tracking-only fields change", () => {
    expect(
      signalFingerprint({
        ...baseSignal,
        capturedAt: "2026-07-01T00:00:00.000Z",
        confidence: 0.5
      })
    ).toBe(signalFingerprint(baseSignal));
  });

  it("normalizes URLs before fingerprinting", () => {
    expect(
      signalFingerprint({
        ...baseSignal,
        url: "https://www.nvidia.com/en-us/about-nvidia/careers/#students"
      })
    ).toBe(signalFingerprint({ ...baseSignal, url: "https://nvidia.com/en-us/about-nvidia/careers/" }));
  });

  it("changes the fingerprint when the evidence changes materially", () => {
    expect(signalFingerprint({ ...baseSignal, evidence: "NVIDIA only lists senior sales roles." })).not.toBe(
      signalFingerprint(baseSignal)
    );
  });
});
