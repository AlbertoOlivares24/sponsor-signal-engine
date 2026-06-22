import type { RankedCompany } from "../domain/types.js";

export type CrmCompanyExport = {
  name: string;
  website: string;
  websiteDomain: string;
  industry?: string;
  notes: string;
  sponsorFitScore: number;
  sponsorFitTier: string;
  sponsorFitReasons: string;
};

export function buildCrmCompanyExport(companies: RankedCompany[]): CrmCompanyExport[] {
  return companies.map((ranked) => {
    const sourceSignals = ranked.topSignals
      .filter((signal) => signal.url)
      .map((signal) => `- ${signal.title}: ${signal.url}`)
      .join("\n");
    const sponsorFitScore = ranked.reviewNote?.sponsorFitScore ?? ranked.score.score;
    const sponsorFitTier = ranked.reviewNote?.sponsorFitTier ?? ranked.score.tier;
    const sponsorFitReasons = ranked.reviewNote?.sponsorFitReasons ?? ranked.score.reasons;

    return {
      name: ranked.company.name,
      website: `https://${ranked.company.domain}`,
      websiteDomain: ranked.company.domain,
      industry: ranked.company.industry,
      notes: sourceSignals ? `${ranked.note}\n\nSource signals:\n${sourceSignals}` : ranked.note,
      sponsorFitScore,
      sponsorFitTier,
      sponsorFitReasons: sponsorFitReasons.join("; ")
    };
  });
}
