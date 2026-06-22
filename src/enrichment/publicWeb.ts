import type { CompanyInput, SignalKind, SponsorSignal } from "../domain/types.js";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

type PageProbe = {
  path: string;
  kind: SignalKind;
  title: string;
  keywords: string[];
  confidence: number;
};

const CAREER_KEYWORDS = ["intern", "new grad", "software engineer", "developer", "campus", "early career"];
const COMMUNITY_KEYWORDS = ["community", "stem", "education", "university", "students", "philanthropy", "partnership"];
const TECHNICAL_KEYWORDS = ["api", "developer", "cloud", "ai", "data", "cyber", "robotics", "platform"];

const PROBES: PageProbe[] = [
  {
    path: "/careers",
    kind: "hiring_page",
    title: "Careers hiring signal",
    keywords: CAREER_KEYWORDS,
    confidence: 0.82
  },
  {
    path: "/jobs",
    kind: "hiring_page",
    title: "Jobs hiring signal",
    keywords: CAREER_KEYWORDS,
    confidence: 0.8
  },
  {
    path: "/students",
    kind: "career_program",
    title: "Student career program",
    keywords: ["intern", "student", "new grad", "campus", "university"],
    confidence: 0.86
  },
  {
    path: "/early-careers",
    kind: "career_program",
    title: "Early-career program",
    keywords: ["intern", "student", "new grad", "campus", "university"],
    confidence: 0.86
  },
  {
    path: "/community",
    kind: "community_program",
    title: "Community impact signal",
    keywords: COMMUNITY_KEYWORDS,
    confidence: 0.76
  },
  {
    path: "/social-impact",
    kind: "community_program",
    title: "Social impact signal",
    keywords: COMMUNITY_KEYWORDS,
    confidence: 0.76
  },
  {
    path: "/developers",
    kind: "technical_platform",
    title: "Developer platform signal",
    keywords: TECHNICAL_KEYWORDS,
    confidence: 0.72
  },
  {
    path: "/news",
    kind: "news",
    title: "News signal",
    keywords: ["partnership", "students", "education", "developer", "ai", "cloud", "community"],
    confidence: 0.62
  }
];

export async function fetchPublicWebSignals(
  company: CompanyInput,
  fetcher: FetchLike = fetch
): Promise<SponsorSignal[]> {
  const signals: SponsorSignal[] = [];
  const seen = new Set<string>();

  for (const probe of PROBES) {
    const url = `https://${company.domain}${probe.path}`;
    const html = await fetchText(url, fetcher);
    if (!html) {
      continue;
    }

    const text = stripHtml(html);
    if (!hasKeyword(text, probe.keywords)) {
      continue;
    }

    const signal = buildSignal(company, probe, url, html, text);
    const key = `${signal.kind}:${signal.url}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    signals.push(signal);

    for (const jobBoardUrl of extractJobBoardLinks(html)) {
      const jobBoardKey = `job_posting:${jobBoardUrl}`;
      if (seen.has(jobBoardKey)) {
        continue;
      }

      seen.add(jobBoardKey);
      signals.push({
        companyDomain: company.domain,
        kind: "job_posting",
        title: "External job board signal",
        evidence: `${company.name} links to an external jobs board for open technical or early-career roles.`,
        source: "public-web",
        url: jobBoardUrl,
        capturedAt: new Date().toISOString(),
        confidence: 0.78
      });
    }

    if (probe.kind === "hiring_page" && hasKeyword(text, ["intern", "new grad", "campus", "student"])) {
      signals.push({
        companyDomain: company.domain,
        kind: "career_program",
        title: "Early-career hiring signal",
        evidence: extractEvidence(text, ["intern", "new grad", "campus", "student"]),
        source: "public-web",
        url,
        capturedAt: new Date().toISOString(),
        confidence: 0.86
      });
    }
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
        "user-agent": "Sponsor Signal Engine/0.2"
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

function buildSignal(company: CompanyInput, probe: PageProbe, url: string, html: string, text: string): SponsorSignal {
  return {
    companyDomain: company.domain,
    kind: probe.kind,
    title: extractTitle(html) || `${company.name} ${probe.title}`,
    evidence: extractEvidence(text, probe.keywords),
    source: "public-web",
    url,
    capturedAt: new Date().toISOString(),
    confidence: probe.confidence
  };
}

function hasKeyword(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase();
  return keywords.some((keyword) => lower.includes(keyword));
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

function extractJobBoardLinks(html: string): string[] {
  const links = [...html.matchAll(/href=["']([^"']+)["']/gi)].map((match) => match[1]);
  return [...new Set(links.filter((link) => /greenhouse\.io|lever\.co|ashbyhq\.com|workdayjobs\.com/i.test(link)))];
}

function extractEvidence(text: string, keywords: string[]): string {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const sentence = sentences.find((candidate) => hasKeyword(candidate, keywords)) ?? text;
  return sentence.slice(0, 280);
}
