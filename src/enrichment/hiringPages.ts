import type { CompanyInput, SponsorSignal } from "../domain/types.js";

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const CAREER_PATHS = ["/careers", "/jobs", "/en-us/careers", "/company/careers", "/about/careers"];
const HIRING_KEYWORDS = ["intern", "new grad", "software engineer", "developer", "campus", "early career"];

export async function fetchHiringPageSignals(
  company: CompanyInput,
  fetcher: FetchLike = fetch
): Promise<SponsorSignal[]> {
  const signals: SponsorSignal[] = [];

  for (const path of CAREER_PATHS) {
    const url = `https://${company.domain}${path}`;
    const html = await fetchText(url, fetcher);
    if (!html) {
      continue;
    }

    const text = stripHtml(html);
    if (!containsHiringSignal(text)) {
      continue;
    }

    signals.push({
      companyDomain: company.domain,
      kind: "hiring_page",
      title: extractTitle(html) || `${company.name} careers page`,
      evidence: extractEvidence(text),
      source: "live-careers-fetch",
      url,
      capturedAt: new Date().toISOString(),
      confidence: 0.82
    });
    break;
  }

  return signals;
}

async function fetchText(url: string, fetcher: FetchLike): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    const response = await fetcher(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent": "Sponsor Signal Engine/0.1"
      }
    });

    if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) {
      return null;
    }

    return await response.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function containsHiringSignal(text: string): boolean {
  const lower = text.toLowerCase();
  return HIRING_KEYWORDS.some((keyword) => lower.includes(keyword));
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTitle(html: string): string | undefined {
  const match = html.match(/<title[^>]*>(.*?)<\/title>/i);
  return match?.[1]?.replace(/\s+/g, " ").trim();
}

function extractEvidence(text: string): string {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const sentence = sentences.find((candidate) => containsHiringSignal(candidate)) ?? text;
  return sentence.slice(0, 280);
}
