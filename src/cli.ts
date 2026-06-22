import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPool } from "./db/pool.js";
import { SponsorRepository } from "./db/repository.js";
import { parseCompanyCsv, parseManualSignalCsv } from "./domain/importCompanies.js";
import type { CompanyInput, RankedCompany, SponsorSignal } from "./domain/types.js";
import { errorMessage } from "./errorMessage.js";
import { buildCrmCompanyExport, type CrmCompanyExport } from "./integrations/crmExport.js";
import { createSponsorSignalServer } from "./server/app.js";
import { runPublicWebEnrichment } from "./services/enrichmentPipeline.js";
import { rescoreAllCompanies } from "./services/scoringPipeline.js";

const PROJECT_ROOT = findProjectRoot(dirname(fileURLToPath(import.meta.url)));
const DEFAULT_COMPANY_CSV = join(PROJECT_ROOT, "data", "sample-companies.csv");
const DEFAULT_SIGNAL_CSV = join(PROJECT_ROOT, "data", "manual-signals.csv");
const DEFAULT_MIGRATION = join(PROJECT_ROOT, "sql", "001_schema.sql");

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0] || "help";

  if (command === "help" || command === "--help") {
    printHelp();
    return;
  }

  const pool = createPool();
  const repository = new SponsorRepository(pool);

  try {
    if (command === "migrate") {
      await repository.runSqlFile(getArg(args, "--file") || DEFAULT_MIGRATION);
      console.log("migration applied");
      return;
    }

    if (command === "import") {
      const companies = await loadCompanies(getArg(args, "--companies") || DEFAULT_COMPANY_CSV);
      const signalsPath = getArg(args, "--signals");
      const insertedCompanies = await repository.upsertCompanies(companies);
      const signalResult = signalsPath
        ? await repository.insertSignals(await loadSignals(signalsPath))
        : { inserted: 0, duplicates: 0 };
      console.log(
        `imported ${insertedCompanies} companies, ${signalResult.inserted} signals, skipped ${signalResult.duplicates} duplicate signals`
      );
      return;
    }

    if (command === "demo") {
      await repository.runSqlFile(DEFAULT_MIGRATION);
      const companies = await loadCompanies(DEFAULT_COMPANY_CSV);
      const signals = await loadSignals(DEFAULT_SIGNAL_CSV);
      await repository.upsertCompanies(companies);
      const signalResult = await repository.insertSignals(signals);
      const scored = await rescoreAllCompanies(repository);
      const ranked = await repository.listRankedCompanies("", 500);
      await repository.upsertReviewDrafts(ranked);
      console.log(
        `demo loaded ${companies.length} companies, ${signalResult.inserted} signals, skipped ${signalResult.duplicates} duplicate signals, and ${scored} scores`
      );
      return;
    }

    if (command === "enrich") {
      const limit = Number.parseInt(getArg(args, "--limit") || "10", 10);
      const refreshDays = Number.parseInt(getArg(args, "--refresh-days") || "14", 10);
      const summary = await runPublicWebEnrichment(repository, {
        limit,
        refreshDays,
        force: hasArg(args, "--force")
      });
      console.log(
        `checked ${summary.checked}, researched ${summary.researched}, skipped ${summary.skipped}, failed ${summary.failed}, inserted ${summary.signalsInserted} signals, skipped ${summary.duplicateSignals} duplicates`
      );
      return;
    }

    if (command === "score") {
      const scored = await rescoreAllCompanies(repository);
      console.log(`scored ${scored} companies`);
      return;
    }

    if (command === "notes") {
      const ranked = await repository.listRankedCompanies("", 500);
      const updated = await repository.upsertReviewDrafts(ranked);
      console.log(`prepared ${updated} human-review note drafts`);
      return;
    }

    if (command === "approve-note" || command === "reject-note") {
      const domain = getArg(args, "--domain");
      if (!domain) {
        throw new Error(`${command} requires --domain`);
      }
      const status = command === "approve-note" ? "approved" : "rejected";
      const updated = await repository.setReviewNoteStatus(domain, status);
      console.log(updated ? `${status} note for ${domain}` : `no note found for ${domain}`);
      return;
    }

    if (command === "metrics") {
      console.log(JSON.stringify(await repository.getImpactMetrics(), null, 2));
      return;
    }

    if (command === "export-crm") {
      const out = getArg(args, "--out") || join(PROJECT_ROOT, "exports", "companies.json");
      const format = getArg(args, "--format") || (out.endsWith(".csv") ? "csv" : "json");
      const ranked = await repository.listRankedCompanies("", 500);
      const exportable = hasArg(args, "--all")
        ? ranked
        : ranked.filter((company) => company.reviewNote?.status === "approved");
      await writeCrmExport(out, buildCrmCompanyExport(exportable), format);
      for (const company of exportable) {
        await repository.setReviewNoteStatus(company.company.domain, "exported");
      }
      console.log(`exported ${exportable.length} approved companies to ${out}`);
      return;
    }

    if (command === "serve") {
      const port = Number.parseInt(getArg(args, "--port") || process.env.PORT || "4173", 10);
      const server = createSponsorSignalServer(repository);
      server.listen(port, () => {
        console.log(`sponsor signal dashboard listening on http://127.0.0.1:${port}`);
      });
      return;
    }

    throw new Error(`Unknown command: ${command}`);
  } finally {
    if (command !== "serve") {
      await repository.close();
    }
  }
}

async function loadCompanies(path: string): Promise<CompanyInput[]> {
  return parseCompanyCsv(await readFile(path, "utf8"));
}

async function loadSignals(path: string): Promise<SponsorSignal[]> {
  return parseManualSignalCsv(await readFile(path, "utf8"));
}

async function writeCrmExport(path: string, records: CrmCompanyExport[], format: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  if (format === "csv") {
    await writeFile(path, crmCsv(records));
    return;
  }
  await writeFile(path, `${JSON.stringify(records, null, 2)}\n`);
}

function crmCsv(records: CrmCompanyExport[]): string {
  const headers: Array<keyof CrmCompanyExport> = [
    "name",
    "website",
    "websiteDomain",
    "industry",
    "notes",
    "sponsorFitScore",
    "sponsorFitTier",
    "sponsorFitReasons"
  ];
  const rows = records.map((record) => headers.map((header) => csvCell(String(record[header] ?? ""))).join(","));
  return `${headers.join(",")}\n${rows.join("\n")}\n`;
}

function csvCell(value: string): string {
  if (!/[",\n]/.test(value)) {
    return value;
  }
  return `"${value.replace(/"/g, '""')}"`;
}

function getArg(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function hasArg(args: string[], name: string): boolean {
  return args.includes(name);
}

function printHelp(): void {
  console.log(`Sponsor Signal Engine

Commands:
  migrate                         Apply sql/001_schema.sql
  demo                            Load sample companies, manual signals, and scores
  import --companies file.csv     Import companies, optionally --signals file.csv
  enrich --limit 10               Fetch public web signals and track skips
  score                           Recompute fit scores
  notes                           Prepare human-review note drafts
  approve-note --domain domain    Approve one note for CRM export
  reject-note --domain domain     Reject one note
  metrics                         Show workflow impact metrics
  serve --port 4173               Start dashboard and search API
  export-crm --out file.json      Export approved CRM-ready company records
`);
}

function findProjectRoot(start: string): string {
  let current = start;
  while (current !== dirname(current)) {
    if (existsSync(join(current, "package.json")) && existsSync(join(current, "sql", "001_schema.sql"))) {
      return current;
    }
    current = dirname(current);
  }
  return resolve(start, "..");
}

main().catch((error: unknown) => {
  console.error(errorMessage(error));
  process.exitCode = 1;
});
