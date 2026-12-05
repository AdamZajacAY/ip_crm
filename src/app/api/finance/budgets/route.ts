import { prisma } from "@/lib/prisma";
import { BUDGET_LINE_LABEL, BUDGET_LINES, type BudgetLine } from "@/lib/finance/dict";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { categoryBudgetSchema } from "@/server/validators/schemas";

/**
 * Budżet kategorii ustalony przez zarząd. Moduł Finanse widzą tylko Wspólnik i Administrator,
 * więc oni też decydują. Bez wpisu kategoria ma budżet równy planowi z danych.
 */
export const PUT = withAuth("finance", async (user, req) => {
  const body = await parseBody(req, categoryBudgetSchema);
  const budget = await prisma.financeBudget.findUnique({ where: { year: body.year }, select: { id: true } });
  if (!budget) throw new ApiError(404, `Nie ma budżetu ${body.year} — najpierw wczytaj arkusz.`);
  const data = { annual: body.annual, distribution: body.distribution, note: body.note ?? null, updatedById: user.id };
  const existing = await prisma.financeCategoryBudget.findUnique({ where: { budgetId_line: { budgetId: budget.id, line: body.line } } });
  await prisma.financeCategoryBudget.upsert({
    where: { budgetId_line: { budgetId: budget.id, line: body.line } },
    create: { budgetId: budget.id, line: body.line, ...data },
    update: data,
  });
  await audit(user.id, existing ? "UPDATE" : "CREATE", "finance_category_budget", `${body.year}:${body.line}`, {
    kategoria: BUDGET_LINE_LABEL[body.line],
    przed: existing?.annual ?? null,
    po: body.annual,
    rozklad: body.distribution,
  });
  return ok({ year: body.year, line: body.line });
});

/** Powrót do planu z danych: usuwa decyzję zarządu dla kategorii. */
export const DELETE = withAuth("finance", async (user, req) => {
  const params = new URL(req.url).searchParams;
  const year = Number(params.get("rok"));
  const line = params.get("kategoria") as BudgetLine | null;
  if (!Number.isInteger(year) || !line || !(BUDGET_LINES as readonly string[]).includes(line)) {
    throw new ApiError(422, "Brak roku albo kategorii budżetu.");
  }
  const budget = await prisma.financeBudget.findUnique({ where: { year }, select: { id: true } });
  if (!budget) throw new ApiError(404, `Nie ma budżetu ${year}.`);
  const before = await prisma.financeCategoryBudget.findUnique({ where: { budgetId_line: { budgetId: budget.id, line } }, select: { annual: true } });
  if (before) {
    await prisma.financeCategoryBudget.deleteMany({ where: { budgetId: budget.id, line } });
    await audit(user.id, "DELETE", "finance_category_budget", `${year}:${line}`, { kategoria: BUDGET_LINE_LABEL[line], przed: before.annual, po: "plan z danych" });
  }
  return ok({ year, line });
});
