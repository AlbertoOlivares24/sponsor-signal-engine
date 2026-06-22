import { readFile } from "node:fs/promises";
import type { Pool } from "pg";
import { buildOutreachNote } from "../domain/outreachNote.js";
import { scoreSponsorFit } from "../domain/scoring.js";
import { signalFingerprint } from "../domain/signalFingerprint.js";
import type {
  CompanyInput,
  EnrichmentRunInput,
  EnrichmentTarget,
  FitAssessment,
  FitScoreBreakdown,
  ImpactMetrics,
  RankedCompany,
  ReviewNote,
  ReviewNoteStatus,
  SignalInsertResult,
  SponsorSignal
} from "../domain/types.js";

type CompanyRow = {
  id: string;
  name: string;
  domain: string;
  industry: string | null;
  size: string | null;
  region: string | null;
  tags: string[] | null;
};

type SignalRow = {
  company_domain: string;
  kind: SponsorSignal["kind"];
  title: string;
  evidence: string;
  source: string;
  url: string | null;
  fingerprint: string | null;
  captured_at: Date;
  confidence: string | number;
};

type ScoreRow = CompanyRow & {
  score: number | null;
  tier: FitAssessment["tier"] | null;
  breakdown: FitScoreBreakdown | null;
  reasons: string[] | null;
  recommended_angle: string | null;
  score_updated_at: Date | null;
  signal_count: string | number | null;
  last_enriched_at: Date | null;
  review_body: string | null;
  review_status: ReviewNoteStatus | null;
  review_sponsor_fit_score: number | null;
  review_sponsor_fit_tier: FitAssessment["tier"] | null;
  review_sponsor_fit_reasons: string[] | null;
  review_generated_at: Date | null;
  review_reviewed_at: Date | null;
};

type EnrichmentTargetRow = CompanyRow & {
  last_completed_at: Date | null;
};

type MetricsRow = {
  companies_tracked: number;
  companies_researched: number;
  signals_captured: number;
  duplicate_signals_skipped: number;
  approved_notes: number;
  exported_notes: number;
  estimated_research_minutes_saved: number;
};

export class SponsorRepository {
  constructor(private readonly pool: Pool) {}

  async close(): Promise<void> {
    await this.pool.end();
  }

  async runSqlFile(path: string): Promise<void> {
    const sql = await readFile(path, "utf8");
    await this.pool.query(sql);
  }

  async upsertCompanies(companies: CompanyInput[]): Promise<number> {
    for (const company of companies) {
      await this.pool.query(
        `
          insert into companies (name, domain, industry, size, region, tags)
          values ($1, $2, $3, $4, $5, $6)
          on conflict (domain) do update set
            name = excluded.name,
            industry = excluded.industry,
            size = excluded.size,
            region = excluded.region,
            tags = excluded.tags,
            updated_at = now()
        `,
        [
          company.name,
          company.domain,
          company.industry ?? null,
          company.size ?? null,
          company.region ?? null,
          company.tags ?? []
        ]
      );
    }

    return companies.length;
  }

  async insertSignals(signals: SponsorSignal[]): Promise<SignalInsertResult> {
    let inserted = 0;
    let duplicates = 0;

    for (const signal of signals) {
      const fingerprint = signal.fingerprint ?? signalFingerprint(signal);
      const result = await this.pool.query(
        `
          insert into sponsor_signals (
            company_id,
            kind,
            title,
            evidence,
            source,
            url,
            fingerprint,
            captured_at,
            confidence
          )
          select id, $2, $3, $4, $5, $6, $7, $8, $9
          from companies
          where domain = $1
          on conflict (company_id, fingerprint) do nothing
        `,
        [
          signal.companyDomain,
          signal.kind,
          signal.title,
          signal.evidence,
          signal.source,
          signal.url ?? null,
          fingerprint,
          signal.capturedAt,
          signal.confidence
        ]
      );
      const rowCount = result.rowCount ?? 0;
      inserted += rowCount;
      if (rowCount === 0) {
        duplicates += 1;
      }
    }

    return { inserted, duplicates };
  }

  async listCompanies(): Promise<CompanyInput[]> {
    const result = await this.pool.query<CompanyRow>(
      "select id, name, domain, industry, size, region, tags from companies order by name asc"
    );
    return result.rows.map(companyFromRow);
  }

  async listSignals(): Promise<SponsorSignal[]> {
    const result = await this.pool.query<SignalRow>(
      `
        select
          c.domain as company_domain,
          s.kind,
          s.title,
          s.evidence,
          s.source,
          s.url,
          s.fingerprint,
          s.captured_at,
          s.confidence
        from sponsor_signals s
        join companies c on c.id = s.company_id
        order by s.captured_at desc
      `
    );
    return result.rows.map(signalFromRow);
  }

  async listCompanyBundles(): Promise<Array<{ company: CompanyInput; signals: SponsorSignal[] }>> {
    const companies = await this.listCompanies();
    const signals = await this.listSignals();
    const byDomain = new Map<string, SponsorSignal[]>();

    for (const signal of signals) {
      const list = byDomain.get(signal.companyDomain) ?? [];
      list.push(signal);
      byDomain.set(signal.companyDomain, list);
    }

    return companies.map((company) => ({
      company,
      signals: byDomain.get(company.domain) ?? []
    }));
  }

  async upsertFitScore(domain: string, assessment: FitAssessment): Promise<void> {
    await this.pool.query(
      `
        insert into fit_scores (
          company_id,
          score,
          tier,
          breakdown,
          reasons,
          recommended_angle,
          updated_at
        )
        select id, $2, $3, $4, $5, $6, $7
        from companies
        where domain = $1
        on conflict (company_id) do update set
          score = excluded.score,
          tier = excluded.tier,
          breakdown = excluded.breakdown,
          reasons = excluded.reasons,
          recommended_angle = excluded.recommended_angle,
          updated_at = excluded.updated_at
      `,
      [
        domain,
        assessment.score,
        assessment.tier,
        assessment.breakdown,
        assessment.reasons,
        assessment.recommendedAngle,
        assessment.updatedAt
      ]
    );
  }

  async listEnrichmentTargets(limit = 50, source = "public-web"): Promise<EnrichmentTarget[]> {
    const result = await this.pool.query<EnrichmentTargetRow>(
      `
        select
          c.id,
          c.name,
          c.domain,
          c.industry,
          c.size,
          c.region,
          c.tags,
          max(er.finished_at) filter (where er.status = 'completed') as last_completed_at
        from companies c
        left join enrichment_runs er on er.company_id = c.id and er.source = $1
        group by c.id
        order by last_completed_at asc nulls first, c.name asc
        limit $2
      `,
      [source, limit]
    );

    return result.rows.map((row) => ({
      company: companyFromRow(row),
      lastCompletedAt: row.last_completed_at?.toISOString()
    }));
  }

  async recordEnrichmentRun(run: EnrichmentRunInput): Promise<void> {
    await this.pool.query(
      `
        insert into enrichment_runs (
          company_id,
          source,
          status,
          started_at,
          finished_at,
          signals_found,
          signals_inserted,
          duplicate_signals,
          skipped_reason,
          error_message,
          duration_ms
        )
        select id, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
        from companies
        where domain = $1
      `,
      [
        run.companyDomain,
        run.source,
        run.status,
        run.startedAt,
        run.finishedAt,
        run.signalsFound,
        run.signalsInserted,
        run.duplicateSignals,
        run.skippedReason ?? null,
        run.errorMessage ?? null,
        run.durationMs
      ]
    );
  }

  async upsertReviewDrafts(companies: RankedCompany[]): Promise<number> {
    let updated = 0;
    for (const ranked of companies) {
      const body = buildOutreachNote(ranked.company, ranked.score, ranked.topSignals);
      const result = await this.pool.query(
        `
          insert into review_notes (
            company_id,
            body,
            status,
            sponsor_fit_score,
            sponsor_fit_tier,
            sponsor_fit_reasons,
            generated_at
          )
          select id, $2, 'draft', $3, $4, $5, now()
          from companies
          where domain = $1
          on conflict (company_id) do update set
            body = excluded.body,
            sponsor_fit_score = excluded.sponsor_fit_score,
            sponsor_fit_tier = excluded.sponsor_fit_tier,
            sponsor_fit_reasons = excluded.sponsor_fit_reasons,
            generated_at = now()
          where review_notes.status = 'draft'
        `,
        [ranked.company.domain, body, ranked.score.score, ranked.score.tier, ranked.score.reasons]
      );
      updated += result.rowCount ?? 0;
    }
    return updated;
  }

  async setReviewNoteStatus(domain: string, status: ReviewNoteStatus): Promise<boolean> {
    const result = await this.pool.query(
      `
        update review_notes rn
        set status = $2,
            reviewed_at = now()
        from companies c
        where rn.company_id = c.id
          and c.domain = $1
      `,
      [domain, status]
    );
    return (result.rowCount ?? 0) > 0;
  }

  async getImpactMetrics(): Promise<ImpactMetrics> {
    const result = await this.pool.query<MetricsRow>("select * from workflow_metrics");
    const row = result.rows[0];
    return {
      companiesTracked: row?.companies_tracked ?? 0,
      companiesResearched: row?.companies_researched ?? 0,
      signalsCaptured: row?.signals_captured ?? 0,
      duplicateSignalsSkipped: row?.duplicate_signals_skipped ?? 0,
      approvedNotes: row?.approved_notes ?? 0,
      exportedNotes: row?.exported_notes ?? 0,
      estimatedResearchMinutesSaved: row?.estimated_research_minutes_saved ?? 0
    };
  }

  async listRankedCompanies(query = "", limit = 50): Promise<RankedCompany[]> {
    const search = `%${query.trim()}%`;
    const result = await this.pool.query<ScoreRow>(
      `
        select
          c.id,
          c.name,
          c.domain,
          c.industry,
          c.size,
          c.region,
          c.tags,
          fs.score,
          fs.tier,
          fs.breakdown,
          fs.reasons,
          fs.recommended_angle,
          fs.updated_at as score_updated_at,
          count(distinct s.id) as signal_count,
          max(er.finished_at) filter (where er.status = 'completed') as last_enriched_at,
          rn.body as review_body,
          rn.status as review_status,
          rn.sponsor_fit_score as review_sponsor_fit_score,
          rn.sponsor_fit_tier as review_sponsor_fit_tier,
          rn.sponsor_fit_reasons as review_sponsor_fit_reasons,
          rn.generated_at as review_generated_at,
          rn.reviewed_at as review_reviewed_at
        from companies c
        left join fit_scores fs on fs.company_id = c.id
        left join sponsor_signals s on s.company_id = c.id
        left join enrichment_runs er on er.company_id = c.id
        left join review_notes rn on rn.company_id = c.id
        where $1 = '%%'
          or c.name ilike $1
          or c.domain ilike $1
          or coalesce(c.industry, '') ilike $1
          or coalesce(c.region, '') ilike $1
        group by c.id, fs.company_id, fs.score, fs.tier, fs.breakdown, fs.reasons, fs.recommended_angle, fs.updated_at, rn.company_id
        order by fs.score desc nulls last, c.name asc
        limit $2
      `,
      [search, limit]
    );

    const signals = await this.listSignals();
    const byDomain = new Map<string, SponsorSignal[]>();
    for (const signal of signals) {
      const list = byDomain.get(signal.companyDomain) ?? [];
      list.push(signal);
      byDomain.set(signal.companyDomain, list);
    }

    return result.rows.map((row) => {
      const company = companyFromRow(row);
      const topSignals = (byDomain.get(company.domain) ?? []).slice(0, 5);
      const score = scoreFromRow(row) ?? scoreSponsorFit(company, topSignals);
      return {
        company,
        score,
        note: row.review_body ?? buildOutreachNote(company, score, topSignals),
        topSignals,
        reviewNote: reviewNoteFromRow(company.domain, row),
        signalCount: Number(row.signal_count ?? topSignals.length),
        lastEnrichedAt: row.last_enriched_at?.toISOString()
      };
    });
  }
}

function companyFromRow(row: CompanyRow): CompanyInput {
  return {
    name: row.name,
    domain: row.domain,
    industry: row.industry ?? undefined,
    size: row.size ?? undefined,
    region: row.region ?? undefined,
    tags: row.tags ?? []
  };
}

function signalFromRow(row: SignalRow): SponsorSignal {
  return {
    companyDomain: row.company_domain,
    kind: row.kind,
    title: row.title,
    evidence: row.evidence,
    source: row.source,
    url: row.url ?? undefined,
    capturedAt: row.captured_at.toISOString(),
    confidence: Number(row.confidence),
    fingerprint: row.fingerprint ?? undefined
  };
}

function reviewNoteFromRow(domain: string, row: ScoreRow): ReviewNote | undefined {
  if (!row.review_body || !row.review_status || !row.review_generated_at) {
    return undefined;
  }

  return {
    companyDomain: domain,
    body: row.review_body,
    status: row.review_status,
    generatedAt: row.review_generated_at.toISOString(),
    reviewedAt: row.review_reviewed_at?.toISOString(),
    sponsorFitScore: row.review_sponsor_fit_score ?? 0,
    sponsorFitTier: row.review_sponsor_fit_tier ?? "D",
    sponsorFitReasons: row.review_sponsor_fit_reasons ?? []
  };
}

function scoreFromRow(row: ScoreRow): FitAssessment | null {
  if (row.score === null || row.tier === null || row.breakdown === null || row.recommended_angle === null) {
    return null;
  }

  return {
    score: row.score,
    tier: row.tier,
    breakdown: row.breakdown,
    reasons: row.reasons ?? [],
    recommendedAngle: row.recommended_angle,
    updatedAt: row.score_updated_at?.toISOString() ?? new Date().toISOString()
  };
}
