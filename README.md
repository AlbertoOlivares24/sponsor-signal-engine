# Sponsor Signal Engine

A small TypeScript/Postgres app for ranking sponsorship prospects from public signals and manual notes.

It takes a company CSV, stores evidence, scores sponsor fit, drafts a short review note, and exports approved records for a CRM. The goal is simple: keep outreach research out of random spreadsheets and make the next-best company easier to explain.

## What It Does

- imports companies and manual sponsor signals from CSV
- checks public careers, community, developer, and news pages for basic signals
- dedupes repeated evidence with stable fingerprints
- scores each company with readable reasons
- creates plain-text review notes
- serves a local dashboard with search and approve/reject actions
- exports approved companies as JSON or CSV

No LLM calls are used. The scoring and notes are deterministic.

## Stack

- Node.js
- TypeScript
- PostgreSQL
- Vitest
- Docker Compose for local Postgres

## Quick Start

```bash
npm install
npm run demo:local
```

Open `http://127.0.0.1:4173`.

`demo:local` starts Postgres, loads the sample data, scores the companies, prepares review notes, and starts the dashboard.

## Commands

```bash
npm run migrate
npm run demo
npm run import -- --companies data/sample-companies.csv --signals data/manual-signals.csv
npm run enrich -- --limit 10 --refresh-days 14
npm run score
npm run notes
npm run approve-note -- --domain nvidia.com
npm run reject-note -- --domain lowfit.example
npm run metrics
npm run serve -- --port 4173
npm run export:crm -- --out exports/companies.json
npm run export:crm -- --out exports/companies.csv --format csv
```

Use `DATABASE_URL` if you want to point the app at a different Postgres database. Keep it in your local shell or an untracked `.env` file.

## CSV Format

Company CSV:

```text
name,domain,industry,size,region,tags
```

Manual signal CSV:

```text
domain,kind,title,evidence,source,url,confidence
```

Signal kinds:

```text
hiring_page, job_posting, news, manual_note, career_program, community_program, technical_platform, sponsor_history, negative
```

The repo includes only small sample CSVs. Real prospect lists should stay private.

## Scoring

The score favors companies with:

- hiring or early-career signals
- student audience fit
- community or education programs
- technical relevance
- useful local context
- higher-confidence evidence

It penalizes companies that look more like staffing firms, vendors, or low-fit outreach targets.
