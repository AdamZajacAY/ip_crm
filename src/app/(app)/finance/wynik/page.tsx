import Link from "next/link";
import { FinanceShell, Stat, ToneIcon } from "@/components/finance/FinanceShell";
import { Card, EmptyState } from "@/components/ui/primitives";
import { profitBridge, scenarioToQuery, type BudgetResult, type MonthRow } from "@/lib/finance/model";
import {
  FIX_LABEL,
  QUARTERS,
  cashFlowStatement,
  incomeStatement,
  indicators,
  periodValue,
  type StatementRow,
} from "@/lib/finance/ratios";
import { formatMoney } from "@/lib/format";
import { financePage, type FinanceSearch } from "@/server/finance/page";

export const dynamic = "force-dynamic";

const zl = (v: number) => formatMoney(v);
const zlc = (v: number) => formatMoney(v, true);
const pct = (v: number | null) => (v === null ? "—" : `${(Math.round(v * 1000) / 10).toLocaleString("pl-PL")}%`);
/** Tabele w tysiącach złotych (jednostka w opisie karty). */
const k = (v: number) => (Math.abs(v) < 50 ? "–" : (v / 1000).toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const signed = (v: number) => (Math.round(v) > 0 ? `+${zl(v)}` : zl(v));

export default async function FinanceResultPage({ searchParams }: { searchParams: Promise<FinanceSearch> }) {
  const { view, shell } = await financePage(searchParams);
  if (!view.budget) {
    return (
      <FinanceShell tab="wynik" {...shell}>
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
  const input = view.budget.input;
  const need = Math.max(0, -r.cash.min);
  const bridge = profitBridge(input, r.scenario);
  const csv = `/api/finance/export?${new URLSearchParams({ tabela: "wynik", rok: String(view.year), ...scenarioToQuery(r.scenario) })}`;
  const groups = indicators(r, input.assumptions.subcontractorShare).reduce<Record<string, ReturnType<typeof indicators>>>((acc, i) => {
    (acc[i.group] ??= []).push(i);
    return acc;
  }, {});

  const zeroReason: Partial<Record<keyof typeof FIX_LABEL, string>> = {
    loans: r.basis.interestEntered
      ? undefined
      : "EBITDA i EBIT są już bez rat. Wynik netto zmieni się po wpisaniu odsetek — do tego czasu liczy ostrożnie całe raty.",
    depreciation: r.basis.depreciationEntered ? undefined : "Nie wpisano — przyjęto 0 zł.",
    tax: t.ebt <= 0 ? "Strata przed opodatkowaniem — podatek 0 zł." : undefined,
  };

  return (
    <FinanceShell tab="wynik" {...shell}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="Przychody netto" value={zlc(t.revenue)} hint={`marża na projektach ${pct(t.grossMargin)}`} />
        <Stat label="EBITDA" value={zlc(t.ebitda)} hint={`marża ${pct(t.ebitdaMargin)}`} tone={t.ebitda < 0 ? "crit" : "good"} />
        <Stat
          label="EBIT"
          value={zlc(t.ebit)}
          hint={`marża ${pct(t.ebitMargin)} · cel ${pct(r.target.margin)}`}
          tone={t.ebitMargin === null ? "info" : t.ebit < 0 ? "crit" : t.ebitMargin < r.target.margin ? "warn" : "good"}
        />
        <Stat label="Wynik netto" value={zlc(t.profit)} hint={`marża ${pct(t.margin)}`} tone={t.profit < 0 ? "crit" : "good"} />
        <Stat label="Przepływy operacyjne" value={zlc(t.cfo)} hint={`raty kredytów ${zlc(t.loanService)}`} tone={t.cfo < 0 ? "crit" : "good"} />
        <Stat
          label="Zapotrzebowanie na gotówkę"
          value={zlc(need)}
          hint={need > 0 ? "najniższe saldo poniżej zera" : "saldo dodatnie cały rok"}
          tone={need > 0 ? "crit" : "good"}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 2xl:grid-cols-2">
        <Card
          title="Rachunek wyników"
          description="Tys. zł, netto · najedź na kwotę, żeby zobaczyć pełną"
          padded={false}
          action={
            <a href={csv} download className="link text-[12.5px]">
              CSV z miesiącami
            </a>
          }
        >
          <Statement rows={incomeStatement(r)} result={r} share />
        </Card>
        <Card title="Przepływy pieniężne" description="Tys. zł · gotówka: premie przy wypłacie, raty kredytów, CIT miesiąc później" padded={false}>
          <Statement rows={cashFlowStatement(r)} result={r} />
        </Card>
      </div>

      <Card title="Wskaźniki" className="mt-6" padded={false}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Wskaźnik</th>
                <th className="num">Wartość</th>
                <th>Ocena</th>
                <th>Jak liczony</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(groups).map(([group, list]) => [
                <tr key={group}>
                  <td colSpan={4} className="eyebrow bg-surface-2 !py-2">
                    {group}
                  </td>
                </tr>,
                ...list.map((i) => (
                  <tr key={i.label}>
                    <td className="font-semibold">{i.label}</td>
                    <td className="num whitespace-nowrap font-semibold">{i.value}</td>
                    <td className="whitespace-nowrap">
                      {i.tone && i.verdict ? (
                        <span className="inline-flex items-center gap-2 text-[12.5px]">
                          <ToneIcon tone={i.tone} />
                          {i.verdict}
                        </span>
                      ) : null}
                    </td>
                    <td className="text-[12px] text-ink-soft">{i.formula}</td>
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        title="Od wyniku arkusza do wyniku CRM"
        description="Błędy logiki arkusza, które CRM poprawia — każda poprawka osobno"
        className="mt-6"
        padded={false}
      >
        <table className="tbl">
          <tbody>
            <tr>
              <td className="font-semibold">Wynik liczony jak w arkuszu</td>
              <td className="num whitespace-nowrap font-semibold">{zl(bridge.sheet)}</td>
            </tr>
            {bridge.steps.map((step) => {
              const zero = Math.round(step.delta) === 0;
              return (
                <tr key={step.key}>
                  <td>
                    <span className="font-semibold">{FIX_LABEL[step.key].label}</span>
                    <span className="mt-0.5 block max-w-3xl text-[12px] leading-snug text-ink-soft">
                      {zero && zeroReason[step.key] ? zeroReason[step.key] : FIX_LABEL[step.key].why}
                    </span>
                  </td>
                  <td className={`num whitespace-nowrap ${zero ? "text-muted" : ""}`}>{zero ? "0 zł" : signed(step.delta)}</td>
                </tr>
              );
            })}
            <tr className="bg-accent-soft">
              <td className="font-semibold">Wynik netto w CRM</td>
              <td className="num whitespace-nowrap font-semibold">{zl(bridge.crm)}</td>
            </tr>
          </tbody>
        </table>
      </Card>
    </FinanceShell>
  );
}

function Statement({ rows, result, share = false }: { rows: StatementRow[]; result: BudgetResult; share?: boolean }) {
  const months = (list: readonly number[]): MonthRow[] => list.map((m) => result.months[m - 1]);
  const revenue = result.totals.revenue;
  return (
    <div className="overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th>Pozycja</th>
            {QUARTERS.map((q) => (
              <th key={q.label} className="num !px-2">
                {q.label}
              </th>
            ))}
            <th className="num bg-accent">Rok</th>
            {share && <th className="num">% przych.</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const year = periodValue(row, result.months);
            const strong = row.kind !== "line";
            return (
              <tr key={row.key} className={row.kind === "total" ? "border-t-2 border-ink" : ""}>
                <td className={`min-w-[190px] ${strong ? "font-semibold" : ""}`}>
                  {row.label}
                  {row.hint && <span className="block text-[11px] font-normal text-muted">{row.hint}</span>}
                </td>
                {QUARTERS.map((q) => {
                  const v = periodValue(row, months(q.months));
                  return (
                    <td key={q.label} className={`num !px-2 ${strong ? "font-semibold" : ""} ${strong && v < 0 ? "text-crit" : ""}`} title={zl(v)}>
                      {k(v)}
                    </td>
                  );
                })}
                <td className={`num bg-accent-soft font-semibold ${strong && year < 0 ? "text-crit" : ""}`} title={zl(year)}>
                  {k(year)}
                </td>
                {share && <td className="num text-ink-soft">{revenue > 0 && !row.balance ? pct(year / revenue) : "—"}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
