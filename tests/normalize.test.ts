import { describe, expect, it } from "vitest";
import { dedupeCompanies, normalizeDomain } from "../src/domain/normalize.js";
import type { CompanyInput } from "../src/domain/types.js";

describe("domain normalization", () => {
  it("removes protocol, paths, and www prefix", () => {
    expect(normalizeDomain("https://www.NVIDIA.com/en-us/careers/")).toBe("nvidia.com");
    expect(normalizeDomain("jobs.google.com")).toBe("jobs.google.com");
    expect(normalizeDomain("")).toBe("");
  });

  it("dedupes companies by normalized domain and keeps the first complete row", () => {
    const companies: CompanyInput[] = [
      { name: "NVIDIA", domain: "https://www.nvidia.com", industry: "AI" },
      { name: "Nvidia Duplicate", domain: "nvidia.com", industry: "Hardware" },
      { name: "Waymo", domain: "www.waymo.com", industry: "Autonomous Vehicles" }
    ];

    expect(dedupeCompanies(companies)).toEqual([
      { name: "NVIDIA", domain: "nvidia.com", industry: "AI" },
      { name: "Waymo", domain: "waymo.com", industry: "Autonomous Vehicles" }
    ]);
  });
});
