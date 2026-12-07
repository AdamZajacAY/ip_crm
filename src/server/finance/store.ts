import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { ActualKind, BudgetDistribution, BudgetLine, ContractForm, CostCategory, CsvTable, Product, ProjectStatus } from "@/lib/finance/dict";
import type { LineOverride } from "@/lib/finance/budgets";
import {
  DEFAULT_ASSUMPTIONS,
  RESULT_ASSUMPTIONS,
  type BudgetAssumptions,
  type BudgetInput,
  type FixedCostInput,
  type ImportNotes,
  type ProjectInput,
  type TeamInput,
} from "@/lib/finance/model";
import type { CsvResult } from "@/server/finance/csv";
import type { ParsedBudget } from "@/server/finance/workbook";

/**
 * Zapis i odczyt budżetu. Import zastępuje tabele w całości (arkusz jest źródłem
 * prawdy) w jednej transakcji — nigdy nie zostaje połowa starego i połowa nowego.
 */

export type StoredBudget = {
  id: string;
  input: BudgetInput;
  notes: ImportNotes | null;
  sourceKind: string | null;
  sourceName: string | null;
  importedAt: Date | null;
  importedBy: string | null;
};

export async function budgetYears(): Promise<number[]> {
  const rows = await prisma.financeBudget.findMany({ select: { year: true }, orderBy: { year: "desc" } });
  return rows.map((r) => r.year);
}

/** Budżety kategorii ustalone przez zarząd (tylko decyzje — plan liczy się z danych). */
export async function loadLineOverrides(budgetId: string): Promise<LineOverride[]> {
  const rows = await prisma.financeCategoryBudget.findMany({
    where: { budgetId },
    include: { updatedBy: { select: { fullName: true } } },
  });
  return rows.map((r) => ({
    line: r.line as BudgetLine,
    annual: r.annual,
    distribution: r.distribution as BudgetDistribution,
    note: r.note,
    updatedAt: r.updatedAt,
    updatedBy: r.updatedBy?.fullName ?? null,
  }));
}

export async function loadBudget(year: number): Promise<StoredBudget | null> {
  const b = await prisma.financeBudget.findUnique({
    where: { year },
    include: {
      projects: { orderBy: { position: "asc" } },
      team: { orderBy: { position: "asc" } },
      fixedCosts: { orderBy: { position: "asc" } },
      actuals: { orderBy: [{ month: "asc" }, { id: "asc" }] },
      importedBy: { select: { fullName: true } },
    },
  });
  if (!b) return null;
  const assumptions: BudgetAssumptions = {
    year: b.year,
    targetMargin: b.targetMargin,
    openingCash: b.openingCash,
    extraDelayMonths: b.extraDelayMonths,
    subcontractorShare: b.subcontractorShare,
    employerOnCost: b.employerOnCost,
    raisePct: b.raisePct,
    raiseFromMonth: b.raiseFromMonth,
    bonusPayMonth: b.bonusPayMonth,
    priorBonuses: b.priorBonuses,
    priorBonusMonth: b.priorBonusMonth,
    depreciationAnnual: b.depreciationAnnual,
    loanInterestAnnual: b.loanInterestAnnual,
    citRate: b.citRate,
  };
  return {
    id: b.id,
    notes: (b.importNotes as ImportNotes | null) ?? null,
    sourceKind: b.sourceKind,
    sourceName: b.sourceName,
    importedAt: b.importedAt,
    importedBy: b.importedBy?.fullName ?? null,
    input: {
      assumptions,
      projects: b.projects.map((p) => ({
        code: p.code,
        name: p.name,
        status: p.status as ProjectStatus,
        product: p.product as Product,
        contractValue: p.contractValue,
        probability: p.probability,
        delayMonths: p.delayMonths,
        payments: p.payments.length === 12 ? p.payments : [...p.payments, ...Array(12).fill(0)].slice(0, 12),
        flags: p.flags,
      })),
      team: b.team.map((t) => ({
        label: t.label,
        contractForm: t.contractForm as ContractForm,
        monthlyPay: t.monthlyPay,
        startMonth: t.startMonth,
        bonusPct: t.bonusPct,
        employerCostMonthly: t.employerCostMonthly,
      })),
      fixedCosts: b.fixedCosts.map((f) => ({
        category: f.category as CostCategory,
        name: f.name,
        monthlyAmount: f.monthlyAmount,
        flags: f.flags,
      })),
      actuals: b.actuals.map((x) => ({
        month: x.month,
        kind: x.kind as ActualKind,
        category: x.category,
        amount: x.amount,
        description: x.description,
      })),
    },
  };
}

type Source = { kind: "XLSX" | "CSV" | "DYSK_GOOGLE"; name: string; userId: string | null };

const projectRows = (budgetId: string, projects: ProjectInput[]) =>
  projects.map((p, position) => ({ budgetId, position, ...p }));
const teamRows = (budgetId: string, team: TeamInput[]) => team.map((t, position) => ({ budgetId, position, ...t }));
const fixedRows = (budgetId: string, costs: FixedCostInput[]) => costs.map((f, position) => ({ budgetId, position, ...f }));

function sourceFields(source: Source) {
  return { sourceKind: source.kind, sourceName: source.name.slice(0, 200), importedAt: new Date(), importedById: source.userId };
}

/** Cały skoroszyt: założenia, projekty, zespół i koszty stałe. Wykonanie zostaje. */
export async function saveWorkbook(year: number, parsed: ParsedBudget, source: Source) {
  const assumptions = { ...DEFAULT_ASSUMPTIONS, ...parsed.assumptions };
  // Amortyzację, odsetki i CIT zarząd wpisuje zwykle w CRM — arkusz bez tych wierszy ich nie kasuje.
  const update: Partial<typeof assumptions> = { ...assumptions };
  for (const key of RESULT_ASSUMPTIONS) if (!(key in parsed.assumptions)) delete update[key];
  return prisma.$transaction(async (tx) => {
    const budget = await tx.financeBudget.upsert({
      where: { year },
      create: { year, ...assumptions, ...sourceFields(source), importNotes: parsed.notes as unknown as Prisma.InputJsonValue },
      update: { ...update, ...sourceFields(source), importNotes: parsed.notes as unknown as Prisma.InputJsonValue },
    });
    await tx.financeProject.deleteMany({ where: { budgetId: budget.id } });
    await tx.financeTeamMember.deleteMany({ where: { budgetId: budget.id } });
    await tx.financeFixedCost.deleteMany({ where: { budgetId: budget.id } });
    await tx.financeProject.createMany({ data: projectRows(budget.id, parsed.projects) });
    await tx.financeTeamMember.createMany({ data: teamRows(budget.id, parsed.team) });
    await tx.financeFixedCost.createMany({ data: fixedRows(budget.id, parsed.fixedCosts) });
    return budget;
  });
}

/** Jedna tabela z CSV — reszta budżetu bez zmian. Brak budżetu = nowy z założeniami domyślnymi. */
export async function saveCsvTable(year: number, table: CsvTable, result: CsvResult, source: Source) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.financeBudget.findUnique({ where: { year } });
    const budget =
      existing ??
      (await tx.financeBudget.create({ data: { year, ...DEFAULT_ASSUMPTIONS, ...sourceFields(source) } }));
    const id = budget.id;
    const data = result.data;
    switch (data.table) {
      case "projekty":
        await tx.financeProject.deleteMany({ where: { budgetId: id } });
        await tx.financeProject.createMany({ data: projectRows(id, data.projects) });
        break;
      case "zespol":
        await tx.financeTeamMember.deleteMany({ where: { budgetId: id } });
        await tx.financeTeamMember.createMany({ data: teamRows(id, data.team) });
        break;
      case "koszty":
        await tx.financeFixedCost.deleteMany({ where: { budgetId: id } });
        await tx.financeFixedCost.createMany({ data: fixedRows(id, data.fixedCosts) });
        break;
      case "zalozenia":
        await tx.financeBudget.update({ where: { id }, data: data.assumptions });
        break;
      case "wykonanie":
        await tx.financeActual.deleteMany({ where: { budgetId: id } });
        await tx.financeActual.createMany({ data: data.actuals.map((x) => ({ budgetId: id, ...x })) });
        break;
    }
    // Uwagi z arkusza opisują zastąpione dane — po wczytaniu projektów, zespołu albo
    // kosztów z CSV już nie obowiązują. Wykonanie i założenia ich nie dotyczą.
    if (data.table !== "wykonanie") {
      const clearNotes = data.table === "projekty" || data.table === "zespol" || data.table === "koszty";
      await tx.financeBudget.update({
        where: { id },
        data: { ...sourceFields(source), ...(clearNotes ? { importNotes: Prisma.DbNull } : {}) },
      });
    }
    return budget;
  });
}
