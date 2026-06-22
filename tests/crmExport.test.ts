import { describe, expect, it } from "vitest";
import { buildCrmCompanyExport } from "../src/integrations/crmExport.js";

describe("CRM export mapping", () => {
  it("maps ranked companies into CRM-friendly company records", () => {
    const records = buildCrmCompanyExport([
      {
        company: {
          name: "NVIDIA",
          domain: "nvidia.com",
          industry: "AI Infrastructure",
          size: "enterprise",
          region: "US",
          tags: ["gpu"]
        },
        score: {
          score: 91,
          tier: "A",
          breakdown: {
            talentNeed: 25,
            studentRelevance: 20,
            communityFit: 15,
            technicalFit: 15,
            localFit: 0,
            evidenceQuality: 10,
            riskPenalty: 0
          },
          reasons: ["Active early-career or university hiring signal"],
          recommendedAngle: "Lead with technical talent pipeline",
          updatedAt: "2026-06-21T00:00:00.000Z"
        },
        note: "## Why NVIDIA\nConcrete note.",
        topSignals: [
          {
            companyDomain: "nvidia.com",
            kind: "hiring_page",
            title: "Careers",
            evidence: "Internships and new grad roles.",
            source: "careers",
            url: "https://nvidia.com/careers",
            capturedAt: "2026-06-21T00:00:00.000Z",
            confidence: 0.9
          }
        ]
      }
    ]);

    expect(records).toEqual([
      {
        name: "NVIDIA",
        website: "https://nvidia.com",
        websiteDomain: "nvidia.com",
        industry: "AI Infrastructure",
        notes: "## Why NVIDIA\nConcrete note.\n\nSource signals:\n- Careers: https://nvidia.com/careers",
        sponsorFitScore: 91,
        sponsorFitTier: "A",
        sponsorFitReasons: "Active early-career or university hiring signal"
      }
    ]);
  });

  it("uses the human-reviewed score snapshot when exporting an approved note", () => {
    const records = buildCrmCompanyExport([
      {
        company: {
          name: "Waymo",
          domain: "waymo.com",
          industry: "Autonomous Vehicles"
        },
        score: {
          score: 100,
          tier: "A",
          breakdown: {
            talentNeed: 25,
            studentRelevance: 20,
            communityFit: 20,
            technicalFit: 20,
            localFit: 10,
            evidenceQuality: 10,
            riskPenalty: 0
          },
          reasons: ["Current score changed after review"],
          recommendedAngle: "Lead with technical talent pipeline",
          updatedAt: "2026-06-22T00:00:00.000Z"
        },
        note: "Why Waymo\n\nSponsor fit: A (82/100)",
        topSignals: [],
        reviewNote: {
          companyDomain: "waymo.com",
          body: "Why Waymo\n\nSponsor fit: A (82/100)",
          status: "approved",
          generatedAt: "2026-06-22T00:00:00.000Z",
          sponsorFitScore: 82,
          sponsorFitTier: "A",
          sponsorFitReasons: ["Reviewed score snapshot"]
        }
      }
    ]);

    expect(records[0]).toMatchObject({
      sponsorFitScore: 82,
      sponsorFitTier: "A",
      sponsorFitReasons: "Reviewed score snapshot"
    });
  });
});
