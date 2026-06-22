import type {
  EnrichmentRunInput,
  EnrichmentTarget,
  SignalInsertResult,
  SponsorSignal
} from "../domain/types.js";
import { shouldEnrichCompany } from "../enrichment/enrichmentPolicy.js";
import { fetchPublicWebSignals, type FetchLike } from "../enrichment/publicWeb.js";

export type EnrichmentRepository = {
  listEnrichmentTargets(limit: number, source: string): Promise<EnrichmentTarget[]>;
  insertSignals(signals: SponsorSignal[]): Promise<SignalInsertResult>;
  recordEnrichmentRun(run: EnrichmentRunInput): Promise<void>;
};

export type EnrichmentOptions = {
  limit: number;
  refreshDays: number;
  force: boolean;
  source?: string;
  now?: Date;
  fetcher?: FetchLike;
};

export type EnrichmentSummary = {
  checked: number;
  researched: number;
  skipped: number;
  failed: number;
  signalsFound: number;
  signalsInserted: number;
  duplicateSignals: number;
};

export async function runPublicWebEnrichment(
  repository: EnrichmentRepository,
  options: EnrichmentOptions
): Promise<EnrichmentSummary> {
  const source = options.source ?? "public-web";
  const targets = await repository.listEnrichmentTargets(options.limit, source);
  const summary: EnrichmentSummary = {
    checked: targets.length,
    researched: 0,
    skipped: 0,
    failed: 0,
    signalsFound: 0,
    signalsInserted: 0,
    duplicateSignals: 0
  };

  for (const target of targets) {
    const policy = shouldEnrichCompany({
      lastCompletedAt: target.lastCompletedAt,
      refreshDays: options.refreshDays,
      force: options.force,
      now: options.now
    });

    if (!policy.shouldEnrich) {
      await repository.recordEnrichmentRun(
        runRecord({
          target,
          source,
          status: "skipped",
          startedAt: options.now ?? new Date(),
          signalsFound: 0,
          insertResult: { inserted: 0, duplicates: 0 },
          skippedReason: policy.skippedReason
        })
      );
      summary.skipped += 1;
      continue;
    }

    const startedAt = new Date();
    try {
      const signals = await fetchPublicWebSignals(target.company, options.fetcher);
      const insertResult = await repository.insertSignals(signals);
      await repository.recordEnrichmentRun(
        runRecord({
          target,
          source,
          status: "completed",
          startedAt,
          signalsFound: signals.length,
          insertResult
        })
      );
      summary.researched += 1;
      summary.signalsFound += signals.length;
      summary.signalsInserted += insertResult.inserted;
      summary.duplicateSignals += insertResult.duplicates;
    } catch (error) {
      await repository.recordEnrichmentRun(
        runRecord({
          target,
          source,
          status: "failed",
          startedAt,
          signalsFound: 0,
          insertResult: { inserted: 0, duplicates: 0 },
          errorMessage: error instanceof Error ? error.message : String(error)
        })
      );
      summary.failed += 1;
    }
  }

  return summary;
}

function runRecord(input: {
  target: EnrichmentTarget;
  source: string;
  status: EnrichmentRunInput["status"];
  startedAt: Date;
  signalsFound: number;
  insertResult: SignalInsertResult;
  skippedReason?: string;
  errorMessage?: string;
}): EnrichmentRunInput {
  const finishedAt = new Date();
  return {
    companyDomain: input.target.company.domain,
    source: input.source,
    status: input.status,
    startedAt: input.startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    signalsFound: input.signalsFound,
    signalsInserted: input.insertResult.inserted,
    duplicateSignals: input.insertResult.duplicates,
    skippedReason: input.skippedReason,
    errorMessage: input.errorMessage,
    durationMs: Math.max(0, finishedAt.getTime() - input.startedAt.getTime())
  };
}
