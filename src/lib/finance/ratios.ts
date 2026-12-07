import type { Tone } from "@/lib/finance/insights";
import type { BudgetResult, Fixes, MonthRow } from "@/lib/finance/model";
import { formatMoney } from "@/lib/format";

/**
 * Sprawozdania i wskaźniki liczone z wyniku modelu: rachunek wyników (do EBITDA, EBIT
 * i wyniku netto), przepływy pieniężne metodą bezpośrednią i wskaźniki z wzorami.
 * Te same wiersze trafiają na ekran i do eksportu CSV.
 */

const zlc = (v: number) => formatMoney(v, true);
const pct = (v: number) => `${(Math.round(v * 1000) / 10).toLocaleString("pl-PL")}%`;

// ── Sprawozdania ─────────────────────────────────────────────────────────────

export type StatementRow = {
  key: string;
  label: string;
  hint?: string;
  /** Wartość miesiąca ze znakiem: przychody i wpływy na plus, koszty i wydatki na minus */
  value: (m: MonthRow) => number;
  /** Suma pośrednia (pogrubiona) albo wynik końcowy */
  kind: "line" | "subtotal" | "total";
  /** Saldo, nie przepływ: w kwartale i roku liczy się stan na początek albo koniec okresu */
  balance?: "start" | "end";
};

export function incomeStatement(r: BudgetResult): StatementRow[] {
  const b = r.basis;
  return [
    { key: "przychody", label: "Przychody netto ze sprzedaży", value: (m) => m.revenue, kind: "line" },
    { key: "podwykonawcy", label: "Podwykonawcy (branże)", value: (m) => -m.subcontractors, kind: "line" },
    { key: "marza", label: "Marża na projektach", value: (m) => m.revenue - m.subcontractors, kind: "subtotal" },
    { key: "wynagrodzenia", label: "Wynagrodzenia z narzutami", value: (m) => -m.payroll, kind: "line" },
    { key: "premie", label: "Premie roczne", hint: "koszt rozłożony po 1/12", value: (m) => -m.bonusAccrual, kind: "line" },
    { key: "operacyjne", label: "Koszty operacyjne", hint: "bez rat kredytów", value: (m) => -m.fixed, kind: "line" },
    { key: "ebitda", label: "EBITDA", value: (m) => m.ebitda, kind: "subtotal" },
    {
      key: "amortyzacja",
      label: "Amortyzacja",
      hint: b.depreciationEntered ? undefined : "nie wpisano — przyjęto 0 zł",
      value: (m) => -m.depreciation,
      kind: "line",
    },
    { key: "ebit", label: "EBIT — wynik operacyjny", value: (m) => m.ebit, kind: "subtotal" },
    {
      key: "odsetki",
      label: "Odsetki od kredytów",
      hint: b.interestEntered ? undefined : "nie wpisano — ostrożnie całe raty",
      value: (m) => -m.interest,
      kind: "line",
    },
    { key: "ebt", label: "Wynik przed opodatkowaniem", value: (m) => m.ebt, kind: "subtotal" },
    {
      key: "cit",
      label: "Podatek dochodowy (CIT)",
      hint: `stawka ${pct(b.citRate)}${b.citDefault ? " — przyjęta" : ""}`,
      value: (m) => -m.tax,
      kind: "line",
    },
    { key: "netto", label: "Wynik netto", value: (m) => m.profit, kind: "total" },
  ];
}

export function cashFlowStatement(r: BudgetResult): StatementRow[] {
  const opening = (m: MonthRow) => (m.month === 1 ? r.cash.opening : r.months[m.month - 2].cash);
  return [
    { key: "saldo-poczatek", label: "Saldo na początek okresu", value: opening, kind: "line", balance: "start" },
    { key: "wplywy", label: "Wpływy od klientów", value: (m) => m.revenue, kind: "line" },
    { key: "podwykonawcy", label: "Podwykonawcy", value: (m) => -m.subcontractors, kind: "line" },
    { key: "wynagrodzenia", label: "Wynagrodzenia", value: (m) => -m.payroll, kind: "line" },
    { key: "premie", label: "Premie wypłacone", value: (m) => -m.bonusCash, kind: "line" },
    { key: "operacyjne", label: "Koszty operacyjne", value: (m) => -m.fixed, kind: "line" },
    { key: "cit", label: "Zaliczki CIT", hint: "płatne w kolejnym miesiącu", value: (m) => -m.taxCash, kind: "line" },
    { key: "cfo", label: "Przepływy operacyjne", value: (m) => m.cfo, kind: "subtotal" },
    { key: "kredyty", label: "Raty kredytów", hint: "kapitał i odsetki", value: (m) => -m.loanService, kind: "line" },
    { key: "zmiana", label: "Zmiana stanu gotówki", value: (m) => m.cfo - m.loanService, kind: "subtotal" },
    { key: "saldo-koniec", label: "Saldo na koniec okresu", value: (m) => m.cash, kind: "total", balance: "end" },
  ];
}

/** Wartość wiersza dla kilku miesięcy: suma przepływu albo saldo na początek / koniec. */
export function periodValue(row: StatementRow, months: MonthRow[]): number {
  if (row.balance === "start") return row.value(months[0]);
  if (row.balance === "end") return row.value(months[months.length - 1]);
  return months.reduce((s, m) => s + row.value(m), 0);
}

export const QUARTERS = [
  { label: "I kw.", months: [1, 2, 3] },
  { label: "II kw.", months: [4, 5, 6] },
  { label: "III kw.", months: [7, 8, 9] },
  { label: "IV kw.", months: [10, 11, 12] },
] as const;

// ── Most: wynik arkusza → wynik CRM ──────────────────────────────────────────

export const FIX_LABEL: Record<keyof Fixes, { label: string; why: string }> = {
  vatRevenue: {
    label: "Przychody bez VAT",
    why: "Część płatności w arkuszu pomnożono przez 1,23. VAT należy do urzędu skarbowego, nie jest przychodem (podwykonawcy liczą się od kwoty netto).",
  },
  vatCosts: {
    label: "Koszty bez VAT",
    why: "Najem, leasing i księgowość wpisano z VAT. Firma go odlicza, więc kosztem jest kwota netto — przy samochodach osobowych połowa VAT zostaje kosztem.",
  },
  bonus: {
    label: "Premie od pełnego kosztu wynagrodzenia",
    why: "Arkusz liczy premię od kolumny „Wynagr.” z podwyżką od stycznia (choć obowiązuje później) i bez narzutu przy UoP + UoD. CRM: premia = % rocznego kosztu wynagrodzenia.",
  },
  loans: {
    label: "Raty kredytów poza kosztami",
    why: "Spłata kapitału zmniejsza gotówkę, ale nie jest kosztem. W wyniku zostają tylko odsetki (koszt finansowy, poniżej EBIT).",
  },
  depreciation: {
    label: "Amortyzacja",
    why: "Arkusz jej nie ma. Obniża EBIT, nie gotówkę.",
  },
  tax: {
    label: "Podatek dochodowy (CIT)",
    why: "Arkusz liczy wynik przed podatkiem. Przy stracie podatek wynosi 0 zł.",
  },
};

// ── Wskaźniki ────────────────────────────────────────────────────────────────

export type Indicator = {
  group: string;
  label: string;
  value: string;
  formula: string;
  tone?: Tone;
  verdict?: string;
};

export function indicators(r: BudgetResult, subcontractorShare: number): Indicator[] {
  const t = r.totals;
  const team = t.payroll + t.bonusAccrual;
  const fixedPart = team + t.fixed + t.depreciation;
  const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
  const show = (v: number | null, f: (x: number) => string) => (v === null || !Number.isFinite(v) ? "—" : f(v));
  const out: Indicator[] = [];

  const margin = (label: string, v: number | null, formula: string, target?: number): Indicator => {
    if (v === null) return { group: "Rentowność", label, value: "—", formula, tone: "info", verdict: "brak przychodów" };
    const tone: Tone = v < 0 ? "crit" : target !== undefined && v < target ? "warn" : "good";
    const verdict = v < 0 ? "strata" : target !== undefined ? (v >= target ? "na celu" : "poniżej celu") : "dodatnia";
    return { group: "Rentowność", label, value: pct(v), formula, tone, verdict };
  };
  out.push({ group: "Rentowność", label: "Marża na projektach", value: show(t.grossMargin, pct), formula: "(przychody − podwykonawcy) ÷ przychody" });
  out.push(margin("Marża EBITDA", t.ebitdaMargin, "EBITDA ÷ przychody"));
  out.push(margin("Marża EBIT", t.ebitMargin, `EBIT ÷ przychody · cel ${pct(r.target.margin)}`, r.target.margin));
  out.push(margin("Marża netto", t.margin, "wynik netto ÷ przychody"));

  const limit = 1 - subcontractorShare - r.target.margin;
  const fixedShare = ratio(fixedPart, t.revenue);
  out.push({
    group: "Zespół i koszty",
    label: "Koszty stałe do przychodów",
    value: show(fixedShare, pct),
    formula: `(zespół + koszty operacyjne + amortyzacja) ÷ przychody · limit ${pct(limit)} dla celu marży`,
    tone: fixedShare === null ? "info" : fixedShare <= limit ? "good" : fixedShare <= 1 - subcontractorShare ? "warn" : "crit",
    verdict: fixedShare === null ? "brak przychodów" : fixedShare <= limit ? "w limicie" : fixedShare <= 1 - subcontractorShare ? "ponad limit" : "powyżej progu rentowności",
  });
  out.push({ group: "Zespół i koszty", label: "Wskaźnik płacowy", value: show(ratio(team, t.revenue), pct), formula: "(wynagrodzenia + premie) ÷ przychody" });
  out.push({ group: "Zespół i koszty", label: "Przychód na etat", value: show(ratio(t.revenue, r.team.fte), zlc), formula: `przychody ÷ ${r.team.fte.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} etatu średnio w roku` });
  out.push({ group: "Zespół i koszty", label: "Koszt zespołu na etat", value: show(ratio(team, r.team.fte), zlc), formula: "(wynagrodzenia + premie) ÷ etaty" });

  const safety = ratio(t.revenue - r.target.breakEvenRevenue, t.revenue);
  out.push({
    group: "Próg rentowności",
    label: "Próg rentowności (EBIT = 0)",
    value: show(r.target.breakEvenRevenue, zlc),
    formula: "koszty stałe ÷ (1 − udział podwykonawców)",
  });
  out.push({
    group: "Próg rentowności",
    label: "Margines bezpieczeństwa",
    value: show(safety, pct),
    formula: "(przychody − próg rentowności) ÷ przychody",
    tone: safety === null ? "info" : safety >= 0 ? "good" : "crit",
    verdict: safety === null ? "brak przychodów" : safety >= 0 ? "powyżej progu" : "poniżej progu",
  });
  out.push({
    group: "Próg rentowności",
    label: `Przychody dla marży EBIT ${pct(r.target.margin)}`,
    value: show(r.target.requiredRevenue, zlc),
    formula: "koszty stałe ÷ (1 − podwykonawcy − cel marży)",
    tone: r.target.gap > 0 ? "warn" : "good",
    verdict: r.target.gap > 0 ? `brakuje ${zlc(r.target.gap)}` : "cel osiągnięty",
  });

  out.push({
    group: "Gotówka i kredyty",
    label: "Przepływy operacyjne (rok)",
    value: zlc(t.cfo),
    formula: "wpływy − wydatki operacyjne (z premiami i CIT)",
    tone: t.cfo >= 0 ? "good" : "crit",
    verdict: t.cfo >= 0 ? "dodatnie" : "ujemne",
  });
  const dscr = t.loanService > 0 ? t.ebitda / t.loanService : null;
  out.push({
    group: "Gotówka i kredyty",
    label: "Pokrycie rat kredytów (DSCR)",
    value: dscr === null ? "brak kredytów" : dscr.toLocaleString("pl-PL", { maximumFractionDigits: 2, minimumFractionDigits: 2 }),
    formula: `EBITDA ÷ raty kredytów (${zlc(t.loanService)} rocznie) · bank zwykle wymaga ≥ 1,2`,
    tone: dscr === null ? undefined : dscr >= 1.2 ? "good" : dscr >= 1 ? "warn" : "crit",
    verdict: dscr === null ? undefined : dscr >= 1.2 ? "bezpiecznie" : dscr >= 1 ? "na granicy" : "raty z gotówki, nie z wyniku",
  });
  const need = Math.max(0, -r.cash.min);
  out.push({
    group: "Gotówka i kredyty",
    label: "Zapotrzebowanie na finansowanie",
    value: zlc(need),
    formula: `najniższe saldo poniżej zera · start ${r.cash.openingKnown ? zlc(r.cash.opening) : "nie wpisano"}`,
    tone: need > 0 ? "crit" : "good",
    verdict: need > 0 ? "brakuje gotówki" : "nie potrzeba",
  });
  return out;
}
