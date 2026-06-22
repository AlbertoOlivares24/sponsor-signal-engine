import { normalizeCompany, normalizeDomain } from "./normalize.js";
import type { CompanyInput, SignalKind, SponsorSignal } from "./types.js";

type CsvRow = Record<string, string>;

export function parseCsv(text: string): CsvRow[] {
  const rows = splitCsvRows(text).filter((row) => row.some((cell) => cell.trim()));
  if (rows.length === 0) {
    return [];
  }

  const headers = rows[0].map((header) => header.trim().toLowerCase());
  return rows.slice(1).map((row) => {
    const record: CsvRow = {};
    headers.forEach((header, index) => {
      record[header] = row[index]?.trim() ?? "";
    });
    return record;
  });
}

export function parseCompanyCsv(text: string): CompanyInput[] {
  return parseCsv(text)
    .map((row) =>
      normalizeCompany({
        name: row.name,
        domain: row.domain || row.website || row["company domain name"],
        industry: row.industry,
        size: row.size,
        region: row.region,
        tags: splitTags(row.tags)
      })
    )
    .filter((company) => company.name && company.domain);
}

export function parseManualSignalCsv(text: string, capturedAt = new Date().toISOString()): SponsorSignal[] {
  return parseCsv(text)
    .map((row) => {
      const domain = normalizeDomain(row.domain || row.website || row["company domain name"]);
      const kind = normalizeSignalKind(row.kind || "manual_note");
      return {
        companyDomain: domain,
        kind,
        title: row.title || `${kind.replace("_", " ")} signal`,
        evidence: row.evidence || row.note || row.notes || row.snippet,
        source: row.source || "manual",
        url: row.url || undefined,
        capturedAt: row.captured_at || row.capturedat || capturedAt,
        confidence: parseConfidence(row.confidence)
      };
    })
    .filter((signal) => signal.companyDomain && signal.evidence);
}

function splitCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"' && inQuotes && next === '"') {
      cell += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }

    cell += char;
  }

  row.push(cell);
  rows.push(row);
  return rows;
}

function splitTags(value: string | undefined): string[] {
  return (value || "")
    .split(/[;,]/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function parseConfidence(value: string | undefined): number {
  const parsed = Number.parseFloat(value || "");
  if (!Number.isFinite(parsed)) {
    return 0.8;
  }
  return Math.max(0, Math.min(parsed > 1 ? parsed / 100 : parsed, 1));
}

function normalizeSignalKind(value: string): SignalKind {
  const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const allowed: SignalKind[] = [
    "hiring_page",
    "job_posting",
    "news",
    "manual_note",
    "career_program",
    "community_program",
    "technical_platform",
    "sponsor_history",
    "negative"
  ];
  return allowed.includes(normalized as SignalKind) ? (normalized as SignalKind) : "manual_note";
}
