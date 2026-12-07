import {
  BUDGET_GROUPS,
  BUDGET_LINES,
  BUDGET_LINE_LABEL,
  COST_CATEGORIES,
  COST_CATEGORY_HINT,
  MONTH_GEN,
  MONTH_IN,
  PRODUCTS,
  PRODUCT_LABEL,
  REVENUE_LINE,
  matchCostCategory,
  normalizeText,
  plural,
  type ActualKind,
  type BudgetDistribution,
  type BudgetLine,
  type CostCategory,
} from "@/lib/finance/dict";
import { BASE_SCENARIO, computeBudget, type ActualInput, type BudgetInput } from "@/lib/finance/model";

/**
 * Budżety kategorii roku. Plan każdej kategorii liczymy z danych budżetu (scenariusz bazowy —
 * bez przełączników ze strony), a zarząd może ustalić własną kwotę roczną. Zapisujemy tylko
 * decyzje zarządu; plan liczy się przy każdym otwarciu z aktualnego arkusza.
 *
 * Budżet jest kasowy, tak jak wykonanie z banku: premie w miesiącu wypłaty, raty kredytów jako
 * wydatek (choć spłata kapitału nie jest kosztem w wyniku).
 */

export type GroupKey = (typeof BUDGET_GROUPS)[number]["key"];

export type LineOverride = {
  line: BudgetLine;
  annual: number;
  distribution: BudgetDistribution;
  note: string | null;
  updatedAt: Date;
  updatedBy: string | null;
};

/** Stan wykonania kategorii: OK, UWAGA (do 10% odchylenia), ZLE, BRAK (ani budżetu, ani ruchu). */
export type LineStatus = "OK" | "UWAGA" | "ZLE" | "BRAK";

export type LineActual = { toDate: number; budgetToDate: number; ratio: number | null; status: LineStatus };

export type BudgetLineRow = {
  line: BudgetLine;
  group: GroupKey;
  kind: ActualKind;
  label: string;
  /** Skąd się bierze plan — jednym zdaniem */
  basis: string;
  /** Skąd budżet, gdy zarząd go nie zmienił: zwykle „jak plan”, u podwykonawców udział w budżecie wpływów */
  defaultNote: string;
  plan: number[];
  budget: number[];
  planTotal: number;
  budgetTotal: number;
  override: LineOverride | null;
  /** Kategoria bez żadnej kwoty, a powinna ją mieć (np. marketing przy planie pozyskania klientów) */
  missing: boolean;
  /** Pozycje kosztów ze znacznikiem „kwota z VAT” */
  vatItems: number;
  actual: LineActual | null;
};

export type BudgetGroupRow = {
  key: GroupKey;
  label: string;
  kind: ActualKind;
  lines: BudgetLineRow[];
  plan: number[];
  budget: number[];
  planTotal: number;
  budgetTotal: number;
  actualToDate: number | null;
};

export type CategoryBudgets = {
  year: number;
  groups: BudgetGroupRow[];
  lines: BudgetLineRow[];
  totals: {
    inflow: number[];
    outflow: number[];
    net: number[];
    inflowTotal: number;
    outflowTotal: number;
    netTotal: number;
    planInflowTotal: number;
    planOutflowTotal: number;
    planNetTotal: number;
  };
  overrides: number;
  actuals: {
    lastMonth: number;
    inflowToDate: number;
    outflowToDate: number;
    /** Wpisy wykonania, których nie da się przypisać do kategorii — pokazujemy osobno, nie gubimy */
    unassigned: { kind: ActualKind; amount: number; rows: number; examples: string[] }[];
  } | null;
};

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const zeros = () => Array<number>(12).fill(0);
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`.replace(".", ",");

/** Roczny budżet zarządu → 12 miesięcy: proporcjonalnie do planu albo po równo. */
export function spreadAnnual(annual: number, distribution: BudgetDistribution, plan: number[]): number[] {
  const total = sum(plan);
  if (distribution === "PLAN" && total > 0) return plan.map((v) => (v / total) * annual);
  return zeros().map(() => annual / 12);
}

// ── Przypisanie wykonania do kategorii ───────────────────────────────────────

const LINE_KIND = Object.fromEntries(
  BUDGET_GROUPS.flatMap((g) => g.lines.map((l) => [l, g.kind] as const)),
) as Record<BudgetLine, ActualKind>;

/**
 * Kategoria wpisu wykonania z kolumny „Kategoria” (a gdy pusta lub nieznana — z opisu).
 * Null = nie wiadomo; taki wpis liczy się do sumy, ale nie do żadnej kategorii.
 */
export function lineForActual(x: ActualInput, input: BudgetInput): BudgetLine | null {
  const texts = [x.category ?? "", x.description ?? ""].map(normalizeText).filter(Boolean);
  for (const t of texts) {
    const exact = BUDGET_LINES.find(
      (l) => LINE_KIND[l] === x.kind && (t === normalizeText(l) || t === normalizeText(BUDGET_LINE_LABEL[l])),
    );
    if (exact) return exact;
  }
  if (x.kind === "WPLYW") {
    for (const t of texts) {
      const product = PRODUCTS.find((p) => t === normalizeText(PRODUCT_LABEL[p]));
      if (product) return REVENUE_LINE[product];
      const project = input.projects.find((p) => {
        const name = normalizeText(p.name);
        return name.length >= 4 && (t.includes(name) || (t.length >= 6 && name.includes(t)));
      });
      if (project) return REVENUE_LINE[project.product];
      if (/nadzor/.test(t)) return "WPLYWY_NADZOR_AUTORSKI";
      if (/analiz|koncepc|chlonnos/.test(t)) return "WPLYWY_ANALIZA";
    }
    return null;
  }
  for (const t of texts) {
    if (/wynagrodz|pensj|\bplac[ay]?\b|\bzus\b|\bppk\b|\bpit\b|etat/.test(t)) return "WYNAGRODZENIA";
    if (/premi/.test(t)) return "PREMIE";
    if (/podwykonaw|branz|konstrukt|instalac/.test(t)) return "PODWYKONAWCY";
    const category = matchCostCategory(t);
    if (category) return category;
  }
  return null;
}

/** Stan wykonania do pokazania: zawsze ikona + słowo, nigdy sam kolor. */
export function lineStatusView(kind: ActualKind, status: LineStatus): { label: string; tone: "good" | "warn" | "crit" | "neutral" } {
  if (kind === "WYDATEK") {
    return {
      OK: { label: "✓ w budżecie", tone: "good" as const },
      UWAGA: { label: "! do 10% ponad", tone: "warn" as const },
      ZLE: { label: "✕ ponad budżet", tone: "crit" as const },
      BRAK: { label: "– brak wpisów", tone: "neutral" as const },
    }[status];
  }
  return {
    OK: { label: "✓ zgodnie z planem", tone: "good" as const },
    UWAGA: { label: "! do 10% poniżej", tone: "warn" as const },
    ZLE: { label: "✕ poniżej planu", tone: "crit" as const },
    BRAK: { label: "– bez wpływów", tone: "neutral" as const },
  }[status];
}

function statusOf(kind: ActualKind, actual: number, budget: number): LineActual {
  if (budget <= 0) {
    if (actual <= 0) return { toDate: actual, budgetToDate: budget, ratio: null, status: "BRAK" };
    return { toDate: actual, budgetToDate: budget, ratio: null, status: kind === "WYDATEK" ? "ZLE" : "OK" };
  }
  // Wydatek bez żadnego wpisu to raczej niezaksięgowane koszty niż oszczędność — nieznane to nie zero.
  if (kind === "WYDATEK" && actual <= 0) return { toDate: actual, budgetToDate: budget, ratio: null, status: "BRAK" };
  const ratio = actual / budget;
  if (kind === "WYDATEK") return { toDate: actual, budgetToDate: budget, ratio, status: ratio <= 1 ? "OK" : ratio <= 1.1 ? "UWAGA" : "ZLE" };
  return { toDate: actual, budgetToDate: budget, ratio, status: ratio >= 1 ? "OK" : ratio >= 0.9 ? "UWAGA" : "ZLE" };
}

// ── Budżety kategorii ────────────────────────────────────────────────────────

export function categoryBudgets(input: BudgetInput, overrides: LineOverride[]): CategoryBudgets {
  const a = input.assumptions;
  const r = computeBudget(input, BASE_SCENARIO);
  const plan = Object.fromEntries(BUDGET_LINES.map((l) => [l, zeros()])) as Record<BudgetLine, number[]>;
  const basis = {} as Record<BudgetLine, string>;

  // Wpływy według produktu: plan płatności po opóźnieniu × prawdopodobieństwo.
  for (const p of r.projects) {
    const line = REVENUE_LINE[p.project.product];
    p.expected.forEach((v, i) => (plan[line][i] += v));
  }
  for (const product of PRODUCTS) {
    const n = r.projects.filter((p) => p.project.product === product && p.expectedTotal > 0).length;
    basis[REVENUE_LINE[product]] = n
      ? `${n} ${plural(n, "projekt", "projekty", "projektów")} z planem płatności, ważone prawdopodobieństwem`
      : "brak projektów z planem płatności w tym roku";
  }

  // Zespół.
  plan.WYNAGRODZENIA = r.months.map((m) => m.payroll);
  const paid = r.team.members.filter((m) => m.member.monthlyPay > 0).length;
  basis.WYNAGRODZENIA =
    `${paid} ${plural(paid, "osoba", "osoby", "osób")}, narzut ${pct(a.employerOnCost)} na UoP` +
    (a.raisePct ? `, podwyżka ${pct(a.raisePct)} od ${MONTH_GEN[a.raiseFromMonth - 1]}` : "");
  plan.PREMIE = r.months.map((m) => m.bonusCash);
  basis.PREMIE =
    `wypłata ${MONTH_IN[a.bonusPayMonth - 1]}` +
    (a.priorBonuses ? `; premie za poprzedni rok ${MONTH_IN[a.priorBonusMonth - 1]}` : "");

  // Koszty stałe według kategorii.
  const vatItems = Object.fromEntries(COST_CATEGORIES.map((c) => [c, 0])) as Record<CostCategory, number>;
  for (const c of COST_CATEGORIES) {
    const items = input.fixedCosts.filter((f) => f.category === c);
    // Kwoty netto jak w wyniku (VAT odliczany; samochody — połowa VAT w koszcie); kredyty = raty.
    plan[c] = zeros().map(() => r.fixedByCategory[c]);
    vatItems[c] = items.filter((f) => f.flags.includes("VAT")).length;
    basis[c] = items.length
      ? `${items.length} ${plural(items.length, "pozycja", "pozycje", "pozycji")}: ${items.map((f) => f.name).join(", ")}`
      : `brak pozycji w arkuszu (${COST_CATEGORY_HINT[c]})`;
  }

  // Budżet = decyzja zarządu albo plan.
  const byLine = new Map(overrides.map((o) => [o.line, o]));
  const budget = {} as Record<BudgetLine, number[]>;
  for (const l of BUDGET_LINES) {
    if (l === "PODWYKONAWCY") continue;
    const o = byLine.get(l);
    budget[l] = o ? spreadAnnual(o.annual, o.distribution, plan[l]) : plan[l];
  }
  // Podwykonawcy to koszt zmienny: udział w budżecie wpływów (także gdy zarząd zmieni wpływy).
  plan.PODWYKONAWCY = r.months.map((m) => m.subcontractors);
  const revenueBudget = zeros().map((_, i) => sum(BUDGET_GROUPS[0].lines.map((l) => budget[l][i])));
  const sub = byLine.get("PODWYKONAWCY");
  budget.PODWYKONAWCY = sub
    ? spreadAnnual(sub.annual, sub.distribution, plan.PODWYKONAWCY)
    : revenueBudget.map((v) => v * a.subcontractorShare);
  basis.PODWYKONAWCY = `${pct(a.subcontractorShare)} budżetu wpływów (założenie arkusza)`;

  // Wykonanie do ostatniego miesiąca z wpisami.
  const lastMonth = input.actuals.length ? Math.max(...input.actuals.map((x) => x.month)) : 0;
  const actualByLine = new Map<BudgetLine, number>();
  const unassigned = new Map<ActualKind, { amount: number; rows: number; examples: string[] }>();
  for (const x of input.actuals) {
    const line = lineForActual(x, input);
    if (line) {
      actualByLine.set(line, (actualByLine.get(line) ?? 0) + x.amount);
      continue;
    }
    const u = unassigned.get(x.kind) ?? { amount: 0, rows: 0, examples: [] };
    u.amount += x.amount;
    u.rows += 1;
    const label = x.category || x.description;
    if (label && u.examples.length < 3 && !u.examples.includes(label)) u.examples.push(label);
    unassigned.set(x.kind, u);
  }

  const lines: BudgetLineRow[] = BUDGET_GROUPS.flatMap((g) =>
    g.lines.map((l) => {
      const planTotal = sum(plan[l]);
      const budgetTotal = sum(budget[l]);
      return {
        line: l,
        group: g.key,
        kind: g.kind,
        label: BUDGET_LINE_LABEL[l],
        basis: basis[l],
        defaultNote: l === "PODWYKONAWCY" ? `${pct(a.subcontractorShare)} budżetu wpływów` : "jak plan",
        plan: plan[l],
        budget: budget[l],
        planTotal,
        budgetTotal,
        override: byLine.get(l) ?? null,
        missing: l === "MARKETING" && budgetTotal === 0,
        vatItems: (COST_CATEGORIES as readonly string[]).includes(l) ? vatItems[l as CostCategory] : 0,
        actual: lastMonth ? statusOf(g.kind, actualByLine.get(l) ?? 0, sum(budget[l].slice(0, lastMonth))) : null,
      };
    }),
  );

  const groups: BudgetGroupRow[] = BUDGET_GROUPS.map((g) => {
    const own = lines.filter((x) => x.group === g.key);
    const groupPlan = zeros().map((_, i) => sum(own.map((x) => x.plan[i])));
    const groupBudget = zeros().map((_, i) => sum(own.map((x) => x.budget[i])));
    return {
      key: g.key,
      label: g.label,
      kind: g.kind,
      lines: own,
      plan: groupPlan,
      budget: groupBudget,
      planTotal: sum(groupPlan),
      budgetTotal: sum(groupBudget),
      actualToDate: lastMonth ? sum(own.map((x) => x.actual?.toDate ?? 0)) : null,
    };
  });

  const monthly = (kind: ActualKind, key: "plan" | "budget") =>
    zeros().map((_, i) => sum(groups.filter((g) => g.kind === kind).map((g) => g[key][i])));
  const inflow = monthly("WPLYW", "budget");
  const outflow = monthly("WYDATEK", "budget");
  const planIn = sum(monthly("WPLYW", "plan"));
  const planOut = sum(monthly("WYDATEK", "plan"));

  return {
    year: a.year,
    groups,
    lines,
    totals: {
      inflow,
      outflow,
      net: inflow.map((v, i) => v - outflow[i]),
      inflowTotal: sum(inflow),
      outflowTotal: sum(outflow),
      netTotal: sum(inflow) - sum(outflow),
      planInflowTotal: planIn,
      planOutflowTotal: planOut,
      planNetTotal: planIn - planOut,
    },
    overrides: overrides.length,
    actuals: lastMonth
      ? {
          lastMonth,
          inflowToDate: sum(input.actuals.filter((x) => x.kind === "WPLYW").map((x) => x.amount)),
          outflowToDate: sum(input.actuals.filter((x) => x.kind === "WYDATEK").map((x) => x.amount)),
          unassigned: [...unassigned.entries()].map(([kind, u]) => ({ kind, ...u })),
        }
      : null,
  };
}
