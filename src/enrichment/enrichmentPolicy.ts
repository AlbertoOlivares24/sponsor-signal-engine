export type EnrichmentPolicyInput = {
  lastCompletedAt?: string;
  refreshDays: number;
  force: boolean;
  now?: Date;
};

export type EnrichmentPolicyDecision = {
  shouldEnrich: boolean;
  skippedReason?: "searched_recently";
};

export function shouldEnrichCompany(input: EnrichmentPolicyInput): EnrichmentPolicyDecision {
  if (input.force || !input.lastCompletedAt) {
    return { shouldEnrich: true };
  }

  const now = input.now ?? new Date();
  const lastCompleted = new Date(input.lastCompletedAt);
  const refreshMs = input.refreshDays * 24 * 60 * 60 * 1000;

  if (now.getTime() - lastCompleted.getTime() < refreshMs) {
    return { shouldEnrich: false, skippedReason: "searched_recently" };
  }

  return { shouldEnrich: true };
}
