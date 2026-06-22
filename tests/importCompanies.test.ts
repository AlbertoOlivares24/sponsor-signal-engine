import { describe, expect, it } from "vitest";
import { parseCompanyCsv } from "../src/domain/importCompanies.js";

describe("company CSV import", () => {
  it("parses quoted cells, optional tags, and normalized domains", () => {
    const csv = [
      "name,domain,industry,size,region,tags",
      "\"Florida Power & Light\",https://www.fpl.com,Energy,enterprise,Florida,\"energy, infrastructure\"",
      "NVIDIA,nvidia.com,AI,enterprise,US,\"ai, gpu, developer\""
    ].join("\n");

    expect(parseCompanyCsv(csv)).toEqual([
      {
        name: "Florida Power & Light",
        domain: "fpl.com",
        industry: "Energy",
        size: "enterprise",
        region: "Florida",
        tags: ["energy", "infrastructure"]
      },
      {
        name: "NVIDIA",
        domain: "nvidia.com",
        industry: "AI",
        size: "enterprise",
        region: "US",
        tags: ["ai", "gpu", "developer"]
      }
    ]);
  });
});
