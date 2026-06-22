import type { CompanyInput } from "./types.js";

export function normalizeDomain(value: string): string {
  const raw = value.trim();
  if (!raw) {
    return "";
  }

  const parsed = new URL(raw.includes("://") ? raw : `https://${raw}`);
  return (parsed.hostname || "")
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^www\./, "");
}

export function normalizeCompany(company: CompanyInput): CompanyInput {
  return {
    ...company,
    name: company.name.trim(),
    domain: normalizeDomain(company.domain),
    industry: company.industry?.trim() || undefined,
    size: company.size?.trim() || undefined,
    region: company.region?.trim() || undefined,
    tags: company.tags?.map((tag) => tag.trim()).filter(Boolean)
  };
}

export function dedupeCompanies(companies: CompanyInput[]): CompanyInput[] {
  const seen = new Set<string>();
  const deduped: CompanyInput[] = [];

  for (const company of companies) {
    const normalized = normalizeCompany(company);
    if (!normalized.domain || seen.has(normalized.domain)) {
      continue;
    }
    seen.add(normalized.domain);
    deduped.push(normalized);
  }

  return deduped;
}
