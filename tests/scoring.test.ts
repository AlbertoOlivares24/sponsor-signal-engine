import { describe, expect, it } from "vitest";
import { scoreSponsorFit } from "../src/domain/scoring.js";
import type { CompanyInput, SponsorSignal } from "../src/domain/types.js";

describe("sponsor fit scoring", () => {
  const company: CompanyInput = {
    name: "Waymo",
    domain: "waymo.com",
    industry: "Autonomous Vehicles",
    size: "enterprise",
    region: "Miami"
  };

  it("ranks companies highly when hiring, student, technical, and community evidence align", () => {
    const signals: SponsorSignal[] = [
      {
        companyDomain: "waymo.com",
        kind: "hiring_page",
        title: "University programs and internships",
        evidence: "Waymo is hiring interns, new grads, software engineers, robotics engineers, and AI engineers.",
        source: "careers",
        url: "https://waymo.com/careers",
        capturedAt: "2026-06-21T00:00:00.000Z",
        confidence: 0.9
      },
      {
        companyDomain: "waymo.com",
        kind: "manual_note",
        title: "Student robotics workshop angle",
        evidence: "Waymo could support student builders through a technical mobility workshop.",
        source: "manual",
        capturedAt: "2026-06-21T00:00:00.000Z",
        confidence: 1
      }
    ];

    const score = scoreSponsorFit(company, signals);

    expect(score.score).toBeGreaterThanOrEqual(80);
    expect(score.tier).toBe("A");
    expect(score.recommendedAngle).toContain("technical talent");
    expect(score.reasons).toContain("Active early-career or university hiring signal");
  });

  it("penalizes companies that look like staffing vendors instead of sponsors", () => {
    const score = scoreSponsorFit(
      { name: "Generic Staffing LLC", domain: "genericstaffing.example", industry: "Staffing", size: "small" },
      [
        {
          companyDomain: "genericstaffing.example",
          kind: "news",
          title: "Recruiting service launch",
          evidence: "The company is a staffing agency for temporary contract recruiting services.",
          source: "manual",
          capturedAt: "2026-06-21T00:00:00.000Z",
          confidence: 0.8
        }
      ]
    );

    expect(score.score).toBeLessThan(45);
    expect(score.tier).toBe("D");
    expect(score.reasons).toContain("Penalty: staffing or vendor-like signal");
  });
});
