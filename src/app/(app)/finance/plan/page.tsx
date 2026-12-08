import Link from "next/link";
import type { ReactNode } from "react";
import { FinanceShell, Stat, ToneIcon, financeHref } from "@/components/finance/FinanceShell";
import { Card, EmptyState, Pill } from "@/components/ui/primitives";
import { COST_CATEGORY_LABEL, MONTH_GEN, MONTH_NAME } from "@/lib/finance/dict";
import type { Tone } from "@/lib/finance/insights";
import { BASE_SCENARIO, computeBudget, type BudgetResult } from "@/lib/finance/model";
import {
  PAYMENT_STAGES,
  PLAN_PRESETS,
  RECOMMENDED_PLAN,
  costOnlyGap,
  funnel,
  leverEffects,
  medianContract,
  planFromParams,
  solvePlan,
  type Plan,
  type PlanLevers,
  type PlanPresetKey,
} from "@/lib/finance/plan";
import { formatMoney } from "@/lib/format";
import { plural } from "@/lib/text";
import { financePage, type FinanceSearch } from "@/server/finance/page";
import { getTargets } from "@/server/services/metrics";

export const dynamic = "force-dynamic";

const zlc = (v: number) => (Number.isFinite(v) ? formatMoney(v, true) : "—");
const pct = (v: number | null) => (v === null || !Number.isFinite(v) ? "—" : `${(Math.round(v * 1000) / 10).toLocaleString("pl-PL")}%`);
const num = (v: number | null, digits = 1) =>
  v === null || !Number.isFinite(v) ? "—" : v.toLocaleString("pl-PL", { maximumFractionDigits: digits });
const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
/** „1 umowa”, „3 umowy”, „8 umów” — liczba umów zaokrąglona w górę. */
const contractsText = (v: number) => {
  const n = Math.ceil(v - 1e-9);
  return `${n} ${plural(n, "umowa", "umowy", "umów")}`;
};

type Column = { key: PlanPresetKey | "WLASNY"; label: string; plan: Plan };

export default async function FinancePlanPage({ searchParams }: { searchParams: Promise<FinanceSearch> }) {
  const { view, shell } = await financePage(searchParams);
  if (!view.budget) {
    return (
      <FinanceShell tab="plan" {...shell}>
        <EmptyState title="Nie ma jeszcze budżetu">
          <Link href="/finance/import" className="link font-semibold text-ink">
            Wczytaj budżet
          </Link>
        </EmptyState>
      </FinanceShell>
    );
  }

  const params = await searchParams;
  const input = view.budget.input;
  const a = input.assumptions;
  const year = view.year;
  const r = computeBudget(input, BASE_SCENARIO);
  const median = medianContract(r);
  const selected = planFromParams(params);
  const targets = await getTargets();

  const columns: Column[] = (Object.keys(PLAN_PRESETS) as PlanPresetKey[]).map((key) => ({
    key,
    label: PLAN_PRESETS[key].label,
    plan: solvePlan(input, PLAN_PRESETS[key].levers, median.value),
  }));
  if (selected.key === "WLASNY") columns.push({ key: "WLASNY", label: "Własne założenia", plan: solvePlan(input, selected.levers, median.value) });
  const plan = columns.find((c) => c.key === selected.key)!.plan;
  const recommended = columns.find((c) => c.key === RECOMMENDED_PLAN)!.plan;
  const costOnly = costOnlyGap(r, a.subcontractorShare);
  const steps = funnel(plan.contracts ?? Number.NaN, targets);
  const target = r.target.margin;

  const base = financeHref("/finance/plan", year);
  const planHref = (key: string) => `${base}${base.includes("?") ? "&" : "?"}plan=${key.toLowerCase()}`;

  return (
    <FinanceShell tab="plan" {...shell}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        <Stat
          label="Marża EBIT w budżecie"
          value={pct(r.totals.ebitMargin)}
          hint={`cel ${pct(target)} · EBIT ${zlc(r.totals.ebit)}`}
          tone={r.totals.ebit < 0 ? "crit" : (r.totals.ebitMargin ?? 0) < target ? "warn" : "good"}
        />
        <Stat label={`Przychody dla marży ${pct(target)}`} value={zlc(plan.result.totals.revenue)} hint={`w budżecie ${zlc(r.totals.revenue)}`} />
        <Stat
          label="Nowe umowy do podpisania"
          value={zlc(plan.sales)}
          hint={plan.contracts === null ? "wpisz średnią wartość umowy" : `≈ ${contractsText(plan.contracts)} po ${zlc(plan.avgContract ?? 0)}`}
          tone={plan.sales > 0 ? "warn" : "good"}
        />
        <Stat
          label="Wyjście na plus"
          value={zlc(plan.salesToBreakEven)}
          hint={`nowych umów, by wynik netto był ≥ 0${plan.contractsToBreakEven !== null ? ` · ≈ ${contractsText(plan.contractsToBreakEven)}` : ""}`}
        />
        <Stat
          label="Najniższe saldo w planie"
          value={zlc(plan.result.cash.min)}
          hint={plan.result.cash.min < 0 ? `${MONTH_NAME[plan.result.cash.minMonth - 1]} · potrzebne finansowanie` : "dodatnie cały rok"}
          tone={plan.result.cash.min < 0 ? "warn" : "good"}
        />
      </div>

      <Card
        title={`Scenariusze dojścia do marży EBIT ${pct(target)} w ${year}`}
        description="Kliknij nazwę, żeby zobaczyć plan sprzedaży i lejek dla wariantu"
        className="mt-6"
        padded={false}
      >
        <Scenarios columns={columns} selected={selected.key} href={planHref} budget={r} raise={{ pct: a.raisePct, from: a.raiseFromMonth }} />
        <p className="border-t border-line px-5 py-3 text-[12.5px] text-ink-soft">
          Same cięcia nie wystarczą: bez nowych umów koszty zespołu i operacyjne musiałyby spaść o <strong>{zlc(costOnly.cut)}</strong> (
          {pct(costOnly.cutShare)}) — z {zlc(costOnly.fixed)} do {zlc(costOnly.allowed)} rocznie.
        </p>
      </Card>

      <CustomForm year={year} levers={selected.levers} median={median} />

      <div className="mt-6 grid grid-cols-1 gap-6 2xl:grid-cols-2">
        <Card
          title={`Plan sprzedaży ${year} — ${columns.find((c) => c.key === selected.key)!.label}`}
          description={
            <>
              Nowa umowa: zaliczka {pct(plan.levers.advance)} miesiąc po podpisaniu, reszta:{" "}
              {PAYMENT_STAGES.map((s) => `${s.label.toLowerCase()} ${pct(s.share)} po ${s.offset} mies.`).join(", ")} · z 1 zł umowy w {year} wpływa{" "}
              {pct(plan.inYearShare)}
            </>
          }
          padded={false}
        >
          <SalesPlan plan={plan} />
        </Card>

        <Card
          title="Lejek sprzedaży i cele KPI"
          description={`Konwersje z celów KPI: ${num(targets.conv_meeting_analysis ?? null, 0)}% spotkań kończy się analizą, ${num(targets.conv_analysis_contract ?? null, 0)}% analiz — umową`}
          padded={false}
          action={
            <Link href="/kpi" className="link text-[12.5px]">
              Cele KPI →
            </Link>
          }
        >
          {steps ? <Funnel steps={steps} /> : <p className="p-5 text-[13px] text-ink-soft">Brak konwersji w celach KPI — ustaw je w module KPI.</p>}
          <Pipeline opps={view.opps} firstQuarter={plan.quarters[0].signed} />
        </Card>
      </div>

      <Card title={`Cele wskaźników na ${year}`} description="Budżet dziś i wartość, którą daje wybrany plan" className="mt-6" padded={false}>
        <Targets budget={r} plan={plan} subcontractorShare={a.subcontractorShare} median={median.value} />
      </Card>

      <Card
        title="Rekomendowane działania"
        description={`Kolejność według wpływu na wynik · liczby dla planu „${PLAN_PRESETS[RECOMMENDED_PLAN].label}”`}
        className="mt-6"
        padded={false}
      >
        <Actions
          budget={r}
          plan={recommended}
          reference={columns.find((c) => c.key === "SPRZEDAZ")!.plan}
          effects={leverEffects(input, PLAN_PRESETS[RECOMMENDED_PLAN].levers, median.value)}
          funnelSteps={funnel(recommended.contracts ?? Number.NaN, targets)}
          raise={{ pct: a.raisePct, from: a.raiseFromMonth }}
          subcontractorShare={a.subcontractorShare}
          median={median.value}
          year={year}
          openingKnown={r.cash.openingKnown}
        />
      </Card>
    </FinanceShell>
  );
}

// ── Porównanie scenariuszy ───────────────────────────────────────────────────

function leverText(l: PlanLevers, budget: BudgetResult, raise: { pct: number; from: number }) {
  return {
    price: l.priceUp ? `${l.priceUp > 0 ? "+" : ""}${pct(l.priceUp)}` : "bez zmian",
    advance: pct(l.advance),
    bonus: l.bonusFromSurplus ? "tylko z nadwyżki ponad cel" : `jak w budżecie (${zlc(budget.team.annualBonus)})`,
    raises: l.holdRaises || raise.pct === 0 ? "wstrzymane" : `${pct(raise.pct)} od ${MONTH_GEN[raise.from - 1]}`,
    opex: l.opexCut ? `−${pct(l.opexCut)}` : "jak w budżecie",
  };
}

function Scenarios({
  columns,
  selected,
  href,
  budget,
  raise,
}: {
  columns: Column[];
  selected: string;
  href: (key: string) => string;
  budget: BudgetResult;
  raise: { pct: number; from: number };
}) {
  const cell = (key: string) => (key === selected ? "bg-accent-soft" : "");
  const rows: { label: string; value: (p: Plan) => ReactNode; strong?: boolean; section?: string }[] = [
    { section: "Założenia", label: "Honoraria w nowych umowach", value: (p) => leverText(p.levers, budget, raise).price },
    { label: "Zaliczka przy podpisaniu", value: (p) => leverText(p.levers, budget, raise).advance },
    { label: "Premie", value: (p) => leverText(p.levers, budget, raise).bonus },
    { label: "Podwyżki wynagrodzeń", value: (p) => leverText(p.levers, budget, raise).raises },
    { label: "Koszty operacyjne", value: (p) => leverText(p.levers, budget, raise).opex },
    { section: "Wynik roku", label: "Nowe umowy do podpisania (netto)", value: (p) => zlc(p.sales), strong: true },
    {
      label: "Liczba umów",
      value: (p) => (p.contracts === null ? "—" : `≈ ${contractsText(p.contracts)} po ${zlc(p.avgContract ?? 0)}`),
    },
    { label: "Przychody netto", value: (p) => zlc(p.result.totals.revenue) },
    { label: "Koszty zespołu i operacyjne", value: (p) => zlc(p.result.totals.payroll + p.result.totals.bonusAccrual + p.result.totals.fixed) },
    { label: "EBITDA", value: (p) => zlc(p.result.totals.ebitda) },
    { label: "EBIT", value: (p) => `${zlc(p.result.totals.ebit)} · ${pct(p.result.totals.ebitMargin)}`, strong: true },
    { label: "Wynik netto", value: (p) => zlc(p.result.totals.profit), strong: true },
    { label: "Najniższe saldo", value: (p) => `${zlc(p.result.cash.min)} (${MONTH_NAME[p.result.cash.minMonth - 1]})` },
    {
      label: "Na plus (wynik netto ≥ 0) wystarczy",
      value: (p) =>
        `${zlc(p.salesToBreakEven)}${p.contractsToBreakEven !== null ? ` · ≈ ${contractsText(p.contractsToBreakEven)}` : ""}`,
    },
  ];
  return (
    <div className="overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th />
            {columns.map((c) => (
              <th key={c.key} className={`num ${cell(c.key)}`}>
                <Link href={href(c.key)} scroll={false} className="link">
                  {c.label}
                </Link>
                {c.key === RECOMMENDED_PLAN && (
                  <span className="ml-2 align-middle">
                    <Pill tone="accent">rekomendowany</Pill>
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => [
            row.section ? (
              <tr key={`s-${row.section}`}>
                <td colSpan={columns.length + 1} className="eyebrow bg-surface-2 !py-2">
                  {row.section}
                </td>
              </tr>
            ) : null,
            <tr key={row.label}>
              <td className={row.strong ? "font-semibold" : ""}>{row.label}</td>
              {columns.map((c) => (
                <td key={c.key} className={`num whitespace-nowrap ${row.strong ? "font-semibold" : ""} ${cell(c.key)}`}>
                  {row.value(c.plan)}
                </td>
              ))}
            </tr>,
          ])}
        </tbody>
      </table>
    </div>
  );
}

function CustomForm({ year, levers, median }: { year: number; levers: PlanLevers; median: { value: number | null; count: number } }) {
  const input = (name: string, label: string, value: number, suffix: string, hint?: string) => (
    <div className="w-36">
      <label htmlFor={name} className="eyebrow mb-1 block" title={hint}>
        {label} ({suffix})
      </label>
      <input id={name} name={name} inputMode="decimal" defaultValue={String(Math.round(value * 1000) / 10).replace(".", ",")} className="field" />
    </div>
  );
  return (
    <details className="mt-3 rounded-[3px] border border-line bg-surface">
      <summary className="cursor-pointer px-5 py-3 text-[13px] font-semibold">Przelicz z własnymi założeniami</summary>
      <form action="/finance/plan" className="flex flex-wrap items-end gap-3 border-t border-line px-5 py-4">
        <input type="hidden" name="rok" value={year} />
        <input type="hidden" name="plan" value="wlasny" />
        {input("honoraria", "Honoraria", levers.priceUp, "+%")}
        {input("zaliczka", "Zaliczka", levers.advance, "%")}
        {input("koszty", "Koszty operacyjne", levers.opexCut, "−%")}
        <div className="w-44">
          <label htmlFor="umowa" className="eyebrow mb-1 block">
            Średnia umowa (zł netto)
          </label>
          <input
            id="umowa"
            name="umowa"
            inputMode="numeric"
            defaultValue={levers.avgContract ? String(Math.round(levers.avgContract)) : ""}
            placeholder={median.value ? String(Math.round(median.value)) : "np. 400000"}
            title={median.value ? `Puste = mediana ${median.count} umów z budżetu` : undefined}
            className="field"
          />
        </div>
        <label className="flex items-center gap-2 pb-2 text-[13px]">
          <input type="checkbox" name="premie" value="nadwyzka" defaultChecked={levers.bonusFromSurplus} className="h-4 w-4 accent-black" />
          Premie z nadwyżki
        </label>
        <label className="flex items-center gap-2 pb-2 text-[13px]">
          <input type="checkbox" name="podwyzki" value="wstrzymane" defaultChecked={levers.holdRaises} className="h-4 w-4 accent-black" />
          Wstrzymaj podwyżki
        </label>
        <button type="submit" className="btn btn-secondary">
          Przelicz
        </button>
      </form>
    </details>
  );
}

// ── Plan sprzedaży i lejek ───────────────────────────────────────────────────

function SalesPlan({ plan }: { plan: Plan }) {
  const q = plan.quarters;
  const total = (f: (x: (typeof q)[number]) => number) => q.reduce((s, x) => s + f(x), 0);
  const k = (v: number) => (Math.abs(v) < 50 ? "–" : (v / 1000).toLocaleString("pl-PL", { minimumFractionDigits: 0, maximumFractionDigits: 0 }));
  const rows: { label: string; values: ReactNode[]; year: ReactNode; strong?: boolean; negative?: (i: number) => boolean }[] = [
    { label: "Udział sprzedaży", values: q.map((x) => pct(x.share)), year: "100%" },
    { label: "Umowy do podpisania (netto)", values: q.map((x) => k(x.signed)), year: k(plan.sales), strong: true },
    {
      label: "Liczba umów",
      values: q.map((x) => num(x.contracts)),
      year: plan.contracts === null ? "—" : num(plan.contracts),
    },
    { label: "Wpływy z nowych umów", values: q.map((x) => k(x.newInflow)), year: k(total((x) => x.newInflow)) },
    { label: "Wpływy z umów w budżecie", values: q.map((x) => k(x.baseInflow)), year: k(total((x) => x.baseInflow)) },
    { label: "Przychody razem", values: q.map((x) => k(x.revenue)), year: k(total((x) => x.revenue)), strong: true },
    { label: "EBIT narastająco", values: q.map((x) => k(x.ebitCumulative)), year: k(plan.result.totals.ebit), strong: true, negative: (i) => q[i].ebitCumulative < 0 },
    { label: "Saldo na koniec kwartału", values: q.map((x) => k(x.cashEnd)), year: k(plan.result.cash.end), negative: (i) => q[i].cashEnd < 0 },
  ];
  return (
    <div className="overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th>Tys. zł</th>
            {q.map((x) => (
              <th key={x.label} className="num">
                {x.label}
              </th>
            ))}
            <th className="num bg-accent">Rok</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td className={row.strong ? "font-semibold" : ""}>{row.label}</td>
              {row.values.map((v, i) => (
                <td key={i} className={`num ${row.strong ? "font-semibold" : ""} ${row.negative?.(i) ? "text-crit" : ""}`}>
                  {v}
                </td>
              ))}
              <td className="num bg-accent-soft font-semibold">{row.year}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Funnel({ steps }: { steps: NonNullable<ReturnType<typeof funnel>> }) {
  return (
    <div className="overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th>Potrzeba</th>
            <th className="num">Rok</th>
            <th className="num">Kwartał</th>
            <th className="num">Tydzień</th>
            <th className="num">Cel KPI</th>
            <th>Ocena</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((s) => {
            const ok = s.kpiTarget !== null && s.kpiTarget >= s.perYear;
            return (
              <tr key={s.key}>
                <td className="font-semibold">{s.label}</td>
                <td className="num font-semibold">{s.perYear}</td>
                <td className="num">{num(s.perQuarter)}</td>
                <td className="num">{num(s.perWeek)}</td>
                <td className="num">{s.kpiTarget === null ? "—" : num(s.kpiTarget, 0)}</td>
                <td className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-2 text-[12.5px]">
                    <ToneIcon tone={ok ? "good" : "warn"} />
                    {ok ? "cel KPI wystarcza" : `podnieś cel do ${s.perYear}`}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Pipeline({ opps, firstQuarter }: { opps: { stage: string; value: number | null; probability: number }[]; firstQuarter: number }) {
  const open = opps.filter((o) => o.stage !== "UMOWA");
  const value = open.reduce((s, o) => s + (o.value ?? 0), 0);
  const weighted = open.reduce((s, o) => s + (o.value ?? 0) * o.probability, 0);
  const missing = open.filter((o) => o.value === null).length;
  const cover = ratio(weighted, firstQuarter);
  const tone: Tone = cover === null ? "info" : cover >= 1 ? "good" : "warn";
  return (
    <p className="flex items-start gap-2 border-t border-line px-5 py-3 text-[12.5px] text-ink-soft">
      <ToneIcon tone={tone} />
      <span>
        Otwarte szanse w CRM: <strong>{open.length}</strong> o wartości {zlc(value)}, ważone etapem {zlc(weighted)}
        {missing > 0 ? ` (${missing} bez wartości)` : ""}. Plan na I kw.: {zlc(firstQuarter)}
        {cover !== null ? ` — lejek pokrywa ${pct(cover)}` : ""}.
      </span>
    </p>
  );
}

// ── Cele wskaźników ──────────────────────────────────────────────────────────

function Targets({ budget, plan, subcontractorShare, median }: { budget: BudgetResult; plan: Plan; subcontractorShare: number; median: number | null }) {
  const p = plan.result;
  const team = (x: BudgetResult) => x.totals.payroll + x.totals.bonusAccrual;
  const fixedPart = (x: BudgetResult) => team(x) + x.totals.fixed + x.totals.depreciation;
  const dscr = (x: BudgetResult) => (x.totals.loanService > 0 ? x.totals.ebitda / x.totals.loanService : null);
  const safety = (x: BudgetResult) => ratio(x.totals.revenue - x.target.breakEvenRevenue, x.totals.revenue);
  const rows: { label: string; now: string; goal: string; how: string }[] = [
    { label: "Przychody netto", now: zlc(budget.totals.revenue), goal: `≥ ${zlc(p.totals.revenue)}`, how: "Wynik i wskaźniki · co kwartał wobec planu" },
    { label: "Nowe umowy (wartość netto)", now: "—", goal: `≥ ${zlc(plan.sales)}`, how: `w I kw. ${zlc(plan.quarters[0].signed)} · Lejek: etap Umowa` },
    { label: "Średnia wartość nowej umowy", now: median === null ? "—" : zlc(median), goal: plan.avgContract === null ? "—" : `≥ ${zlc(plan.avgContract)}`, how: "honorarium netto w ofercie" },
    { label: "Zaliczka w nowych umowach", now: "—", goal: `≥ ${pct(plan.levers.advance)}`, how: "Karta umowy: zaliczka i płatności etapowe" },
    { label: "Marża na projektach", now: pct(budget.totals.grossMargin), goal: `≥ ${pct(1 - subcontractorShare)}`, how: "podwykonawcy ≤ udział z założeń" },
    { label: "Marża EBITDA", now: pct(budget.totals.ebitdaMargin), goal: `≥ ${pct(p.totals.ebitdaMargin)}`, how: "EBITDA ÷ przychody" },
    { label: "Marża EBIT", now: pct(budget.totals.ebitMargin), goal: `≥ ${pct(p.target.margin)}`, how: "EBIT ÷ przychody · cel zarządu" },
    { label: "Wynik netto", now: zlc(budget.totals.profit), goal: `≥ ${zlc(p.totals.profit)}`, how: "po odsetkach i CIT" },
    { label: "Wskaźnik płacowy", now: pct(ratio(team(budget), budget.totals.revenue)), goal: `≤ ${pct(ratio(team(p), p.totals.revenue))}`, how: "(wynagrodzenia + premie) ÷ przychody" },
    {
      label: "Koszty stałe do przychodów",
      now: pct(ratio(fixedPart(budget), budget.totals.revenue)),
      goal: `≤ ${pct(1 - subcontractorShare - p.target.margin)}`,
      how: "(zespół + koszty operacyjne) ÷ przychody",
    },
    {
      label: "Przychód na etat",
      now: zlc(budget.totals.revenue / Math.max(budget.team.fte, 1e-9)),
      goal: `≥ ${zlc(p.totals.revenue / Math.max(p.team.fte, 1e-9))}`,
      how: `przychody ÷ ${num(p.team.fte)} etatu`,
    },
    { label: "Margines bezpieczeństwa", now: pct(safety(budget)), goal: `≥ ${pct(safety(p))}`, how: "(przychody − próg rentowności) ÷ przychody" },
    {
      label: "Pokrycie rat kredytów (DSCR)",
      now: num(dscr(budget), 2),
      goal: "≥ 1,2",
      how: `EBITDA ÷ raty · wymóg banku · w planie ${num(dscr(p), 2)}`,
    },
    {
      label: "Najniższe saldo",
      now: zlc(budget.cash.min),
      goal: p.cash.min < 0 ? `≥ 0 zł z linią ${zlc(-p.cash.min)}` : "≥ 0 zł",
      how: "gotówka na koniec każdego miesiąca",
    },
  ];
  return (
    <div className="overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th>Wskaźnik</th>
            <th className="num">Budżet dziś</th>
            <th className="num">Cel</th>
            <th>Jak liczony i gdzie śledzić</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td className="font-semibold">{row.label}</td>
              <td className="num whitespace-nowrap">{row.now}</td>
              <td className="num whitespace-nowrap font-semibold">{row.goal}</td>
              <td className="text-[12px] text-ink-soft">{row.how}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Działania ────────────────────────────────────────────────────────────────

function Actions({
  budget,
  plan,
  reference,
  effects,
  funnelSteps,
  raise,
  subcontractorShare,
  median,
  year,
  openingKnown,
}: {
  budget: BudgetResult;
  plan: Plan;
  reference: Plan;
  effects: ReturnType<typeof leverEffects>;
  funnelSteps: ReturnType<typeof funnel>;
  raise: { pct: number; from: number };
  subcontractorShare: number;
  median: number | null;
  year: number;
  openingKnown: boolean;
}) {
  const items: { title: string; detail: ReactNode; effect?: string; href?: string }[] = [];
  const ceil = (v: number | null) => (v === null ? null : Math.ceil(v - 1e-9));

  const noPayments = budget.projects.filter((p) => p.project.status === "W_REALIZACJI" && p.probability > 0 && p.plan === 0).length;
  const newNoValue = budget.projects.filter((p) => p.project.status === "NOWY" && !p.scheduled && !(p.contractValue && p.contractValue > 0)).length;
  if (noPayments + newNoValue > 0) {
    items.push({
      title: "Uzupełnij harmonogramy płatności w budżecie",
      detail: `${noPayments ? `${noPayments} proj. w realizacji nie ma żadnej płatności w ${year}` : ""}${noPayments && newNoValue ? ", a " : ""}${
        newNoValue ? `${newNoValue} nowych nie ma wartości umowy` : ""
      }. Każda złotówka z nich w ${year} zmniejsza plan sprzedaży.`,
      href: "/finance/projekty",
    });
  }
  if (budget.unscheduled.count > 0 && plan.sales > 0) {
    items.push({
      title: "Domknij w I kwartale szanse już wpisane w budżet",
      detail: `${budget.unscheduled.count} proj. za ${zlc(budget.unscheduled.value)} netto nie ma harmonogramu (dziś ważone ${zlc(budget.unscheduled.weightedValue)}). Podpisane z zaliczką pokryją ${pct(
        budget.unscheduled.value / plan.sales,
      )} planu sprzedaży.`,
      effect: zlc(budget.unscheduled.value),
    });
  }
  if (funnelSteps) {
    const [meetings, analyses, contracts] = funnelSteps;
    items.push({
      title: `Rytm sprzedaży: ${contractsText(contracts.perYear)} w roku, ${num(meetings.perWeek)} spotkania tygodniowo`,
      detail: `${meetings.perYear} spotkań → ${analyses.perYear} analiz chłonności → ${contractsText(contracts.perYear)} (${ceil(plan.quarters[0].contracts) ?? "—"} w I kw.). Cele KPI dziś: ${num(
        meetings.kpiTarget,
        0,
      )} / ${num(analyses.kpiTarget, 0)} / ${num(contracts.kpiTarget, 0)} — podnieś je.`,
      href: "/kpi",
    });
  }

  const effectText: Record<string, (e: (typeof effects)[number]) => { title: string; detail: string }> = {
    bonusFromSurplus: (e) => ({
      title: `Premie tylko z nadwyżki ponad ${pct(budget.target.margin)}`,
      detail: `Pula ${zlc(e.costSaved)} wypłacana dopiero, gdy EBIT przekroczy cel — premie same się finansują.`,
    }),
    advance: () => ({
      title: `Zaliczka ${pct(plan.levers.advance)} i płatności etapowe w każdej umowie`,
      detail: `Z 1 zł umowy w ${year} wpływa ${pct(plan.inYearShare)} zamiast ${pct(reference.inYearShare)}.`,
    }),
    holdRaises: (e) => ({
      title: `Podwyżki ${pct(raise.pct)} — dopiero po sprzedaży z I półrocza`,
      detail: `W budżecie od ${MONTH_GEN[raise.from - 1]}; koszt w ${year}: ${zlc(e.costSaved)}.`,
    }),
    opexCut: (e) => {
      const top = (Object.entries(budget.fixedByCategory) as [keyof typeof COST_CATEGORY_LABEL, number][])
        .filter(([c, v]) => c !== "KREDYTY" && v > 0)
        .sort((x, y) => y[1] - x[1])
        .slice(0, 3)
        .map(([c, v]) => `${COST_CATEGORY_LABEL[c].toLowerCase()} ${zlc(v * 12)}`);
      return {
        title: `Koszty operacyjne −${pct(plan.levers.opexCut)}`,
        detail: `Oszczędność ${zlc(e.costSaved)} rocznie. Największe pozycje: ${top.join(", ")}.`,
      };
    },
  };
  for (const e of [...effects].sort((x, y) => y.salesSaved - x.salesSaved)) {
    const t = effectText[e.key]?.(e);
    if (t && e.salesSaved > 0) items.push({ ...t, effect: `−${zlc(e.salesSaved)} sprzedaży` });
  }

  if (plan.levers.priceUp > 0 && median !== null && Number.isFinite(plan.sales)) {
    const before = ceil(plan.sales / median);
    const after = ceil(plan.contracts);
    items.push({
      title: `Honoraria w nowych ofertach +${pct(plan.levers.priceUp)}`,
      detail: `Ta sama sprzedaż z mniejszej liczby umów: ${after} zamiast ${before}. Mediana umowy w budżecie: ${zlc(median)} netto.`,
      effect: before !== null && after !== null && before > after ? `−${contractsText(before - after)}` : undefined,
    });
  }

  const cash = plan.result.cash;
  if (cash.min < 0) {
    items.push({
      title: `Zabezpiecz płynność do ${MONTH_GEN[cash.minMonth - 1]}`,
      detail: `Nowe umowy płacą z opóźnieniem — saldo spada do ${zlc(cash.min)}. Linia kredytowa albo faktoring na ${zlc(-cash.min)}${
        openingKnown ? "" : "; wpisz saldo na 1 stycznia"
      }.`,
      effect: zlc(-cash.min),
    });
  }

  const fte = Math.max(budget.team.fte, 1e-9);
  const perFte = (budget.totals.payroll + budget.totals.bonusAccrual) / fte;
  items.push({
    title: "Koniec marca: przegląd zarządu",
    detail: `Jeśli w I kw. podpiszecie mniej niż połowę planu (${zlc(plan.quarters[0].signed / 2)}), cel wymaga decyzji o kosztach zespołu: etat to średnio ${zlc(
      perFte,
    )} rocznie, czyli ${zlc(perFte / (1 - subcontractorShare - budget.target.margin))} przychodów przy marży ${pct(budget.target.margin)}. Co miesiąc wpisuj wykonanie.`,
    href: "/finance/kontrola",
  });

  return (
    <ol className="divide-y divide-line">
      {items.map((item, i) => (
        <li key={item.title} className="flex items-start gap-4 px-5 py-3.5">
          <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] bg-ink text-[12px] font-bold text-white">{i + 1}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold">
              {item.href ? (
                <Link href={item.href} className="link">
                  {item.title}
                </Link>
              ) : (
                item.title
              )}
            </p>
            <p className="mt-0.5 text-[12.5px] leading-snug text-ink-soft">{item.detail}</p>
          </div>
          {item.effect && <span className="shrink-0 whitespace-nowrap text-[12.5px] font-semibold">{item.effect}</span>}
        </li>
      ))}
    </ol>
  );
}
