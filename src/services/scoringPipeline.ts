import { scoreSponsorFit } from "../domain/scoring.js";
import type { SponsorRepository } from "../db/repository.js";

export async function rescoreAllCompanies(repository: SponsorRepository): Promise<number> {
  const bundles = await repository.listCompanyBundles();

  for (const bundle of bundles) {
    await repository.upsertFitScore(bundle.company.domain, scoreSponsorFit(bundle.company, bundle.signals));
  }

  return bundles.length;
}
