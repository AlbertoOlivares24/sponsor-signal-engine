import { describe, expect, it } from "vitest";
import { fetchPublicWebSignals } from "../src/enrichment/publicWeb.js";
import type { CompanyInput } from "../src/domain/types.js";

describe("public web enrichment", () => {
  const company: CompanyInput = {
    name: "Example Cloud",
    domain: "example.com",
    industry: "Cloud Infrastructure",
    size: "enterprise",
    region: "US",
    tags: ["cloud", "developer"]
  };

  it("extracts hiring, career-program, and community signals without an LLM", async () => {
    const signals = await fetchPublicWebSignals(company, fakeFetch({
      "https://example.com/careers": html(
        "Careers",
        "Join our internship program. We hire new grad software engineer and cloud developer roles."
      ),
      "https://example.com/community": html(
        "Community Impact",
        "Our STEM education partnership supports university students and local community programs."
      )
    }));

    expect(signals.map((signal) => signal.kind)).toEqual(["hiring_page", "career_program", "community_program"]);
    expect(signals[0]).toMatchObject({
      companyDomain: "example.com",
      source: "public-web",
      url: "https://example.com/careers"
    });
    expect(signals[2].evidence).toContain("STEM education partnership");
  });

  it("does not emit weak pages that lack sponsor-relevant evidence", async () => {
    const signals = await fetchPublicWebSignals(company, fakeFetch({
      "https://example.com/careers": html("Careers", "We are not hiring at this time."),
      "https://example.com/community": html("About", "Welcome to our website.")
    }));

    expect(signals).toEqual([]);
  });

  it("captures external job board links as job-posting signals", async () => {
    const signals = await fetchPublicWebSignals(company, fakeFetch({
      "https://example.com/careers": html(
        "Careers",
        'See our open software engineer roles on <a href="https://boards.greenhouse.io/examplecloud">Greenhouse</a>.'
      )
    }));

    expect(signals.some((signal) => signal.kind === "job_posting" && signal.url === "https://boards.greenhouse.io/examplecloud")).toBe(
      true
    );
  });
});

function fakeFetch(pages: Record<string, string>) {
  return async (url: string): Promise<Response> => {
    const body = pages[url];
    if (!body) {
      return new Response("missing", { status: 404, headers: { "content-type": "text/html" } });
    }

    return new Response(body, { status: 200, headers: { "content-type": "text/html" } });
  };
}

function html(title: string, body: string): string {
  return `<!doctype html><html><head><title>${title}</title></head><body>${body}</body></html>`;
}
