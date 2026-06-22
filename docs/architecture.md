# Sponsor Signal Engine Architecture

## Data Flow

```mermaid
flowchart LR
  A[Company CSV] --> B[Importer]
  C[Manual Signal CSV] --> B
  D[No-LLM Public Web Enrichment] --> E[Deduped Signals]
  B --> F[(Postgres)]
  E --> F
  F --> G[Scoring Pipeline]
  G --> F
  F --> H[Human Review Notes]
  H --> F
  F --> I[Dashboard, Metrics, and Search API]
  F --> J[Approved CRM Export]
```

## Core Tables

- `companies`: canonical sponsor target list, unique by normalized domain.
- `sponsor_signals`: public or manual evidence attached to a company, unique by signal fingerprint.
- `enrichment_runs`: completed, skipped, and failed public-web research attempts.
- `fit_scores`: latest explainable score, tier, reasons, and recommended angle.
- `review_notes`: deterministic plain-text notes plus human review status and score snapshots.
- `sponsor_rankings`: view for dashboard/search reads.
- `workflow_metrics`: view for companies tracked, researched, signals captured, duplicates skipped, exported notes, and estimated time saved.

## Modules

| Path | Responsibility |
|---|---|
| `src/domain/normalize.ts` | Domain normalization and company dedupe |
| `src/domain/importCompanies.ts` | CSV parsing for companies and manual signals |
| `src/domain/signalFingerprint.ts` | Stable signal dedupe fingerprints |
| `src/domain/scoring.ts` | Deterministic sponsor-fit scoring |
| `src/domain/outreachNote.ts` | Plain-text why-this-company note generation |
| `src/db/repository.ts` | Postgres reads/writes |
| `src/enrichment/publicWeb.ts` | No-LLM public-web signal capture |
| `src/enrichment/enrichmentPolicy.ts` | Recent-search skip policy |
| `src/services/enrichmentPipeline.ts` | Research-run tracking and signal insertion |
| `src/server/app.ts` | Dashboard, metrics, review actions, and search API |
| `src/integrations/crmExport.ts` | Approved CRM export mapping |

## Search API

```text
GET /api/search?q=miami
GET /api/metrics
GET /api/companies/:domain/note
POST /review
GET /health
```

The dashboard uses the same repository methods as the API so search behavior stays consistent.

## No-LLM Boundary

The system does not call hosted model APIs. Research is done through deterministic fetches, HTML stripping, keyword extraction, external job-board link detection, and manual CSV evidence. Notes are generated from templates and require human approval before CRM export.
