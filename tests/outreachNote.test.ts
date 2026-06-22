import { describe, expect, it } from "vitest";
import { buildOutreachNote } from "../src/domain/outreachNote.js";
import { scoreSponsorFit } from "../src/domain/scoring.js";
import type { CompanyInput, SponsorSignal } from "../src/domain/types.js";

describe("outreach note generation", () => {
  it("produces a concrete plain-text why-this-company note with evidence links and no em dash", () => {
    const company: CompanyInput = {
      name: "NVIDIA",
      domain: "nvidia.com",
      industry: "AI Infrastructure",
      size: "enterprise",
      region: "US",
      tags: ["gpu", "developer"]
    };
    const signals: SponsorSignal[] = [
      {
        companyDomain: "nvidia.com",
        kind: "hiring_page",
        title: "Internships and new college grads",
        evidence: "NVIDIA lists internships, new college graduate roles, CUDA, AI, and developer platform work.",
        source: "careers",
        url: "https://www.nvidia.com/en-us/about-nvidia/careers/",
        capturedAt: "2026-06-21T00:00:00.000Z",
        confidence: 0.94
      }
    ];

    const note = buildOutreachNote(company, scoreSponsorFit(company, signals), signals);

    expect(note).toContain("Why NVIDIA");
    expect(note).toContain("https://www.nvidia.com/en-us/about-nvidia/careers/");
    expect(note).toContain("student tech partnership");
    expect(note).not.toContain("##");
    expect(note).not.toContain("**");
    expect(note).not.toContain("\u2014");
  });
});
