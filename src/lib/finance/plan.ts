import type { BudgetInput, BudgetResult, ProjectInput } from "@/lib/finance/model";
import { BASE_SCENARIO, computeBudget } from "@/lib/finance/model";

/**
 * Plan dojścia do docelowej marży EBIT w całym roku. Liczony z budżetu, nie wpisywany:
 * dźwignie kosztowe zmieniają wejście modelu, a brakującą sprzedaż dobiera się jako nowe
 * umowy z typowym harmonogramem płatności. Model jest liniowy względem wartości nowych umów
 * (przychód i podwykonawcy rosną proporcjonalnie, reszta kosztów stoi), więc wartość potrzebną
 * do celu wyznacza się dokładnie z dwóch przeliczeń modelu.
 */

export type PlanLevers = {
  /** Podwyżka honorariów w nowych umowach (0,1 = +10%) */
  priceUp: number;
  /** Zaliczka przy podpisaniu umowy, udział wartości */
  advance: number;
  /** Premie tylko z nadwyżki ponad cel — w planie kosztów 0 zł */
  bonusFromSurplus: boolean;
  /** Podwyżki wynagrodzeń z budżetu wstrzymane w roku planu */
  holdRaises: boolean;
  /** Obniżka kosztów operacyjnych (bez rat kredytów), 0,1 = −10% */
  opexCut: number;
  /** Średnia wartość nowej umowy netto przed podwyżką honorariów; null = mediana z budżetu */
  avgContract: number | null;
};

export const PLAN_PRESETS = {
  SPRZEDAZ: {
    label: "Tylko sprzedaż",
    hint: "Koszty jak w budżecie — cały cel z nowych umów",
    levers: { priceUp: 0, advance: 0.1, bonusFromSurplus: false, holdRaises: false, opexCut: 0, avgContract: null },
  },
  ZROWNOWAZONY: {
    label: "Sprzedaż i dyscyplina kosztów",
    hint: "Honoraria +10%, zaliczka 20%, premie z nadwyżki, podwyżki wstrzymane, koszty operacyjne −10%",
    levers: { priceUp: 0.1, advance: 0.2, bonusFromSurplus: true, holdRaises: true, opexCut: 0.1, avgContract: null },
  },
} as const satisfies Record<string, { label: string; hint: string; levers: PlanLevers }>;

export type PlanPresetKey = keyof typeof PLAN_PRESETS;
export const RECOMMENDED_PLAN: PlanPresetKey = "ZROWNOWAZONY";

/** Rozkład sprzedaży na kwartały: umowy z końca roku prawie nie płacą w tym roku, więc plan jest z przodu. */
export const SALES_SPLIT = [0.35, 0.35, 0.2, 0.1] as const;

/**
 * Typowy harmonogram płatności nowej umowy (założenie): miesiące od podpisania i udział
 * wartości. Zaliczka płatna w miesiącu po podpisaniu, resztę dzielą etapy.
 */
export const PAYMENT_STAGES = [
  { label: "Koncepcja", offset: 3, share: 0.25 },
  { label: "Projekt budowlany", offset: 7, share: 0.35 },
  { label: "Projekt wykonawczy", offset: 11, share: 0.3 },
  { label: "Nadzór autorski", offset: 18, share: 0.1 },
] as const;
const ADVANCE_OFFSET = 1;

/** Tygodnie pracy sprzedaży w roku (bez urlopów i świąt). */
export const SALES_WEEKS = 46;

function sum(values: number[]): number {
  return values.reduce((s, v) => s + v, 0);
}

/** Wpływy w roku z umów podpisanych w danych miesiącach (12 pozycji: wartość podpisana w miesiącu). */
export function newContractInflows(signedByMonth: number[], advance: number): number[] {
  const out = Array.from({ length: 12 }, () => 0);
  const parts = [{ offset: ADVANCE_OFFSET, share: advance }, ...PAYMENT_STAGES.map((s) => ({ offset: s.offset, share: s.share * (1 - advance) }))];
  signedByMonth.forEach((value, i) => {
    const month = i + 1;
    for (const p of parts) {
      const at = month + p.offset;
      if (at <= 12) out[at - 1] += value * p.share;
    }
  });
  return out;
}

/** Wartość umów podpisanych w miesiącach przy rozkładzie kwartalnym (po równo w miesiącach kwartału). */
export function signedByMonth(total: number): number[] {
  return Array.from({ length: 12 }, (_, i) => (total * SALES_SPLIT[Math.floor(i / 3)]) / 3);
}

/** Budżet po dźwigniach kosztowych (bez nowych umów). */
export function applyCostLevers(input: BudgetInput, levers: PlanLevers): BudgetInput {
  return {
    ...input,
    assumptions: { ...input.assumptions, raisePct: levers.holdRaises ? 0 : input.assumptions.raisePct },
    team: input.team.map((m) => (levers.bonusFromSurplus ? { ...m, bonusPct: 0 } : m)),
    fixedCosts: input.fixedCosts.map((f) =>
      f.category === "KREDYTY" || levers.opexCut <= 0 ? f : { ...f, monthlyAmount: f.monthlyAmount * (1 - levers.opexCut) },
    ),
  };
}

function withNewSales(input: BudgetInput, total: number, advance: number): BudgetInput {
  if (total <= 0) return input;
  const plan: ProjectInput = {
    code: null,
    name: "Plan: nowe umowy",
    status: "NOWY",
    product: "PROJEKT",
    contractValue: total,
    probability: 1,
    delayMonths: 0,
    payments: newContractInflows(signedByMonth(total), advance),
    flags: [],
  };
  return { ...input, projects: [...input.projects, plan] };
}

/** Mediana wartości umów projektowych z budżetu (netto); null, gdy żadna nie ma wartości. */
export function medianContract(r: BudgetResult): { value: number | null; count: number } {
  const values = r.projects
    .filter((p) => p.project.product === "PROJEKT" && p.project.status !== "ZREALIZOWANY" && (p.contractValue ?? 0) > 0)
    .map((p) => p.contractValue as number)
    .sort((a, b) => a - b);
  if (values.length === 0) return { value: null, count: 0 };
  const mid = Math.floor(values.length / 2);
  return { value: values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2, count: values.length };
}

export type PlanQuarter = {
  label: string;
  share: number;
  signed: number;
  contracts: number | null;
  newInflow: number;
  baseInflow: number;
  revenue: number;
  ebitCumulative: number;
  cashEnd: number;
};

export type Plan = {
  levers: PlanLevers;
  /** Wartość nowych umów do podpisania w roku dla celu marży EBIT; Infinity = cel nieosiągalny */
  sales: number;
  /** Wartość nowych umów, przy której wynik netto wychodzi na zero */
  salesToBreakEven: number;
  /** Przychód w roku z 1 zł podpisanej umowy */
  inYearShare: number;
  avgContract: number | null;
  contracts: number | null;
  contractsToBreakEven: number | null;
  /** Koszty bez nowych umów (po dźwigniach) */
  base: BudgetResult;
  result: BudgetResult;
  breakEven: BudgetResult;
  quarters: PlanQuarter[];
};

const PROBE = 1_000_000;

export function solvePlan(input: BudgetInput, levers: PlanLevers, median: number | null): Plan {
  const costInput = applyCostLevers(input, levers);
  const base = computeBudget(costInput, BASE_SCENARIO);
  const probe = computeBudget(withNewSales(costInput, PROBE, levers.advance), BASE_SCENARIO);
  const dRevenue = (probe.totals.revenue - base.totals.revenue) / PROBE;
  const dEbit = (probe.totals.ebit - base.totals.ebit) / PROBE;
  const m = base.target.margin;

  // EBIT0 + dEbit·V = m·(R0 + dRevenue·V)
  const denominator = dEbit - m * dRevenue;
  const needed = m * base.totals.revenue - base.totals.ebit;
  const sales = needed <= 0 ? 0 : denominator > 0 ? needed / denominator : Number.POSITIVE_INFINITY;
  // Wynik netto ≥ 0 ⇔ wynik przed opodatkowaniem ≥ 0 (CIT tylko od zysku)
  const salesToBreakEven = base.totals.ebt >= 0 ? 0 : dEbit > 0 ? -base.totals.ebt / dEbit : Number.POSITIVE_INFINITY;

  const finite = (v: number) => (Number.isFinite(v) ? v : 0);
  const result = computeBudget(withNewSales(costInput, finite(sales), levers.advance), BASE_SCENARIO);
  const breakEven = computeBudget(withNewSales(costInput, finite(salesToBreakEven), levers.advance), BASE_SCENARIO);

  const avgBase = levers.avgContract ?? median;
  const avgContract = avgBase === null ? null : avgBase * (1 + levers.priceUp);
  const count = (v: number) => (avgContract && Number.isFinite(v) ? v / avgContract : null);

  const signed = signedByMonth(finite(sales));
  const inflow = newContractInflows(signed, levers.advance);
  let ebitCumulative = 0;
  const quarters: PlanQuarter[] = SALES_SPLIT.map((share, q) => {
    const months = [0, 1, 2].map((i) => q * 3 + i);
    const signedQ = sum(months.map((i) => signed[i]));
    ebitCumulative += sum(months.map((i) => result.months[i].ebit));
    return {
      label: `${["I", "II", "III", "IV"][q]} kw.`,
      share,
      signed: signedQ,
      contracts: count(signedQ),
      newInflow: sum(months.map((i) => inflow[i])),
      baseInflow: sum(months.map((i) => base.months[i].revenue)),
      revenue: sum(months.map((i) => result.months[i].revenue)),
      ebitCumulative,
      cashEnd: result.months[months[2]].cash,
    };
  });

  return {
    levers,
    sales,
    salesToBreakEven,
    inYearShare: dRevenue,
    avgContract,
    contracts: count(sales),
    contractsToBreakEven: count(salesToBreakEven),
    base,
    result,
    breakEven,
    quarters,
  };
}

/** Bez nowych umów: o ile musiałyby spaść koszty stałe (zespół, premie, koszty operacyjne), żeby osiągnąć cel. */
export function costOnlyGap(r: BudgetResult, subcontractorShare: number): { fixed: number; allowed: number; cut: number; cutShare: number | null } {
  const t = r.totals;
  const fixed = t.payroll + t.bonusAccrual + t.fixed + t.depreciation;
  const allowed = Math.max(0, t.revenue * (1 - subcontractorShare - r.target.margin));
  const cut = Math.max(0, fixed - allowed);
  return { fixed, allowed, cut, cutShare: fixed > 0 ? cut / fixed : null };
}

// ── Lejek sprzedaży ──────────────────────────────────────────────────────────

export type FunnelStep = { key: string; label: string; perYear: number; perQuarter: number; perWeek: number; kpiKey: string; kpiTarget: number | null };

/**
 * Ile spotkań i analiz chłonności potrzeba na liczbę umów z planu, przy konwersjach z celów KPI
 * (analiza → umowa, spotkanie → analiza). Konwersje w procentach, jak w module KPI.
 */
export function funnel(contracts: number, targets: Record<string, number>): FunnelStep[] | null {
  const toContract = (targets.conv_analysis_contract ?? 0) / 100;
  const toAnalysis = (targets.conv_meeting_analysis ?? 0) / 100;
  if (toContract <= 0 || toAnalysis <= 0 || !Number.isFinite(contracts)) return null;
  const n = Math.ceil(contracts - 1e-9);
  const analyses = Math.ceil(n / toContract - 1e-9);
  const meetings = Math.ceil(analyses / toAnalysis - 1e-9);
  const row = (key: string, label: string, perYear: number, kpiKey: string): FunnelStep => ({
    key,
    label,
    perYear,
    perQuarter: perYear / 4,
    perWeek: perYear / SALES_WEEKS,
    kpiKey,
    kpiTarget: targets[kpiKey] ?? null,
  });
  return [
    row("meetings", "Spotkania z zamawiającymi", meetings, "meetings_year"),
    row("analyses", "Analizy chłonności", analyses, "analyses_year"),
    row("contracts", "Podpisane umowy", n, "contracts_year"),
  ];
}

// ── Efekt pojedynczych dźwigni ───────────────────────────────────────────────

export type LeverEffect = { key: keyof PlanLevers; salesSaved: number; costSaved: number };

/** O ile mniej sprzedaży potrzeba, gdy do planu „tylko sprzedaż” dołożyć jedną dźwignię z planu docelowego. */
export function leverEffects(input: BudgetInput, target: PlanLevers, median: number | null): LeverEffect[] {
  const start = PLAN_PRESETS.SPRZEDAZ.levers;
  const reference = solvePlan(input, start, median);
  const keys: (keyof PlanLevers)[] = ["advance", "bonusFromSurplus", "holdRaises", "opexCut"];
  return keys
    .filter((k) => target[k] !== start[k])
    .map((key) => {
      const plan = solvePlan(input, { ...start, [key]: target[key] }, median);
      const cost = (r: BudgetResult) => r.totals.payroll + r.totals.bonusAccrual + r.totals.fixed;
      return {
        key,
        salesSaved: Number.isFinite(reference.sales) && Number.isFinite(plan.sales) ? reference.sales - plan.sales : 0,
        costSaved: cost(reference.base) - cost(plan.base),
      };
    });
}

// ── Dźwignie z adresu strony ─────────────────────────────────────────────────

type Params = Record<string, string | string[] | undefined>;

/** Parametry strony → plan: gotowy wariant albo własne dźwignie (honoraria, zaliczka, premie, podwyżki, koszty, umowa). */
export function planFromParams(params: Params): { key: PlanPresetKey | "WLASNY"; levers: PlanLevers } {
  const get = (k: string) => {
    const v = params[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const key = get("plan")?.toUpperCase();
  if (key && key in PLAN_PRESETS) return { key: key as PlanPresetKey, levers: { ...PLAN_PRESETS[key as PlanPresetKey].levers } };
  if (key !== "WLASNY") return { key: RECOMMENDED_PLAN, levers: { ...PLAN_PRESETS[RECOMMENDED_PLAN].levers } };

  const percent = (k: string, min: number, max: number, fallback: number) => {
    const raw = get(k)?.replace(",", ".");
    const n = raw === undefined || raw === "" ? NaN : Number(raw);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) / 100 : fallback;
  };
  const d = PLAN_PRESETS[RECOMMENDED_PLAN].levers;
  const rawContract = get("umowa")?.replace(/\s/g, "").replace(",", ".");
  const contract = rawContract ? Number(rawContract) : NaN;
  return {
    key: "WLASNY",
    levers: {
      priceUp: percent("honoraria", -50, 100, d.priceUp),
      advance: percent("zaliczka", 0, 100, d.advance),
      bonusFromSurplus: get("premie") === "nadwyzka",
      holdRaises: get("podwyzki") === "wstrzymane",
      opexCut: percent("koszty", 0, 90, d.opexCut),
      avgContract: Number.isFinite(contract) && contract > 0 ? Math.min(contract, 1e9) : null,
    },
  };
}
