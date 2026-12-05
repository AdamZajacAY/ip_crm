import type { ActualKind, ContractForm, CostCategory, Product, ProjectStatus } from "@/lib/finance/dict";
import { COST_CATEGORIES, PRODUCTS, PROJECT_STATUSES } from "@/lib/finance/dict";

/**
 * Model budżetu — ta sama logika co arkusz „Budżet 2027” (model kasowy: przychód =
 * wpływ od klienta w danym miesiącu), liczona od zera z danych wejściowych.
 * Dzięki temu błąd jednej formuły w arkuszu nie psuje sum całego roku.
 *
 * Czysta funkcja: bez bazy i bez dat systemowych — łatwa do sprawdzenia ręcznie.
 */

export const VAT_RATE = 0.23;

// ── Dane wejściowe ───────────────────────────────────────────────────────────

export type BudgetAssumptions = {
  year: number;
  targetMargin: number;
  /** Null = nie wpisano; model liczy wtedy od zera i zgłasza to w kontroli danych */
  openingCash: number | null;
  extraDelayMonths: number;
  subcontractorShare: number;
  employerOnCost: number;
  raisePct: number;
  raiseFromMonth: number;
  bonusPayMonth: number;
  priorBonuses: number;
  priorBonusMonth: number;
};

export type ProjectInput = {
  code: string | null;
  name: string;
  status: ProjectStatus;
  product: Product;
  contractValue: number | null;
  probability: number;
  delayMonths: number;
  /** 12 kwot: styczeń–grudzień */
  payments: number[];
  flags: string[];
};

export type TeamInput = {
  label: string;
  contractForm: ContractForm;
  monthlyPay: number;
  startMonth: number;
  bonusPct: number;
  employerCostMonthly: number | null;
};

export type FixedCostInput = {
  category: CostCategory;
  name: string;
  monthlyAmount: number;
  flags: string[];
};

export type ActualInput = {
  month: number;
  kind: ActualKind;
  category: string | null;
  amount: number;
  description: string | null;
};

export type BudgetInput = {
  assumptions: BudgetAssumptions;
  projects: ProjectInput[];
  team: TeamInput[];
  fixedCosts: FixedCostInput[];
  actuals: ActualInput[];
};

export const DEFAULT_ASSUMPTIONS: Omit<BudgetAssumptions, "year"> = {
  targetMargin: 0.15,
  openingCash: null,
  extraDelayMonths: 0,
  subcontractorShare: 0.15,
  employerOnCost: 0.22,
  raisePct: 0,
  raiseFromMonth: 1,
  bonusPayMonth: 12,
  priorBonuses: 0,
  priorBonusMonth: 3,
};

/** Uwagi z importu arkusza — zapisane przy budżecie, pokazywane w „Kontroli danych”. */
export type ImportIssue = {
  severity: "BLAD" | "UWAGA" | "INFO";
  area: string;
  title: string;
  detail: string;
};

export type ImportNotes = {
  fileName: string;
  /** Komórki z błędem formuły (#NUM!, #REF!…) — pierwsze 40 */
  errorCells: { ref: string; value: string }[];
  errorCount: number;
  issues: ImportIssue[];
  /** Sumy roczne policzone przez sam arkusz (null = błąd albo brak w pliku) — do uzgodnienia */
  sheetTotals: {
    revenue: number | null;
    costs: number | null;
    profit: number | null;
    plan: number | null;
    cashEnd: number | null;
  } | null;
};

// ── Scenariusz ───────────────────────────────────────────────────────────────

export type Scenario = {
  /** Dodatkowe opóźnienie wszystkich płatności (ponad założenie budżetu), miesiące */
  extraDelay: number;
  /** Mnożnik prawdopodobieństwa projektów „Nowy” (1 = bez zmian) */
  newFactor: number;
  /** Projekty „Nowy” liczone jak podpisane (p = 100%) */
  newCertain: boolean;
  /** Kwoty oznaczone jako liczone z VAT dzielone przez 1,23 */
  netOfVat: boolean;
};

export const BASE_SCENARIO: Scenario = { extraDelay: 0, newFactor: 1, newCertain: false, netOfVat: false };

export const PRESET_SCENARIOS = {
  BAZOWY: { label: "Bazowy", hint: "Dane z budżetu bez zmian", short: "dane z budżetu", scenario: BASE_SCENARIO },
  OSTROZNY: {
    label: "Ostrożny",
    hint: "Płatności +2 miesiące, nowe projekty z połową prawdopodobieństwa",
    short: "płatności +2 mies., nowe × ½",
    scenario: { extraDelay: 2, newFactor: 0.5, newCertain: false, netOfVat: false },
  },
  OPTYMISTYCZNY: {
    label: "Optymistyczny",
    hint: "Wszystkie nowe projekty z planem płatności podpisane",
    short: "nowe projekty pewne",
    scenario: { extraDelay: 0, newFactor: 1, newCertain: true, netOfVat: false },
  },
} as const satisfies Record<string, { label: string; hint: string; short: string; scenario: Scenario }>;

export type PresetKey = keyof typeof PRESET_SCENARIOS;

// ── Wynik ────────────────────────────────────────────────────────────────────

export type MonthRow = {
  month: number;
  revenue: number;
  subcontractors: number;
  payroll: number;
  bonusAccrual: number;
  fixed: number;
  costs: number;
  profit: number;
  margin: number | null;
  /** Wypłata premii w gotówce w tym miesiącu */
  bonusCash: number;
  /** Wydatki gotówkowe: podwykonawcy + wynagrodzenia + koszty stałe + wypłacone premie */
  cashOut: number;
  /** Saldo gotówki na koniec miesiąca */
  cash: number;
};

export type ProjectResult = {
  index: number;
  project: ProjectInput;
  probability: number;
  delay: number;
  /** Suma planu wg umów w roku (bez prawdopodobieństwa) */
  plan: number;
  /** Plan × prawdopodobieństwo */
  weightedPlan: number;
  expected: number[];
  expectedTotal: number;
  /** Co wypada za grudzień przez opóźnienie */
  movedNextYear: number;
  /** Udział w przychodach roku */
  share: number;
  contractValue: number | null;
  scheduled: boolean;
};

export type Bucket = { count: number; plan: number; expected: number };

export type MemberResult = {
  member: TeamInput;
  employerCost: number;
  /** true = koszt wpisany w arkuszu, false = policzony z narzutu */
  costEntered: boolean;
  annualCost: number;
  bonus: number;
};

export type BudgetResult = {
  year: number;
  scenario: Scenario;
  months: MonthRow[];
  totals: {
    revenue: number;
    subcontractors: number;
    payroll: number;
    bonusAccrual: number;
    fixed: number;
    costs: number;
    profit: number;
    margin: number | null;
    bonusCash: number;
    plan: number;
    weightedPlan: number;
    movedNextYear: number;
  };
  cash: {
    opening: number;
    openingKnown: boolean;
    end: number;
    min: number;
    minMonth: number;
    negativeMonths: number;
    firstNegativeMonth: number | null;
  };
  target: {
    margin: number;
    /** Przychody potrzebne, żeby osiągnąć docelową marżę przy tych kosztach */
    requiredRevenue: number;
    gap: number;
  };
  projects: ProjectResult[];
  byStatus: Record<ProjectStatus, Bucket>;
  byProduct: Record<Product, Bucket>;
  team: {
    members: MemberResult[];
    headcountStart: number;
    headcountEnd: number;
    annualBonus: number;
  };
  fixedByCategory: Record<CostCategory, number>;
  /** Projekty z wartością umowy, ale bez planu płatności w roku — pipeline poza prognozą */
  unscheduled: { count: number; value: number; weightedValue: number };
};

const MONTH_INDEXES = Array.from({ length: 12 }, (_, i) => i + 1);

/** Narzut pracodawcy dotyczy umowy o pracę (także łączonej z UoD); B2B i samo UoD — bez narzutu, jak w arkuszu. */
export function hasEmployerOnCost(form: ContractForm): boolean {
  return form === "UOP" || form === "UOP_UOD";
}

function onCostFor(form: ContractForm, onCost: number): number {
  return hasEmployerOnCost(form) ? onCost : 0;
}

/** Narzut na premię — jak w arkuszu: tylko czysta umowa o pracę. */
function bonusOnCostFor(form: ContractForm, onCost: number): number {
  return form === "UOP" ? onCost : 0;
}

export function memberEmployerCost(m: TeamInput, onCost: number): number {
  return m.employerCostMonthly ?? m.monthlyPay * (1 + onCostFor(m.contractForm, onCost));
}

function netAmount(value: number, flags: string[], scenario: Scenario): number {
  return scenario.netOfVat && flags.includes("VAT") ? value / (1 + VAT_RATE) : value;
}

function sum(values: number[]): number {
  return values.reduce((s, v) => s + v, 0);
}

export function computeBudget(input: BudgetInput, scenario: Scenario = BASE_SCENARIO): BudgetResult {
  const a = input.assumptions;

  // ── Wpływy z projektów ──
  const projects: ProjectResult[] = input.projects.map((p, index) => {
    let probability = p.probability;
    if (p.status === "NOWY") probability = scenario.newCertain ? 1 : Math.min(1, probability * scenario.newFactor);
    const delay = Math.max(0, Math.round(p.delayMonths + a.extraDelayMonths + scenario.extraDelay));
    const payments = p.payments.map((v) => netAmount(v, p.flags, scenario));
    const expected = MONTH_INDEXES.map((m) => (m - delay >= 1 ? (payments[m - delay - 1] ?? 0) * probability : 0));
    const plan = sum(payments);
    const expectedTotal = sum(expected);
    return {
      index,
      project: p,
      probability,
      delay,
      plan,
      weightedPlan: plan * probability,
      expected,
      expectedTotal,
      movedNextYear: plan * probability - expectedTotal,
      share: 0,
      contractValue: p.contractValue === null ? null : netAmount(p.contractValue, p.flags, scenario),
      scheduled: plan > 0,
    };
  });

  const revenueByMonth = MONTH_INDEXES.map((m) => sum(projects.map((p) => p.expected[m - 1])));
  const revenueTotal = sum(revenueByMonth);
  for (const p of projects) p.share = revenueTotal > 0 ? p.expectedTotal / revenueTotal : 0;

  // ── Zespół ──
  const members: MemberResult[] = input.team.map((m) => {
    const employerCost = memberEmployerCost(m, a.employerOnCost);
    const start = Math.max(1, m.startMonth);
    const annualCost = sum(
      MONTH_INDEXES.map((mo) => (mo >= start ? employerCost * (mo >= a.raiseFromMonth ? 1 + a.raisePct : 1) : 0)),
    );
    const bonus =
      m.monthlyPay * (1 + a.raisePct) * (13 - start) * m.bonusPct * (1 + bonusOnCostFor(m.contractForm, a.employerOnCost));
    return { member: m, employerCost, costEntered: m.employerCostMonthly !== null, annualCost, bonus };
  });
  const annualBonus = sum(members.map((m) => m.bonus));

  // ── Koszty stałe ──
  const fixedByCategory = Object.fromEntries(COST_CATEGORIES.map((c) => [c, 0])) as Record<CostCategory, number>;
  for (const f of input.fixedCosts) fixedByCategory[f.category] += netAmount(f.monthlyAmount, f.flags, scenario);
  const fixedMonthly = sum(Object.values(fixedByCategory));

  // ── Miesiące ──
  const opening = a.openingCash ?? 0;
  let cash = opening;
  const months: MonthRow[] = MONTH_INDEXES.map((m) => {
    const revenue = revenueByMonth[m - 1];
    const subcontractors = revenue * a.subcontractorShare;
    const payroll = sum(
      members.map((x) => (m >= Math.max(1, x.member.startMonth) ? x.employerCost : 0)),
    ) * (m >= a.raiseFromMonth ? 1 + a.raisePct : 1);
    const bonusAccrual = annualBonus / 12;
    const fixed = fixedMonthly;
    const costs = subcontractors + payroll + bonusAccrual + fixed;
    const profit = revenue - costs;
    const bonusCash = (m === a.bonusPayMonth ? annualBonus : 0) + (m === a.priorBonusMonth ? a.priorBonuses : 0);
    const cashOut = subcontractors + payroll + fixed + bonusCash;
    cash += revenue - cashOut;
    return {
      month: m,
      revenue,
      subcontractors,
      payroll,
      bonusAccrual,
      fixed,
      costs,
      profit,
      margin: revenue > 0 ? profit / revenue : null,
      bonusCash,
      cashOut,
      cash,
    };
  });

  const totals = {
    revenue: revenueTotal,
    subcontractors: sum(months.map((m) => m.subcontractors)),
    payroll: sum(months.map((m) => m.payroll)),
    bonusAccrual: sum(months.map((m) => m.bonusAccrual)),
    fixed: sum(months.map((m) => m.fixed)),
    costs: sum(months.map((m) => m.costs)),
    profit: 0,
    margin: null as number | null,
    bonusCash: sum(months.map((m) => m.bonusCash)),
    plan: sum(projects.map((p) => p.plan)),
    weightedPlan: sum(projects.map((p) => p.weightedPlan)),
    movedNextYear: sum(projects.map((p) => p.movedNextYear)),
  };
  totals.profit = totals.revenue - totals.costs;
  totals.margin = totals.revenue > 0 ? totals.profit / totals.revenue : null;

  let min = months[0].cash;
  let minMonth = 1;
  for (const row of months) {
    if (row.cash < min) {
      min = row.cash;
      minMonth = row.month;
    }
  }
  const firstNegative = months.find((r) => r.cash < 0);

  // Przychody potrzebne do celu: koszty niezależne od przychodu / (1 − podwykonawcy − marża).
  const fixedPart = totals.payroll + totals.bonusAccrual + totals.fixed;
  const denominator = 1 - a.subcontractorShare - a.targetMargin;
  const requiredRevenue = denominator > 0 ? fixedPart / denominator : Number.POSITIVE_INFINITY;

  const byStatus = Object.fromEntries(PROJECT_STATUSES.map((s) => [s, { count: 0, plan: 0, expected: 0 }])) as Record<
    ProjectStatus,
    Bucket
  >;
  const byProduct = Object.fromEntries(PRODUCTS.map((s) => [s, { count: 0, plan: 0, expected: 0 }])) as Record<Product, Bucket>;
  for (const p of projects) {
    for (const bucket of [byStatus[p.project.status], byProduct[p.project.product]]) {
      bucket.count += 1;
      bucket.plan += p.plan;
      bucket.expected += p.expectedTotal;
    }
  }

  const unscheduledProjects = projects.filter((p) => !p.scheduled && (p.contractValue ?? 0) > 0 && p.project.status !== "ZREALIZOWANY");

  return {
    year: a.year,
    scenario,
    months,
    totals,
    cash: {
      opening,
      openingKnown: a.openingCash !== null,
      end: months[11].cash,
      min,
      minMonth,
      negativeMonths: months.filter((r) => r.cash < 0).length,
      firstNegativeMonth: firstNegative ? firstNegative.month : null,
    },
    target: {
      margin: a.targetMargin,
      requiredRevenue,
      gap: Math.max(0, requiredRevenue - totals.revenue),
    },
    projects,
    byStatus,
    byProduct,
    team: {
      members,
      headcountStart: input.team.filter((m) => m.monthlyPay > 0 && Math.max(1, m.startMonth) <= 1).length,
      headcountEnd: input.team.filter((m) => m.monthlyPay > 0).length,
      annualBonus,
    },
    fixedByCategory,
    unscheduled: {
      count: unscheduledProjects.length,
      value: sum(unscheduledProjects.map((p) => p.contractValue ?? 0)),
      weightedValue: sum(unscheduledProjects.map((p) => (p.contractValue ?? 0) * p.probability)),
    },
  };
}

// ── Wykonanie wobec planu ────────────────────────────────────────────────────

export type ActualsComparison = {
  /** Ostatni miesiąc, w którym jest jakikolwiek wpis wykonania */
  lastMonth: number;
  rows: { month: number; planIn: number; actualIn: number | null; planOut: number; actualOut: number | null }[];
  ytd: { planIn: number; actualIn: number; planOut: number; actualOut: number };
  /** Saldo na koniec roku: wykonanie do ostatniego miesiąca + plan na resztę roku */
  projectedCashEnd: number;
};

export function compareActuals(result: BudgetResult, actuals: ActualInput[]): ActualsComparison | null {
  if (actuals.length === 0) return null;
  const lastMonth = Math.max(...actuals.map((x) => x.month));
  const rows = result.months.map((m) => {
    const inMonth = actuals.filter((x) => x.month === m.month);
    const has = m.month <= lastMonth;
    return {
      month: m.month,
      planIn: m.revenue,
      planOut: m.cashOut,
      actualIn: has ? sum(inMonth.filter((x) => x.kind === "WPLYW").map((x) => x.amount)) : null,
      actualOut: has ? sum(inMonth.filter((x) => x.kind === "WYDATEK").map((x) => x.amount)) : null,
    };
  });
  const done = rows.filter((r) => r.month <= lastMonth);
  const ytd = {
    planIn: sum(done.map((r) => r.planIn)),
    actualIn: sum(done.map((r) => r.actualIn ?? 0)),
    planOut: sum(done.map((r) => r.planOut)),
    actualOut: sum(done.map((r) => r.actualOut ?? 0)),
  };
  const rest = rows.filter((r) => r.month > lastMonth);
  const projectedCashEnd =
    result.cash.opening + ytd.actualIn - ytd.actualOut + sum(rest.map((r) => r.planIn - r.planOut));
  return { lastMonth, rows, ytd, projectedCashEnd };
}

// ── Scenariusz z adresu strony ───────────────────────────────────────────────

/** Parametry strony → scenariusz. Nieznane wartości wracają do bazowych. */
export function scenarioFromParams(params: Record<string, string | string[] | undefined>): {
  scenario: Scenario;
  preset: PresetKey | null;
} {
  const get = (k: string) => {
    const v = params[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const presetParam = get("scenariusz")?.toUpperCase();
  const base: Scenario =
    presetParam && presetParam in PRESET_SCENARIOS
      ? { ...PRESET_SCENARIOS[presetParam as PresetKey].scenario }
      : { ...BASE_SCENARIO };
  const delay = Number(get("opoznienie"));
  if (Number.isInteger(delay) && delay >= 0 && delay <= 6) base.extraDelay = delay;
  const nowe = get("nowe");
  if (nowe === "pewne") {
    base.newCertain = true;
  } else if (nowe !== undefined && /^\d{1,3}$/.test(nowe)) {
    base.newCertain = false;
    base.newFactor = Math.min(Number(nowe), 100) / 100;
  }
  if (get("netto") === "1") base.netOfVat = true;

  const preset =
    (Object.keys(PRESET_SCENARIOS) as PresetKey[]).find((k) => sameScenario(PRESET_SCENARIOS[k].scenario, base)) ?? null;
  return { scenario: base, preset };
}

export function sameScenario(a: Scenario, b: Scenario): boolean {
  return a.extraDelay === b.extraDelay && a.newFactor === b.newFactor && a.newCertain === b.newCertain && a.netOfVat === b.netOfVat;
}

/** Scenariusz → parametry adresu (tylko to, co różni się od bazowego). */
export function scenarioToQuery(s: Scenario): Record<string, string> {
  const q: Record<string, string> = {};
  if (s.extraDelay) q.opoznienie = String(s.extraDelay);
  if (s.newCertain) q.nowe = "pewne";
  else if (s.newFactor !== 1) q.nowe = String(Math.round(s.newFactor * 100));
  if (s.netOfVat) q.netto = "1";
  return q;
}
