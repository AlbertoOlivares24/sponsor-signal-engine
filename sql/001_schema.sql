create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

do $$
begin
  create type sponsor_signal_kind as enum (
    'hiring_page',
    'job_posting',
    'news',
    'manual_note',
    'career_program',
    'community_program',
    'technical_platform',
    'sponsor_history',
    'negative'
  );
exception
  when duplicate_object then null;
end $$;

alter type sponsor_signal_kind add value if not exists 'community_program';
alter type sponsor_signal_kind add value if not exists 'technical_platform';

create table if not exists companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  domain text not null unique,
  industry text,
  size text,
  region text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists sponsor_signals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  kind sponsor_signal_kind not null,
  title text not null,
  evidence text not null,
  source text not null,
  url text,
  fingerprint text not null,
  captured_at timestamptz not null default now(),
  confidence numeric(4, 3) not null check (confidence >= 0 and confidence <= 1),
  created_at timestamptz not null default now()
);

alter table sponsor_signals add column if not exists fingerprint text;

drop index if exists sponsor_signals_company_fingerprint_idx;

update sponsor_signals s
set fingerprint = encode(
  digest(
    concat_ws(
      '|',
      regexp_replace(trim(lower(c.domain)), '\s+', ' ', 'g'),
      s.kind::text,
      regexp_replace(
        regexp_replace(
          regexp_replace(trim(lower(coalesce(s.url, ''))), '^https?://(www\.)?', 'https://'),
          '[?#].*$',
          ''
        ),
        '/+$',
        ''
      ),
      regexp_replace(trim(lower(s.title)), '\s+', ' ', 'g'),
      regexp_replace(trim(lower(s.evidence)), '\s+', ' ', 'g')
    ),
    'sha256'
  ),
  'hex'
)
from companies c
where s.company_id = c.id;

with ranked_signals as (
  select
    id,
    row_number() over (
      partition by company_id, fingerprint
      order by created_at asc, id asc
    ) as duplicate_rank
  from sponsor_signals
)
delete from sponsor_signals
using ranked_signals
where sponsor_signals.id = ranked_signals.id
  and ranked_signals.duplicate_rank > 1;

alter table sponsor_signals alter column fingerprint set not null;

create table if not exists fit_scores (
  company_id uuid primary key references companies(id) on delete cascade,
  score integer not null check (score >= 0 and score <= 100),
  tier text not null check (tier in ('A', 'B', 'C', 'D')),
  breakdown jsonb not null,
  reasons text[] not null default '{}',
  recommended_angle text not null,
  updated_at timestamptz not null default now()
);

create table if not exists enrichment_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  source text not null,
  status text not null check (status in ('completed', 'skipped', 'failed')),
  started_at timestamptz not null,
  finished_at timestamptz not null,
  signals_found integer not null default 0,
  signals_inserted integer not null default 0,
  duplicate_signals integer not null default 0,
  skipped_reason text,
  error_message text,
  duration_ms integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists review_notes (
  company_id uuid primary key references companies(id) on delete cascade,
  body text not null,
  status text not null check (status in ('draft', 'approved', 'rejected', 'exported')),
  sponsor_fit_score integer not null default 0,
  sponsor_fit_tier text not null default 'D' check (sponsor_fit_tier in ('A', 'B', 'C', 'D')),
  sponsor_fit_reasons text[] not null default '{}',
  generated_at timestamptz not null default now(),
  reviewed_at timestamptz
);

alter table review_notes add column if not exists sponsor_fit_score integer not null default 0;
alter table review_notes add column if not exists sponsor_fit_tier text not null default 'D';
alter table review_notes add column if not exists sponsor_fit_reasons text[] not null default '{}';

update review_notes rn
set
  sponsor_fit_score = fs.score,
  sponsor_fit_tier = fs.tier,
  sponsor_fit_reasons = fs.reasons
from fit_scores fs
where rn.company_id = fs.company_id
  and rn.sponsor_fit_score = 0;

create index if not exists companies_name_trgm_idx on companies using gin (name gin_trgm_ops);
create index if not exists companies_domain_trgm_idx on companies using gin (domain gin_trgm_ops);
create index if not exists companies_industry_idx on companies (industry);
create index if not exists sponsor_signals_company_kind_idx on sponsor_signals (company_id, kind);
create index if not exists sponsor_signals_captured_idx on sponsor_signals (captured_at desc);
create unique index if not exists sponsor_signals_company_fingerprint_idx on sponsor_signals (company_id, fingerprint);
create index if not exists fit_scores_score_idx on fit_scores (score desc);
create index if not exists enrichment_runs_company_source_idx on enrichment_runs (company_id, source, finished_at desc);
create index if not exists review_notes_status_idx on review_notes (status);

drop view if exists sponsor_rankings;

create view sponsor_rankings as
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
  fs.reasons,
  fs.recommended_angle,
  fs.updated_at as scored_at,
  max(er.finished_at) filter (where er.status = 'completed') as last_enriched_at,
  count(distinct s.id) as signal_count
from companies c
left join fit_scores fs on fs.company_id = c.id
left join sponsor_signals s on s.company_id = c.id
left join enrichment_runs er on er.company_id = c.id
group by c.id, fs.company_id, fs.score, fs.tier, fs.reasons, fs.recommended_angle, fs.updated_at;

create or replace view workflow_metrics as
select
  (select count(*)::integer from companies) as companies_tracked,
  (
    select count(distinct company_id)::integer
    from enrichment_runs
    where status = 'completed'
  ) as companies_researched,
  (select count(*)::integer from sponsor_signals) as signals_captured,
  (select coalesce(sum(duplicate_signals), 0)::integer from enrichment_runs) as duplicate_signals_skipped,
  (select count(*)::integer from review_notes where status = 'approved') as approved_notes,
  (select count(*)::integer from review_notes where status = 'exported') as exported_notes,
  (
    select (count(distinct company_id) * 12)::integer
    from enrichment_runs
    where status = 'completed'
  ) as estimated_research_minutes_saved;
