import { CSV_TABLES, type CsvTable } from "@/lib/finance/dict";
import { ApiError, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { categoryBudgets } from "@/lib/finance/budgets";
import { csvResponse } from "@/server/csv";
import { exportBudgetsCsv, exportCsv, exportResultCsv } from "@/server/finance/csv";
import { computeBudget, scenarioFromParams } from "@/lib/finance/model";
import { loadBudget, loadLineOverrides } from "@/server/finance/store";

/**
 * Tabela budżetu jako CSV (separator „;”, przecinek dziesiętny — otwiera się
 * w Excelu po polsku). Ten sam układ wczytuje import, więc plik jest też szablonem.
 * Bez roku albo dla pustego budżetu zwraca sam nagłówek.
 */
export const GET = withAuth("finance", async (user, req) => {
  const url = new URL(req.url);
  const table = url.searchParams.get("tabela") as CsvTable | "budzety" | "wynik";
  const year = Number(url.searchParams.get("rok"));
  const budget = Number.isInteger(year) && year > 0 ? await loadBudget(year) : null;
  if (table === "budzety") {
    // Budżety kategorii liczą się z danych + decyzji zarządu — bez budżetu nie ma czego eksportować.
    if (!budget) throw new ApiError(404, "Nie ma budżetu tego roku.");
    const b = categoryBudgets(budget.input, await loadLineOverrides(budget.id));
    return csvResponse(exportBudgetsCsv(b), `budzet-${year}-kategorie.csv`);
  }
  if (table === "wynik") {
    if (!budget) throw new ApiError(404, "Nie ma budżetu tego roku.");
    const { scenario } = scenarioFromParams(Object.fromEntries(url.searchParams));
    const result = computeBudget(budget.input, scenario);
    return csvResponse(exportResultCsv(result, budget.input.assumptions.subcontractorShare), `budzet-${year}-wynik.csv`);
  }
  if (!CSV_TABLES.includes(table)) throw new ApiError(422, "Nieznana tabela.");
  if (budget && table === "zespol") await audit(user.id, "EXPORT", "finance_budget", String(year), { table });
  const name = budget ? `budzet-${year}-${table}.csv` : `szablon-${table}.csv`;
  return csvResponse(exportCsv(table, budget?.input ?? null), name);
});
