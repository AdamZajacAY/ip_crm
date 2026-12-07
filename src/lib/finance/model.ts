import type { ActualKind, ContractForm, CostCategory, Product, ProjectStatus } from "@/lib/finance/dict";
import { COST_CATEGORIES, PRODUCTS, PROJECT_STATUSES } from "@/lib/finance/dict";

/**
 * Model budżetu liczony od zera z danych wejściowych arkusza „Budżet 2027”, więc błąd
 * jednej formuły w arkuszu nie psuje sum roku. Przychód = wpływ od klienta w danym
 * miesiącu (zafakturowany etap). Wynik w układzie rachunku wyników: marża na projektach
 * → EBITDA → EBIT → wynik przed opodatkowaniem → wynik netto, wszystko w kwotach netto.
 * Poprawki wobec logiki arkusza opisuje typ `Fixes`; `SHEET_LOGIC` liczy dokładnie jak arkusz.
 *
 * Czysta funkcja: bez bazy i bez dat systemowych — łatwa do sprawdzenia ręcznie.
 */

export const VAT_RATE = 0.23;
/** Samochód osobowy w użytku mieszanym: odliczenie połowy VAT (art. 86a ustawy o VAT). */
export const CAR_VAT_DEDUCTIBLE = 0.5;
/** Stawka CIT małego podatnika — przyjmowana, dopóki zarząd nie wpisze innej. */
export const DEFAULT_CIT_RATE = 0.09;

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
  /** Amortyzacja roczna. Null = nie wpisano (EBIT liczony jak EBITDA, zgłaszane w kontroli) */
  depreciationAnnual: number | null;
  /** Odsetki od kredytów rocznie. Null = nie wpisano (ostrożnie: całe raty jako koszt finansowy) */
  loanInterestAnnual: number | null;
  /** Stawka CIT. Null = nie wpisano (przyjęte 9%) */
  citRate: number | null;
};

/** Założenia do wyniku, których arkusz zwykle nie ma — import nie kasuje ich, gdy w pliku brak wierszy. */
export const RESULT_ASSUMPTIONS = ["depreciationAnnual", "loanInterestAnnual", "citRate"] as const;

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
  depreciationAnnual: null,
  loanInterestAnnual: null,
  citRate: null,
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
};

export const BASE_SCENARIO: Scenario = { extraDelay: 0, newFactor: 1, newCertain: false };

export const PRESET_SCENARIOS = {
  BAZOWY: { label: "Bazowy", hint: "Dane z budżetu bez zmian", short: "dane z budżetu", scenario: BASE_SCENARIO },
  OSTROZNY: {
    label: "Ostrożny",
    hint: "Płatności +2 miesiące, nowe projekty z połową prawdopodobieństwa",
    short: "płatności +2 mies., nowe × ½",
    scenario: { extraDelay: 2, newFactor: 0.5, newCertain: false },
  },
  OPTYMISTYCZNY: {
    label: "Optymistyczny",
    hint: "Wszystkie nowe projekty z planem płatności podpisane",
    short: "nowe projekty pewne",
    scenario: { extraDelay: 0, newFactor: 1, newCertain: true },
  },
} as const satisfies Record<string, { label: string; hint: string; short: string; scenario: Scenario }>;

export type PresetKey = keyof typeof PRESET_SCENARIOS;

// ── Wynik ────────────────────────────────────────────────────────────────────

export type MonthRow = {
  month: number;
  /** Przychody netto: wpływ od klienta w miesiącu (model kasowy) */
  revenue: number;
  subcontractors: number;
  payroll: number;
  bonusAccrual: number;
  /** Koszty operacyjne (koszty stałe bez rat kredytów; w logice arkusza — z ratami) */
  fixed: number;
  depreciation: number;
  /** Przychody − podwykonawcy − wynagrodzenia − premie − koszty operacyjne */
  ebitda: number;
  /** EBITDA − amortyzacja */
  ebit: number;
  /** Odsetki od kredytów (koszt finansowy) */
  interest: number;
  /** EBIT − odsetki */
  ebt: number;
  /** Podatek dochodowy: zaliczki od dochodu narastająco, w grudniu wyrównanie do podatku rocznego */
  tax: number;
  /** Wszystkie koszty wyniku bez podatku: podwykonawcy, zespół, koszty operacyjne, amortyzacja, odsetki */
  costs: number;
  /** Wynik netto (po podatku) */
  profit: number;
  margin: number | null;
  /** Wypłata premii w gotówce w tym miesiącu */
  bonusCash: number;
  /** Raty kredytów (kapitał + odsetki) — wydatek finansowy */
  loanService: number;
  /** Zaliczka CIT zapłacona w tym miesiącu (za poprzedni miesiąc) */
  taxCash: number;
  /** Przepływy operacyjne: wpływy − wydatki operacyjne (z premiami i CIT) */
  cfo: number;
  /** Wszystkie wydatki gotówkowe: operacyjne + raty kredytów */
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

/**
 * Poprawki wobec logiki arkusza. Każda osobno — dzięki temu CRM pokazuje „most”
 * od wyniku arkusza do wyniku CRM i wiadomo, ile zmienia każda z nich.
 */
export type Fixes = {
  /** Przychody oznaczone „VAT” (×1,23 w arkuszu) liczone netto */
  vatRevenue: boolean;
  /** Koszty oznaczone „VAT” liczone netto; przy samochodach połowa VAT zostaje kosztem */
  vatCosts: boolean;
  /** Premia = % rocznego kosztu wynagrodzenia (z narzutem, podwyżka od jej miesiąca) */
  bonus: boolean;
  /** Raty kredytów poza kosztami operacyjnymi; w wyniku tylko odsetki, kapitał tylko w gotówce */
  loans: boolean;
  /** Amortyzacja z założeń (EBIT = EBITDA − amortyzacja) */
  depreciation: boolean;
  /** Podatek dochodowy (CIT) od dodatniego wyniku przed opodatkowaniem */
  tax: boolean;
};

/** Wynik CRM: wszystkie poprawki. */
export const ALL_FIXES: Fixes = { vatRevenue: true, vatCosts: true, bonus: true, loans: true, depreciation: true, tax: true };
/** Dokładnie tak, jak liczy arkusz — tylko do uzgodnienia sum z plikiem źródłowym. */
export const SHEET_LOGIC: Fixes = { vatRevenue: false, vatCosts: false, bonus: false, loans: false, depreciation: false, tax: false };

/** Kolejność poprawek w moście „wynik arkusza → wynik CRM”. */
export const FIX_ORDER: readonly (keyof Fixes)[] = ["vatRevenue", "vatCosts", "bonus", "loans", "depreciation", "tax"];

export type BudgetResult = {
  year: number;
  scenario: Scenario;
  fixes: Fixes;
  months: MonthRow[];
  totals: {
    revenue: number;
    subcontractors: number;
    payroll: number;
    bonusAccrual: number;
    fixed: number;
    depreciation: number;
    ebitda: number;
    ebit: number;
    interest: number;
    ebt: number;
    tax: number;
    costs: number;
    /** Wynik netto */
    profit: number;
    /** Marża netto */
    margin: number | null;
    /** Marża na projektach: (przychody − podwykonawcy) / przychody */
    grossMargin: number | null;
    ebitdaMargin: number | null;
    ebitMargin: number | null;
    bonusCash: number;
    loanService: number;
    taxCash: number;
    cfo: number;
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
    /** Docelowa marża EBIT */
    margin: number;
    /** Przychody, przy których marża EBIT osiąga cel */
    requiredRevenue: number;
    gap: number;
    /** Próg rentowności: przychody, przy których EBIT = 0 */
    breakEvenRevenue: number;
  };
  /** Co z założeń do wyniku jest wpisane, a co przyjęte */
  basis: {
    citRate: number;
    citDefault: boolean;
    interestEntered: boolean;
    depreciationEntered: boolean;
  };
  projects: ProjectResult[];
  byStatus: Record<ProjectStatus, Bucket>;
  byProduct: Record<Product, Bucket>;
  team: {
    members: MemberResult[];
    headcountStart: number;
    headcountEnd: number;
    /** Etaty średnio w roku: osoby × miesiące pracy / 12 */
    fte: number;
    annualBonus: number;
  };
  /** Miesięcznie, po poprawkach VAT; KREDYTY = raty (gotówka), nie koszt */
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

/** Narzut na premię w logice arkusza: tylko czysta umowa o pracę. */
function bonusOnCostFor(form: ContractForm, onCost: number): number {
  return form === "UOP" ? onCost : 0;
}

export function memberEmployerCost(m: TeamInput, onCost: number): number {
  return m.employerCostMonthly ?? m.monthlyPay * (1 + onCostFor(m.contractForm, onCost));
}

/** Kwota z arkusza oznaczona „VAT” (pomnożona przez 1,23) → netto. */
function netOfVat(value: number, flags: string[], apply: boolean): number {
  return apply && flags.includes("VAT") ? value / (1 + VAT_RATE) : value;
}

/**
 * Koszt stały w wyniku, miesięcznie. Kwota z VAT → netto (firma odlicza VAT); przy samochodach
 * osobowych w użytku mieszanym odliczenie to 50%, więc druga połowa VAT zostaje kosztem.
 */
export function fixedCostAmount(f: FixedCostInput, vatCosts = true): number {
  if (!vatCosts || !f.flags.includes("VAT")) return f.monthlyAmount;
  const net = f.monthlyAmount / (1 + VAT_RATE);
  return f.category === "SAMOCHODY" ? net * (1 + VAT_RATE * (1 - CAR_VAT_DEDUCTIBLE)) : net;
}

function sum(values: number[]): number {
  return values.reduce((s, v) => s + v, 0);
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null);

export function computeBudget(input: BudgetInput, scenario: Scenario = BASE_SCENARIO, fixes: Fixes = ALL_FIXES): BudgetResult {
  const a = input.assumptions;

  // ── Wpływy z projektów ──
  const projects: ProjectResult[] = input.projects.map((p, index) => {
    let probability = p.probability;
    if (p.status === "NOWY") probability = scenario.newCertain ? 1 : Math.min(1, probability * scenario.newFactor);
    const delay = Math.max(0, Math.round(p.delayMonths + a.extraDelayMonths + scenario.extraDelay));
    const payments = p.payments.map((v) => netOfVat(v, p.flags, fixes.vatRevenue));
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
      contractValue: p.contractValue === null ? null : netOfVat(p.contractValue, p.flags, fixes.vatRevenue),
      scheduled: plan > 0,
    };
  });

  const revenueByMonth = MONTH_INDEXES.map((m) => sum(projects.map((p) => p.expected[m - 1])));
  const revenueTotal = sum(revenueByMonth);
  for (const p of projects) p.share = revenueTotal > 0 ? p.expectedTotal / revenueTotal : 0;

  // ── Zespół ──
  const raise = (month: number) => (month >= a.raiseFromMonth ? 1 + a.raisePct : 1);
  const members: MemberResult[] = input.team.map((m) => {
    const employerCost = memberEmployerCost(m, a.employerOnCost);
    const start = Math.max(1, m.startMonth);
    const annualCost = sum(MONTH_INDEXES.map((mo) => (mo >= start ? employerCost * raise(mo) : 0)));
    const bonus = fixes.bonus
      ? annualCost * m.bonusPct
      : m.monthlyPay * (1 + a.raisePct) * (13 - start) * m.bonusPct * (1 + bonusOnCostFor(m.contractForm, a.employerOnCost));
    return { member: m, employerCost, costEntered: m.employerCostMonthly !== null, annualCost, bonus };
  });
  const annualBonus = sum(members.map((m) => m.bonus));

  // ── Koszty stałe, kredyty, amortyzacja, podatek ──
  const fixedByCategory = Object.fromEntries(COST_CATEGORIES.map((c) => [c, 0])) as Record<CostCategory, number>;
  for (const f of input.fixedCosts) fixedByCategory[f.category] += fixedCostAmount(f, fixes.vatCosts);
  const allFixed = sum(Object.values(fixedByCategory));
  const loanService = fixes.loans ? fixedByCategory.KREDYTY : 0;
  const opex = allFixed - loanService;
  // Odsetki nieznane → ostrożnie całe raty (nieznane to nie zero).
  const interest = fixes.loans ? (a.loanInterestAnnual !== null ? a.loanInterestAnnual / 12 : loanService) : 0;
  const depreciation = fixes.depreciation ? (a.depreciationAnnual ?? 0) / 12 : 0;
  const citRate = fixes.tax ? (a.citRate ?? DEFAULT_CIT_RATE) : 0;

  // ── Rachunek wyników miesiąc po miesiącu ──
  const pl = MONTH_INDEXES.map((m) => {
    const revenue = revenueByMonth[m - 1];
    const subcontractors = revenue * a.subcontractorShare;
    const payroll = sum(members.map((x) => (m >= Math.max(1, x.member.startMonth) ? x.employerCost : 0))) * raise(m);
    const bonusAccrual = annualBonus / 12;
    const ebitda = revenue - subcontractors - payroll - bonusAccrual - opex;
    const ebit = ebitda - depreciation;
    return { m, revenue, subcontractors, payroll, bonusAccrual, ebitda, ebit, ebt: ebit - interest };
  });

  // CIT: zaliczki od dochodu narastająco (bez zwrotu w trakcie roku), w grudniu wyrównanie do podatku rocznego.
  const ebtYear = sum(pl.map((x) => x.ebt));
  const taxYear = citRate * Math.max(0, ebtYear);
  const taxes: number[] = [];
  let cumulative = 0;
  let taxSoFar = 0;
  for (const x of pl) {
    cumulative += x.ebt;
    const due = x.m < 12 ? Math.max(0, citRate * Math.max(0, cumulative) - taxSoFar) : taxYear - taxSoFar;
    taxes.push(due);
    taxSoFar += due;
  }

  // ── Gotówka ──
  const opening = a.openingCash ?? 0;
  let cash = opening;
  const months: MonthRow[] = pl.map((x, i) => {
    const tax = taxes[i];
    const costs = x.subcontractors + x.payroll + x.bonusAccrual + opex + depreciation + interest;
    const profit = x.ebt - tax;
    const bonusCash = (x.m === a.bonusPayMonth ? annualBonus : 0) + (x.m === a.priorBonusMonth ? a.priorBonuses : 0);
    // Zaliczkę płaci się do 20. dnia następnego miesiąca; grudniowa i rozliczenie roczne — w kolejnym roku.
    const taxCash = i > 0 ? Math.max(0, taxes[i - 1]) : 0;
    const operatingOut = x.subcontractors + x.payroll + opex + bonusCash + taxCash;
    const cfo = x.revenue - operatingOut;
    const cashOut = operatingOut + loanService;
    cash += x.revenue - cashOut;
    return {
      month: x.m,
      revenue: x.revenue,
      subcontractors: x.subcontractors,
      payroll: x.payroll,
      bonusAccrual: x.bonusAccrual,
      fixed: opex,
      depreciation,
      ebitda: x.ebitda,
      ebit: x.ebit,
      interest,
      ebt: x.ebt,
      tax,
      costs,
      profit,
      margin: ratio(profit, x.revenue),
      bonusCash,
      loanService,
      taxCash,
      cfo,
      cashOut,
      cash,
    };
  });

  const total = (key: keyof MonthRow) => sum(months.map((m) => m[key] as number));
  const totals = {
    revenue: revenueTotal,
    subcontractors: total("subcontractors"),
    payroll: total("payroll"),
    bonusAccrual: total("bonusAccrual"),
    fixed: total("fixed"),
    depreciation: total("depreciation"),
    ebitda: total("ebitda"),
    ebit: total("ebit"),
    interest: total("interest"),
    ebt: total("ebt"),
    tax: total("tax"),
    costs: total("costs"),
    profit: total("profit"),
    margin: null as number | null,
    grossMargin: ratio(revenueTotal - total("subcontractors"), revenueTotal),
    ebitdaMargin: null as number | null,
    ebitMargin: null as number | null,
    bonusCash: total("bonusCash"),
    loanService: total("loanService"),
    taxCash: total("taxCash"),
    cfo: total("cfo"),
    plan: sum(projects.map((p) => p.plan)),
    weightedPlan: sum(projects.map((p) => p.weightedPlan)),
    movedNextYear: sum(projects.map((p) => p.movedNextYear)),
  };
  totals.margin = ratio(totals.profit, totals.revenue);
  totals.ebitdaMargin = ratio(totals.ebitda, totals.revenue);
  totals.ebitMargin = ratio(totals.ebit, totals.revenue);

  let min = months[0].cash;
  let minMonth = 1;
  for (const row of months) {
    if (row.cash < min) {
      min = row.cash;
      minMonth = row.month;
    }
  }
  const firstNegative = months.find((r) => r.cash < 0);

  // Koszty niezależne od przychodu (zespół, koszty operacyjne, amortyzacja). Cel i próg liczone na EBIT.
  const fixedPart = totals.payroll + totals.bonusAccrual + totals.fixed + totals.depreciation;
  const denominator = 1 - a.subcontractorShare - a.targetMargin;
  const requiredRevenue = denominator > 0 ? fixedPart / denominator : Number.POSITIVE_INFINITY;
  const breakEvenRevenue = a.subcontractorShare < 1 ? fixedPart / (1 - a.subcontractorShare) : Number.POSITIVE_INFINITY;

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
  const paid = input.team.filter((m) => m.monthlyPay > 0);

  return {
    year: a.year,
    scenario,
    fixes,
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
      breakEvenRevenue,
    },
    basis: {
      citRate,
      citDefault: a.citRate === null,
      interestEntered: a.loanInterestAnnual !== null,
      depreciationEntered: a.depreciationAnnual !== null,
    },
    projects,
    byStatus,
    byProduct,
    team: {
      members,
      headcountStart: paid.filter((m) => Math.max(1, m.startMonth) <= 1).length,
      headcountEnd: paid.length,
      fte: sum(paid.map((m) => (13 - Math.min(12, Math.max(1, m.startMonth))) / 12)),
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

// ── Most: wynik arkusza → wynik CRM ──────────────────────────────────────────

export type BridgeStep = { key: keyof Fixes; delta: number };

/** Poprawki dokładane po kolei: suma kroków = wynik CRM − wynik arkusza (co do złotówki). */
export function profitBridge(input: BudgetInput, scenario: Scenario = BASE_SCENARIO): { sheet: number; steps: BridgeStep[]; crm: number } {
  let fixes: Fixes = { ...SHEET_LOGIC };
  let previous = computeBudget(input, scenario, fixes).totals.profit;
  const sheet = previous;
  const steps: BridgeStep[] = [];
  for (const key of FIX_ORDER) {
    fixes = { ...fixes, [key]: true };
    const next = computeBudget(input, scenario, fixes).totals.profit;
    steps.push({ key, delta: next - previous });
    previous = next;
  }
  return { sheet, steps, crm: previous };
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

  const preset =
    (Object.keys(PRESET_SCENARIOS) as PresetKey[]).find((k) => sameScenario(PRESET_SCENARIOS[k].scenario, base)) ?? null;
  return { scenario: base, preset };
}

export function sameScenario(a: Scenario, b: Scenario): boolean {
  return a.extraDelay === b.extraDelay && a.newFactor === b.newFactor && a.newCertain === b.newCertain;
}

/** Scenariusz → parametry adresu (tylko to, co różni się od bazowego). */
export function scenarioToQuery(s: Scenario): Record<string, string> {
  const q: Record<string, string> = {};
  if (s.extraDelay) q.opoznienie = String(s.extraDelay);
  if (s.newCertain) q.nowe = "pewne";
  else if (s.newFactor !== 1) q.nowe = String(Math.round(s.newFactor * 100));
  return q;
}
