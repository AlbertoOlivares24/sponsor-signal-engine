import { describe, expect, it } from "vitest";
import { runPublicWebEnrichment, type EnrichmentRepository } from "../src/services/enrichmentPipeline.js";
import type { EnrichmentRunInput, EnrichmentTarget, SignalInsertResult, SponsorSignal } from "../src/domain/types.js";

describe("public web enrichment pipeline", () => {
  it("records skipped recent companies and completed stale research runs", async () => {
    const recordedRuns: EnrichmentRunInput[] = [];
    const targets: EnrichmentTarget[] = [
      {
        company: { name: "Recent Co", domain: "recent.example", industry: "Cloud" },
        lastCompletedAt: "2026-06-21T12:00:00.000Z"
      },
      {
        company: { name: "Stale Co", domain: "stale.example", industry: "Developer Tools" }
      }
    ];

    const repository: EnrichmentRepository = {
      listEnrichmentTargets: async () => targets,
      insertSignals: async (signals: SponsorSignal[]): Promise<SignalInsertResult> => ({
        inserted: signals.length,
        duplicates: 0
      }),
      recordEnrichmentRun: async (run: EnrichmentRunInput): Promise<void> => {
        recordedRuns.push(run);
      }
    };

    const summary = await runPublicWebEnrichment(repository, {
      limit: 2,
      refreshDays: 14,
      force: false,
      now: new Date("2026-06-22T12:00:00.000Z"),
      fetcher: fakeFetch({
        "https://stale.example/careers": html("Careers", "We hire software engineer and cloud developer roles.")
      })
    });

    expect(summary).toEqual({
      checked: 2,
      researched: 1,
      skipped: 1,
      failed: 0,
      signalsFound: 1,
      signalsInserted: 1,
      duplicateSignals: 0
    });
    expect(recordedRuns.map((run) => run.status)).toEqual(["skipped", "completed"]);
    expect(recordedRuns[0].skippedReason).toBe("searched_recently");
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
