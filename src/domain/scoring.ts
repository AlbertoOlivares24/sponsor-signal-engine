import type { CompanyInput, FitAssessment, FitScoreBreakdown, FitScoreTier, SponsorSignal } from "./types.js";

const EARLY_CAREER = [
  "intern",
  "internship",
  "new grad",
  "new college",
  "early career",
  "campus",
  "university recruiting",
  "student"
];

const TECHNICAL = [
  "software",
  "engineer",
  "developer",
  "api",
  "cloud",
  "ai",
  "machine learning",
  "data",
  "cyber",
  "robotics",
  "hardware",
  "autonomous",
  "platform"
];

const COMMUNITY = [
  "community",
  "social impact",
  "csr",
  "corporate social responsibility",
  "latino",
  "hispanic",
  "stem",
  "education",
  "philanthropy",
  "partnership"
];

const LOCAL = ["miami", "florida", "south florida", "boca", "fort lauderdale"];
const NEGATIVE = ["staffing", "recruiting agency", "temp agency", "outsourcing", "vendor", "lead generation"];

export function scoreSponsorFit(company: CompanyInput, signals: SponsorSignal[]): FitAssessment {
  const haystack = buildHaystack(company, signals);
  const reasons: string[] = [];

  const hasHiringPage = signals.some((signal) => signal.kind === "hiring_page" || signal.kind === "job_posting");
  const earlyCareerHits = countHits(haystack, EARLY_CAREER);
  const technicalHits = countHits(haystack, TECHNICAL);
  const communityHits = countHits(haystack, COMMUNITY);
  const localHits = countHits(haystack, LOCAL);
  const negativeHits = countHits(haystack, NEGATIVE);

  const talentNeed = clamp((isLargeCompany(company) ? 6 : 0) + (hasHiringPage ? 8 : 0) + earlyCareerHits * 7, 0, 25);
  const studentRelevance = clamp(earlyCareerHits * 6 + (haystack.includes("hackathon") ? 8 : 0), 0, 20);
  const communityFit = clamp(communityHits * 5, 0, 20);
  const technicalFit = clamp(technicalHits * 4 + technicalTagBoost(company), 0, 20);
  const localFit = clamp(localHits * 5 + localRegionBoost(company), 0, 10);
  const evidenceQuality = clamp(Math.round(signals.reduce((sum, signal) => sum + signal.confidence, 0) * 5), 0, 10);
  const riskPenalty = clamp(negativeHits * 18 + negativeIndustryPenalty(company), 0, 45);

  if (hasHiringPage && earlyCareerHits > 0) {
    reasons.push("Active early-career or university hiring signal");
  }
  if (technicalFit >= 12) {
    reasons.push("Technical audience aligns with student builders");
  }
  if (communityFit >= 10) {
    reasons.push("Community, CSR, or student-impact angle is visible");
  }
  if (localFit >= 5) {
    reasons.push("Local or regional relevance");
  }
  if (riskPenalty > 0) {
    reasons.push("Penalty: staffing or vendor-like signal");
  }
  if (signals.length === 0) {
    reasons.push("Needs more evidence before outreach");
  }

  const breakdown: FitScoreBreakdown = {
    talentNeed,
    studentRelevance,
    communityFit,
    technicalFit,
    localFit,
    evidenceQuality,
    riskPenalty
  };

  const rawScore =
    15 + talentNeed + studentRelevance + communityFit + technicalFit + localFit + evidenceQuality - riskPenalty;
  const score = clamp(Math.round(rawScore), 0, 100);

  return {
    score,
    tier: tierForScore(score),
    breakdown,
    reasons,
    recommendedAngle: chooseAngle(breakdown),
    updatedAt: new Date().toISOString()
  };
}

function buildHaystack(company: CompanyInput, signals: SponsorSignal[]): string {
  return [
    company.name,
    company.domain,
    company.industry,
    company.size,
    company.region,
    ...(company.tags || []),
    ...signals.flatMap((signal) => [signal.kind, signal.title, signal.evidence, signal.source, signal.url])
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function countHits(text: string, keywords: string[]): number {
  return keywords.reduce((count, keyword) => count + (text.includes(keyword) ? 1 : 0), 0);
}

function isLargeCompany(company: CompanyInput): boolean {
  return ["mid", "enterprise"].includes((company.size || "").toLowerCase());
}

function technicalTagBoost(company: CompanyInput): number {
  const tags = (company.tags || []).join(" ").toLowerCase();
  return countHits(`${company.industry || ""} ${tags}`.toLowerCase(), TECHNICAL) * 2;
}

function localRegionBoost(company: CompanyInput): number {
  const region = (company.region || "").toLowerCase();
  return LOCAL.some((keyword) => region.includes(keyword)) ? 5 : 0;
}

function negativeIndustryPenalty(company: CompanyInput): number {
  const industry = (company.industry || "").toLowerCase();
  return NEGATIVE.some((keyword) => industry.includes(keyword)) ? 18 : 0;
}

function chooseAngle(breakdown: FitScoreBreakdown): string {
  if (breakdown.technicalFit >= 12 && breakdown.talentNeed >= 15) {
    return "Lead with technical talent: the company can reach builders who match its hiring needs.";
  }
  if (breakdown.communityFit >= 12) {
    return "Lead with community impact: the company has a clear student support angle.";
  }
  if (breakdown.localFit >= 7) {
    return "Lead with local access: the company has a clear connection to South Florida technical talent.";
  }
  return "Lead with student reach: a practical first step is sponsoring or speaking to a technical student audience.";
}

function tierForScore(score: number): FitScoreTier {
  if (score >= 80) {
    return "A";
  }
  if (score >= 65) {
    return "B";
  }
  if (score >= 50) {
    return "C";
  }
  return "D";
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}
