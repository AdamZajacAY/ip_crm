import Link from "next/link";
import { CashChart, MonthlyFlowChart } from "@/components/finance/FinanceCharts";
import { FinanceShell, Stat } from "@/components/finance/FinanceShell";
import { Card, EmptyState } from "@/components/ui/primitives";
import { MONTH_GEN, MONTH_IN, MONTHS } from "@/lib/finance/dict";
import type { MonthRow } from "@/lib/finance/model";
import { formatMoney } from "@/lib/format";
import { financePage, type FinanceSearch } from "@/server/finance/page";

export const dynamic = "force-dynamic";

const zl = (v: number) => formatMoney(v);
const zlc = (v: number) => formatMoney(v, true);
const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
/** Tabela miesięczna w tysiącach złotych (jednostka w opisie karty) — inaczej 13 kolumn nie mieści się na ekranie. */
const k = (v: number) => (v / 1000).toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Marża miesiąca bez wpływów potrafi wynosić −4000% — poniżej −100% to już tylko szum. */
const pctCell = (v: number) => (v < -1 ? "< −100%" : pct(v));

type Row = { label: string; hint?: string; value: (m: MonthRow) => number | null; total: number | null; strong?: boolean; percent?: boolean; sign?: boolean };

export default async function FinanceForecastPage({ searchParams }: { searchParams: Promise<FinanceSearch> }) {
  const { view, shell } = await financePage(searchParams);
  if (!view.budget) {
    return (
      <FinanceShell tab="prognoza" {...shell}>
        <EmptyState title="Nie ma jeszcze budżetu">
          <Link href="/finance/import" className="link font-semibold text-ink">
            Wczytaj budżet
          </Link>
        </EmptyState>
      </FinanceShell>
    );
  }

  const r = view.result;
  const t = r.totals;
  const a = view.budget.input.assumptions;
  const rows: Row[] = [
    { label: "Przychody netto", value: (m) => m.revenue, total: t.revenue, strong: true },
    { label: "Podwykonawcy (branże)", hint: `${pct(a.subcontractorShare)} wpływów`, value: (m) => m.subcontractors, total: t.subcontractors },
    { label: "Wynagrodzenia z narzutami", hint: a.raisePct ? `+${pct(a.raisePct)} od ${MONTH_GEN[a.raiseFromMonth - 1]}` : undefined, value: (m) => m.payroll, total: t.payroll },
    { label: "Premie (koszt 1/12)", value: (m) => m.bonusAccrual, total: t.bonusAccrual },
    { label: "Koszty operacyjne", hint: "bez rat kredytów", value: (m) => m.fixed, total: t.fixed },
    { label: "EBITDA", value: (m) => m.ebitda, total: t.ebitda, strong: true, sign: true },
    { label: "Amortyzacja i odsetki", value: (m) => m.depreciation + m.interest, total: t.depreciation + t.interest },
    { label: "Podatek dochodowy (CIT)", value: (m) => m.tax, total: t.tax },
    { label: "Wynik netto", value: (m) => m.profit, total: t.profit, strong: true, sign: true },
    { label: "Marża netto", value: (m) => m.margin, total: t.margin, percent: true },
    { label: "Raty kredytów (gotówka)", value: (m) => m.loanService, total: t.loanService },
    { label: "Wypłata premii (gotówka)", hint: `wypłata ${MONTH_IN[a.bonusPayMonth - 1]}`, value: (m) => m.bonusCash, total: t.bonusCash },
    { label: "Saldo gotówki na koniec miesiąca", value: (m) => m.cash, total: r.cash.end, strong: true, sign: true },
  ];

  return (
    <FinanceShell tab="prognoza" {...shell}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Przychody potrzebne do celu marży EBIT" value={zlc(r.target.requiredRevenue)} hint={`cel ${pct(r.target.margin)} · koszty stałe ÷ (1 − podwykonawcy − marża)`} />
        <Stat label="Przychody w scenariuszu" value={zlc(t.revenue)} hint={`${pct(t.revenue / (r.target.requiredRevenue || 1))} potrzebnych`} tone={r.target.gap > 0 ? "warn" : "good"} />
        <Stat
          label="Saldo na koniec roku"
          value={zlc(r.cash.end)}
          hint={r.cash.firstNegativeMonth ? `poniżej zera od ${MONTH_GEN[r.cash.firstNegativeMonth - 1]}` : "dodatnie cały rok"}
          tone={r.cash.end < 0 ? "crit" : "good"}
        />
        <Stat label="Przesunięte na kolejny rok" value={zlc(t.movedNextYear)} hint="płatności wypadające za grudzień" />
      </div>

      <Card title="Miesiąc po miesiącu" className="mt-6" padded={false} description="Kwoty w tysiącach złotych. Najedź na wartość, żeby zobaczyć pełną kwotę.">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th className="sticky left-0 bg-surface">Pozycja</th>
                {MONTHS.map((m) => (
                  <th key={m} className="num !px-2">
                    {m}
                  </th>
                ))}
                <th className="num bg-accent">Rok</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td className={`sticky left-0 min-w-[170px] bg-surface ${row.strong ? "font-semibold" : ""}`}>
                    {row.label}
                    {row.hint && <span className="block text-[11px] font-normal text-muted">{row.hint}</span>}
                  </td>
                  {r.months.map((m) => {
                    const v = row.value(m);
                    return (
                      <td
                        key={m.month}
                        className={`num !px-2 ${row.strong ? "font-semibold" : ""} ${row.sign && v !== null && v < 0 ? "text-crit" : ""}`}
                        title={v === null ? undefined : row.percent ? pct(v) : zl(v)}
                      >
                        {v === null ? "—" : row.percent ? pctCell(v) : v === 0 ? "–" : k(v)}
                      </td>
                    );
                  })}
                  <td
                    className={`num bg-accent-soft font-semibold ${row.sign && (row.total ?? 0) < 0 ? "text-crit" : ""}`}
                    title={row.total === null ? undefined : row.percent ? pct(row.total) : zl(row.total)}
                  >
                    {row.total === null ? "—" : row.percent ? pctCell(row.total) : row.total === 0 ? "–" : k(row.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-[11.5px] text-muted">
          Kwoty netto (bez VAT). Wynik memoriałowo (premie po 1/12), saldo kasowo: premie w miesiącu wypłaty, raty kredytów, zaliczki CIT miesiąc
          później. Wynagrodzenia płatne w miesiącu naliczenia.
        </p>
      </Card>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title="Przychody i koszty">
          <MonthlyFlowChart months={r.months} />
        </Card>
        <Card title="Saldo gotówki">
          <CashChart opening={r.cash.opening} cash={r.months.map((m) => m.cash)} />
        </Card>
      </div>
    </FinanceShell>
  );
}
