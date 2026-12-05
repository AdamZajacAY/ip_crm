import Link from "next/link";
import { BudgetLineRow } from "@/components/finance/BudgetLineRow";
import { FinanceShell, Stat, financeHref } from "@/components/finance/FinanceShell";
import { Card, EmptyState } from "@/components/ui/primitives";
import { lineStatusView, type BudgetLineRow as Line } from "@/lib/finance/budgets";
import { ACTUAL_KIND_LABEL, MONTH_GEN, MONTHS, plural } from "@/lib/finance/dict";
import { BASE_SCENARIO } from "@/lib/finance/model";
import { formatMoney } from "@/lib/format";
import { financePage, type FinanceSearch } from "@/server/finance/page";

export const dynamic = "force-dynamic";

const zl = (v: number) => formatMoney(v);
const zlc = (v: number) => formatMoney(v, true);
/** Tabela miesięczna w tysiącach złotych — jednostka w opisie karty. */
const k = (v: number) => (v / 1000).toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default async function FinanceBudgetsPage({ searchParams }: { searchParams: Promise<FinanceSearch> }) {
  const { view, shell } = await financePage(searchParams);
  if (!view.budget) {
    return (
      <FinanceShell tab="budzety" {...shell}>
        <EmptyState title="Nie ma jeszcze budżetu">
          <Link href="/finance/import" className="link font-semibold text-ink">
            Wczytaj budżet
          </Link>
        </EmptyState>
      </FinanceShell>
    );
  }

  const b = view.budgets;
  const t = b.totals;
  const showActual = b.actuals !== null;
  const cols = showActual ? 8 : 6;
  const marketing = b.lines.find((l) => l.line === "MARKETING");
  const netDiff = t.netTotal - t.planNetTotal;
  const shareOf = (l: Line) => {
    const base = l.kind === "WPLYW" ? t.inflowTotal : t.outflowTotal;
    return base > 0 ? l.budgetTotal / base : null;
  };

  return (
    <FinanceShell tab="budzety" {...shell}>
      <p className="mb-5 max-w-3xl text-[13.5px] leading-relaxed text-ink-soft">
        Budżet {b.year} w {b.lines.length} kategoriach. Plan każdej kategorii CRM liczy z danych budżetu (projekty, zespół, koszty stałe);
        zarząd może ustalić własną kwotę — wtedy obowiązuje decyzja, a plan zostaje obok do porównania. Budżet jest kasowy, jak wyciąg z
        banku: premie w miesiącu wypłaty, raty kredytów jako wydatek.
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Budżet wpływów" value={zlc(t.inflowTotal)} hint={t.inflowTotal === t.planInflowTotal ? "jak plan z danych" : `plan z danych ${zlc(t.planInflowTotal)}`} />
        <Stat label="Budżet wydatków" value={zlc(t.outflowTotal)} hint={`średnio ${zlc(t.outflowTotal / 12)} miesięcznie`} />
        <Stat
          label="Saldo budżetu"
          value={zlc(t.netTotal)}
          hint={Math.abs(netDiff) >= 1 ? `decyzje zarządu: ${netDiff > 0 ? "+" : "−"}${zlc(Math.abs(netDiff))} wobec planu` : "wpływy − wydatki w roku"}
          tone={t.netTotal < 0 ? "crit" : "good"}
        />
        <Stat
          label="Decyzje zarządu"
          value={`${b.overrides} z ${b.lines.length}`}
          hint={b.overrides ? "pozostałe kategorie = plan z danych" : "wszystkie kategorie = plan z danych"}
        />
      </div>

      {marketing?.missing && (
        <p className="mt-4 rounded-[2px] bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
          ! Marketing, konkursy i szkolenia: 0 zł. Plan pozyskania klientów (4–6 konferencji, newsletter co kwartał, publikacje na
          LinkedIn) nie ma pokrycia — w arkuszu ani w danych CRM nie ma kwot, więc budżet ustala zarząd: przycisk „Zmień” przy tej kategorii.
        </p>
      )}

      <Card
        title={`Kategorie i budżety ${b.year}`}
        className="mt-6"
        padded={false}
        description={
          showActual && b.actuals
            ? `Wykonanie do końca ${MONTH_GEN[b.actuals.lastMonth - 1]} wobec budżetu za ten sam okres.`
            : "Wykonanie pojawi się po wczytaniu CSV „Wykonanie” (zakładka Import) — z kolumną „Kategoria” jak nazwy w tej tabeli."
        }
        action={
          <a href={`/api/finance/export?tabela=budzety&rok=${b.year}`} className="btn btn-secondary btn-sm">
            Pobierz CSV
          </a>
        }
      >
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Kategoria</th>
                <th className="num">Budżet {b.year}</th>
                <th className="num">Plan z danych</th>
                <th className="num" title="Budżet roczny podzielony przez 12 — rzeczywisty rozkład w tabeli miesięcznej niżej">
                  Średnio / mies.
                </th>
                <th className="num">Udział</th>
                {showActual && (
                  <>
                    <th className="num">Wykonanie</th>
                    <th>Stan</th>
                  </>
                )}
                <th />
              </tr>
            </thead>
            <tbody>
              {b.groups.map((g) => [
                <tr key={g.key} className="bg-surface-2">
                  <td className="font-semibold">{g.label}</td>
                  <td className="num font-semibold">{zl(g.budgetTotal)}</td>
                  <td className="num font-semibold text-ink-soft">{zl(g.planTotal)}</td>
                  <td className="num font-semibold">{zl(g.budgetTotal / 12)}</td>
                  <td className="num font-semibold">
                    {(() => {
                      const base = g.kind === "WPLYW" ? t.inflowTotal : t.outflowTotal;
                      return base > 0 ? `${Math.round((g.budgetTotal / base) * 1000) / 10}%`.replace(".", ",") : "—";
                    })()}
                  </td>
                  {showActual && (
                    <>
                      <td className="num font-semibold">{g.actualToDate === null ? "—" : zl(g.actualToDate)}</td>
                      <td />
                    </>
                  )}
                  <td />
                </tr>,
                ...g.lines.map((l) => (
                  <BudgetLineRow
                    key={l.line}
                    year={b.year}
                    line={l.line}
                    label={l.label}
                    basis={l.basis}
                    planTotal={l.planTotal}
                    budgetTotal={l.budgetTotal}
                    share={shareOf(l)}
                    override={
                      l.override
                        ? { ...l.override, updatedAt: l.override.updatedAt.toISOString() }
                        : null
                    }
                    missing={l.missing}
                    vatItems={l.vatItems}
                    showActual={showActual}
                    actual={
                      l.actual ? { toDate: l.actual.toDate, ratio: l.actual.ratio, status: lineStatusView(l.kind, l.actual.status) } : null
                    }
                    defaultNote={l.defaultNote}
                  />
                )),
              ])}
              <tr>
                <td className="font-semibold">Wpływy razem</td>
                <td className="num font-semibold">{zl(t.inflowTotal)}</td>
                <td className="num text-ink-soft">{zl(t.planInflowTotal)}</td>
                <td className="num">{zl(t.inflowTotal / 12)}</td>
                <td colSpan={cols - 4} />
              </tr>
              <tr>
                <td className="font-semibold">Wydatki razem</td>
                <td className="num font-semibold">{zl(t.outflowTotal)}</td>
                <td className="num text-ink-soft">{zl(t.planOutflowTotal)}</td>
                <td className="num">{zl(t.outflowTotal / 12)}</td>
                <td colSpan={cols - 4} />
              </tr>
              <tr>
                <td className="font-semibold">Saldo (wpływy − wydatki)</td>
                <td className={`num font-semibold ${t.netTotal < 0 ? "text-crit" : ""}`}>{zl(t.netTotal)}</td>
                <td className={`num ${t.planNetTotal < 0 ? "text-crit" : "text-ink-soft"}`}>{zl(t.planNetTotal)}</td>
                <td className={`num ${t.netTotal < 0 ? "text-crit" : ""}`}>{zl(t.netTotal / 12)}</td>
                <td colSpan={cols - 4} />
              </tr>
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-[11.5px] text-muted">
          Plan z danych = scenariusz bazowy (bez przełączników z Prognozy). Saldo planu to zmiana gotówki w roku z{" "}
          <Link href={financeHref("/finance/prognoza", b.year, BASE_SCENARIO)} className="link">
            Prognozy
          </Link>
          . Decyzje zarządu zmieniają budżet, nie prognozę — kwotę, która ma wejść do prognozy, dopisz w arkuszu.
        </p>
      </Card>

      {b.actuals && b.actuals.unassigned.length > 0 && (
        <Card title="Wykonanie bez kategorii" className="mt-6" description="Liczy się do sum wpływów i wydatków, ale nie do żadnej kategorii.">
          <ul className="space-y-1 text-[13px]">
            {b.actuals.unassigned.map((u) => (
              <li key={u.kind}>
                <strong>{ACTUAL_KIND_LABEL[u.kind]}:</strong> {u.rows} {plural(u.rows, "wpis", "wpisy", "wpisów")} na {zl(u.amount)}
                {u.examples.length ? ` (np. ${u.examples.join(", ")})` : ""}. Wpisz w kolumnie „Kategoria” nazwę z tabeli wyżej.
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Budżet miesiąc po miesiącu" className="mt-6" padded={false} description="Kwoty w tysiącach złotych. Najedź na wartość, żeby zobaczyć pełną kwotę.">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th className="sticky left-0 bg-surface">Kategoria</th>
                {MONTHS.map((m) => (
                  <th key={m} className="num !px-2">
                    {m}
                  </th>
                ))}
                <th className="num bg-accent">Rok</th>
              </tr>
            </thead>
            <tbody>
              {b.lines
                .filter((l) => l.budgetTotal > 0)
                .map((l) => (
                  <tr key={l.line}>
                    <td className="sticky left-0 min-w-[200px] bg-surface">{l.label}</td>
                    {l.budget.map((v, i) => (
                      <td key={i} className="num !px-2" title={`${l.label}, ${MONTHS[i]}: ${zl(v)}`}>
                        {Math.abs(v) < 0.5 ? "–" : k(v)}
                      </td>
                    ))}
                    <td className="num bg-accent-soft font-semibold">{k(l.budgetTotal)}</td>
                  </tr>
                ))}
              {(
                [
                  ["Wpływy razem", t.inflow, t.inflowTotal],
                  ["Wydatki razem", t.outflow, t.outflowTotal],
                  ["Saldo miesiąca", t.net, t.netTotal],
                ] as const
              ).map(([label, row, total]) => (
                <tr key={label}>
                  <td className="sticky left-0 bg-surface font-semibold">{label}</td>
                  {row.map((v, i) => (
                    <td key={i} className={`num !px-2 font-semibold ${v < 0 ? "text-crit" : ""}`} title={zl(v)}>
                      {k(v)}
                    </td>
                  ))}
                  <td className={`num bg-accent-soft font-semibold ${total < 0 ? "text-crit" : ""}`}>{k(total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </FinanceShell>
  );
}
