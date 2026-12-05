import { scenarioFromParams } from "@/lib/finance/model";
import { financeView } from "@/server/finance/service";
import { requireModule } from "@/server/session";

export type FinanceSearch = Record<string, string | string[] | undefined>;

/** Wspólny początek każdej strony modułu: dostęp, rok, scenariusz z adresu, dane. */
export async function financePage(searchParams: Promise<FinanceSearch>) {
  const user = await requireModule("finance");
  const sp = await searchParams;
  const rawYear = Array.isArray(sp.rok) ? sp.rok[0] : sp.rok;
  const year = rawYear && /^\d{4}$/.test(rawYear) ? Number(rawYear) : undefined;
  const { scenario, preset } = scenarioFromParams(sp);
  const view = await financeView({ year, scenario });
  const shell = {
    years: view.years,
    year: view.year,
    scenario,
    preset,
    autoSync: !!(view.driveConfigured && view.driveSource && view.year && view.driveSource.year === view.year),
    checksCount: view.budget ? view.checks.filter((c) => c.severity !== "INFO").length : undefined,
    source: view.budget
      ? { kind: view.budget.sourceKind, name: view.budget.sourceName, at: view.budget.importedAt, by: view.budget.importedBy }
      : null,
  };
  return { user, view, scenario, preset, shell };
}
