import type { CompanyInput, FitAssessment, SponsorSignal } from "./types.js";

export function buildOutreachNote(
  company: CompanyInput,
  assessment: FitAssessment,
  signals: SponsorSignal[]
): string {
  const topSignals = [...signals]
    .sort((left, right) => right.confidence - left.confidence)
    .slice(0, 4);

  const evidenceLines = topSignals.length
    ? topSignals.map((signal) => `${signal.title}: ${signal.evidence}${signal.url ? ` (${signal.url})` : ""}`)
    : ["No strong external signal captured yet. Add manual notes or run live enrichment before outreach."];

  const reasons = assessment.reasons.length
    ? assessment.reasons
    : ["Needs more evidence before outreach."];

  return [
    `Why ${company.name}`,
    "",
    `Sponsor fit: ${assessment.tier} (${assessment.score}/100)`,
    "",
    "Best angle",
    assessment.recommendedAngle,
    "",
    "Why it connects",
    ...reasons,
    "",
    "Evidence",
    ...evidenceLines,
    "",
    "Outreach hook",
    `${company.name} has a visible reason to care about student technical talent. Tie the message to the audience, the event, and one concrete company signal above.`,
    "",
    "CTA",
    "Would you have 20 minutes this week to talk about a student tech partnership?"
  ].join("\n");
}
