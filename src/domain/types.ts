export type CompanySize = "startup" | "small" | "mid" | "enterprise" | "";

export type CompanyInput = {
  name: string;
  domain: string;
  industry?: string;
  size?: CompanySize | string;
  region?: string;
  tags?: string[];
};

export type SignalKind =
  | "hiring_page"
  | "job_posting"
  | "news"
  | "manual_note"
  | "career_program"
  | "community_program"
  | "technical_platform"
  | "sponsor_history"
  | "negative";

export type SponsorSignal = {
  companyDomain: string;
  kind: SignalKind;
  title: string;
  evidence: string;
  source: string;
  url?: string;
  capturedAt: string;
  confidence: number;
  fingerprint?: string;
};

export type SignalInsertResult = {
  inserted: number;
  duplicates: number;
};

export type EnrichmentStatus = "completed" | "skipped" | "failed";

export type EnrichmentTarget = {
  company: CompanyInput;
  lastCompletedAt?: string;
};

export type EnrichmentRunInput = {
  companyDomain: string;
  source: string;
  status: EnrichmentStatus;
  startedAt: string;
  finishedAt: string;
  signalsFound: number;
  signalsInserted: number;
  duplicateSignals: number;
  skippedReason?: string;
  errorMessage?: string;
  durationMs: number;
};

export type ReviewNoteStatus = "draft" | "approved" | "rejected" | "exported";

export type ReviewNote = {
  companyDomain: string;
  body: string;
  status: ReviewNoteStatus;
  generatedAt: string;
  reviewedAt?: string;
  sponsorFitScore: number;
  sponsorFitTier: FitScoreTier;
  sponsorFitReasons: string[];
};

export type ImpactMetrics = {
  companiesTracked: number;
  companiesResearched: number;
  signalsCaptured: number;
  duplicateSignalsSkipped: number;
  approvedNotes: number;
  exportedNotes: number;
  estimatedResearchMinutesSaved: number;
};

export type FitScoreTier = "A" | "B" | "C" | "D";

export type FitScoreBreakdown = {
  talentNeed: number;
  studentRelevance: number;
  communityFit: number;
  technicalFit: number;
  localFit: number;
  evidenceQuality: number;
  riskPenalty: number;
};

export type FitAssessment = {
  score: number;
  tier: FitScoreTier;
  breakdown: FitScoreBreakdown;
  reasons: string[];
  recommendedAngle: string;
  updatedAt: string;
};

export type RankedCompany = {
  company: CompanyInput;
  score: FitAssessment;
  note: string;
  topSignals: SponsorSignal[];
  reviewNote?: ReviewNote;
  signalCount?: number;
  lastEnrichedAt?: string;
};
