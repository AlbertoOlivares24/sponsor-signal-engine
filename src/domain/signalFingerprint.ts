import { createHash } from "node:crypto";
import type { SponsorSignal } from "./types.js";

export function signalFingerprint(signal: SponsorSignal): string {
  return createHash("sha256")
    .update(
      [
        normalizeText(signal.companyDomain),
        signal.kind,
        normalizeUrl(signal.url),
        normalizeText(signal.title),
        normalizeText(signal.evidence)
      ].join("|")
    )
    .digest("hex");
}

function normalizeUrl(value: string | undefined): string {
  if (!value) {
    return "";
  }

  const parsed = new URL(value.includes("://") ? value : `https://${value}`);
  parsed.protocol = "https:";
  parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
  parsed.hash = "";
  parsed.search = "";
  parsed.pathname = parsed.pathname.replace(/\/+$/, "");
  return parsed.toString().replace(/\/$/, "");
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}
