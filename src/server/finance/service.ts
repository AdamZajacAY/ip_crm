import { prisma } from "@/lib/prisma";
import { stageProbability } from "@/lib/domain";
import { compareActuals, computeBudget, PRESET_SCENARIOS, type PresetKey, type Scenario } from "@/lib/finance/model";
import { dataChecks, keyPoints, predict, type CrmOpportunity } from "@/lib/finance/insights";
import { ApiError } from "@/server/api";
import { audit } from "@/server/services/audit";
import { downloadXlsx, DriveError, fileInfo, serviceAccount } from "@/server/finance/drive";
import { budgetYears, loadBudget, loadLineOverrides, saveWorkbook } from "@/server/finance/store";
import { categoryBudgets } from "@/lib/finance/budgets";
import { parseBudgetWorkbook } from "@/server/finance/workbook";
import { readXlsx, XlsxError } from "@/server/finance/xlsx";

// ── Import skoroszytu ────────────────────────────────────────────────────────

export type ImportSummary = {
  year: number;
  projects: number;
  team: number;
  fixedCosts: number;
  issues: number;
  errorCells: number;
};

export async function importWorkbook(
  buf: Buffer,
  opts: { fileName: string; year: number | null; keepNames: boolean; userId: string | null; kind: "XLSX" | "DYSK_GOOGLE" },
): Promise<ImportSummary> {
  let parsed;
  try {
    parsed = parseBudgetWorkbook(readXlsx(buf), { fileName: opts.fileName, keepNames: opts.keepNames });
  } catch (err) {
    if (err instanceof XlsxError) throw new ApiError(422, err.message);
    throw err;
  }
  const year = opts.year ?? parsed.year;
  if (!year || year < 2000 || year > 2100) {
    throw new ApiError(422, "Nie rozpoznano roku budżetu z pliku — wybierz rok w formularzu.");
  }
  await saveWorkbook(year, parsed, { kind: opts.kind, name: opts.fileName, userId: opts.userId });
  const summary: ImportSummary = {
    year,
    projects: parsed.projects.length,
    team: parsed.team.length,
    fixedCosts: parsed.fixedCosts.length,
    issues: parsed.notes.issues.length,
    errorCells: parsed.notes.errorCount,
  };
  // Do dziennika trafiają liczby, nie dane płacowe.
  await audit(opts.userId, "IMPORT", "finance_budget", String(year), { source: opts.kind, file: opts.fileName, ...summary });
  return summary;
}

// ── Synchronizacja z Dyskiem ─────────────────────────────────────────────────

/** Automatyczna synchronizacja (przy otwarciu modułu) nie częściej niż co tyle minut. */
export const AUTO_SYNC_MINUTES = 60;

export type SyncResult = { status: "ZAKTUALIZOWANO" | "BEZ_ZMIAN" | "POMINIETO"; summary?: ImportSummary; fileName?: string };

const running = new Set<number>();

export async function syncDrive(year: number, opts: { force: boolean; auto: boolean; userId: string | null }): Promise<SyncResult> {
  const source = await prisma.financeDriveSource.findUnique({ where: { year } });
  if (!source) throw new ApiError(404, `Nie wskazano pliku na Dysku dla budżetu ${year}.`);
  if (!serviceAccount()) throw new ApiError(409, "Połączenie z Dyskiem Google nie jest skonfigurowane.");
  if (opts.auto && source.lastSyncAt && Date.now() - source.lastSyncAt.getTime() < AUTO_SYNC_MINUTES * 60_000) {
    return { status: "POMINIETO" };
  }
  if (running.has(year)) return { status: "POMINIETO" };
  running.add(year);
  try {
    const file = await fileInfo(source.fileId);
    const unchanged = source.driveModifiedAt && file.modifiedTime.getTime() <= source.driveModifiedAt.getTime();
    if (unchanged && !opts.force) {
      await prisma.financeDriveSource.update({
        where: { year },
        data: { lastSyncAt: new Date(), lastStatus: "BEZ_ZMIAN", lastError: null, fileName: file.name, mimeType: file.mimeType },
      });
      return { status: "BEZ_ZMIAN", fileName: file.name };
    }
    const buf = await downloadXlsx(file);
    const summary = await importWorkbook(buf, {
      fileName: file.name,
      year,
      keepNames: source.keepNames,
      userId: opts.userId,
      kind: "DYSK_GOOGLE",
    });
    await prisma.financeDriveSource.update({
      where: { year },
      data: {
        lastSyncAt: new Date(),
        lastStatus: "ZAKTUALIZOWANO",
        lastError: null,
        fileName: file.name,
        mimeType: file.mimeType,
        driveModifiedAt: file.modifiedTime,
      },
    });
    return { status: "ZAKTUALIZOWANO", summary, fileName: file.name };
  } catch (err) {
    const message = err instanceof DriveError || err instanceof ApiError ? err.message : "Nieoczekiwany błąd synchronizacji.";
    if (!(err instanceof DriveError || err instanceof ApiError)) console.error("[finance] synchronizacja z Dyskiem", err);
    await prisma.financeDriveSource.update({
      where: { year },
      data: { lastSyncAt: new Date(), lastStatus: "BLAD", lastError: message.slice(0, 500) },
    });
    throw new ApiError(err instanceof ApiError ? err.status : 502, message);
  } finally {
    running.delete(year);
  }
}

// ── Dane dla stron modułu ────────────────────────────────────────────────────

async function crmOpportunities(): Promise<CrmOpportunity[]> {
  const rows = await prisma.opportunity.findMany({
    where: { stage: { notIn: ["PRZEGRANA", "REZYGNACJA"] } },
    select: {
      id: true,
      title: true,
      stage: true,
      path: true,
      value: true,
      expectedCloseDate: true,
      closedAt: true,
      client: { select: { name: true } },
    },
  });
  return rows.map((o) => ({
    id: o.id,
    title: o.title,
    clientName: o.client.name,
    stage: o.stage,
    path: o.path,
    value: o.value,
    probability: stageProbability(o.stage),
    expectedCloseDate: o.expectedCloseDate?.toISOString() ?? null,
    closedAt: o.closedAt?.toISOString() ?? null,
  }));
}

export async function financeView(params: { year?: number; scenario: Scenario }) {
  const years = await budgetYears();
  const year = params.year && years.includes(params.year) ? params.year : years[0];
  const driveSource = await prisma.financeDriveSource.findFirst({ where: year ? { year } : {}, orderBy: { year: "desc" } });
  if (!year) return { years, year: null, budget: null, driveSource, driveConfigured: !!serviceAccount() } as const;

  const [budget, opps] = await Promise.all([loadBudget(year), crmOpportunities()]);
  if (!budget) return { years, year: null, budget: null, driveSource, driveConfigured: !!serviceAccount() } as const;
  const lineOverrides = await loadLineOverrides(budget.id);

  const result = computeBudget(budget.input, params.scenario);
  const presets = (Object.keys(PRESET_SCENARIOS) as PresetKey[]).map((key) => ({
    key,
    ...PRESET_SCENARIOS[key],
    result: computeBudget(budget.input, { ...PRESET_SCENARIOS[key].scenario, netOfVat: params.scenario.netOfVat }),
  }));
  const prediction = predict(budget.input, result, opps);
  return {
    years,
    year,
    budget,
    driveSource,
    driveConfigured: !!serviceAccount(),
    result,
    presets,
    prediction,
    points: keyPoints(budget.input, result, prediction, budget.notes),
    checks: dataChecks(budget.input, result, budget.notes, opps, lineOverrides),
    actuals: compareActuals(result, budget.input.actuals),
    budgets: categoryBudgets(budget.input, lineOverrides),
    opps,
  } as const;
}

export type FinanceView = Awaited<ReturnType<typeof financeView>>;
export type LoadedFinanceView = Extract<FinanceView, { budget: NonNullable<unknown> }>;
