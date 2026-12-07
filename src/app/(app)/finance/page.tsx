import Link from "next/link";
import { CashChart, MonthlyFlowChart } from "@/components/finance/FinanceCharts";
import { FinanceShell, Stat, ToneIcon, financeHref } from "@/components/finance/FinanceShell";
import { Card, EmptyState } from "@/components/ui/primitives";
import { MONTH_GEN, MONTH_NAME, MONTHS, plural } from "@/lib/finance/dict";
import type { BudgetResult } from "@/lib/finance/model";
import { formatMoney } from "@/lib/format";
import { financePage, type FinanceSearch } from "@/server/finance/page";

export const dynamic = "force-dynamic";

const zl = (v: number) => formatMoney(v);
const zlc = (v: number) => formatMoney(v, true);
const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

/** Scenariusz bez wpływu na liczby (np. „nowe pewne”, gdy nowe projekty mają już 100%) — mówimy to wprost. */
const sameOutcome = (a: BudgetResult, b: BudgetResult) =>
  Math.abs(a.totals.revenue - b.totals.revenue) < 1 && Math.abs(a.cash.end - b.cash.end) < 1 && Math.abs(a.totals.movedNextYear - b.totals.movedNextYear) < 1;

export default async function FinanceOverviewPage({ searchParams }: { searchParams: Promise<FinanceSearch> }) {
  const { view, shell } = await financePage(searchParams);

  if (!view.budget) {
    return (
      <FinanceShell tab="przeglad" {...shell}>
        <EmptyState title="Nie ma jeszcze budżetu">
          Wczytaj arkusz budżetu (.xlsx), tabelę CSV albo połącz plik z Dysku Google.{" "}
          <Link href="/finance/import" className="link font-semibold text-ink">
            Przejdź do importu
          </Link>
        </EmptyState>
      </FinanceShell>
    );
  }

  const { result: r, prediction: p, points, actuals, presets } = view;
  const t = r.totals;
  const base = presets.find((s) => s.key === "BAZOWY");
  const marginTone = t.ebitMargin === null ? "info" : t.ebitMargin >= r.target.margin ? "good" : t.ebitMargin >= 0 ? "warn" : "crit";

  return (
    <FinanceShell tab="przeglad" {...shell}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Stat label="Przychody netto" value={zlc(t.revenue)} hint={`plan wg umów ${zlc(t.plan)}`} />
        <Stat label="EBITDA" value={zlc(t.ebitda)} hint={`marża ${pct(t.ebitdaMargin)}`} tone={t.ebitda < 0 ? "crit" : "good"} />
        <Stat label="EBIT" value={zlc(t.ebit)} hint={`marża ${pct(t.ebitMargin)} · cel ${pct(r.target.margin)}`} tone={marginTone} />
        <Stat
          label="Najniższe saldo gotówki"
          value={zlc(r.cash.min)}
          hint={`${MONTH_NAME[r.cash.minMonth - 1]} · ujemne ${r.cash.negativeMonths} z 12 mies.`}
          tone={r.cash.min < 0 ? "crit" : "good"}
        />
        <Stat
          label="Luka do celu marży EBIT"
          value={r.target.gap > 0 ? zlc(r.target.gap) : "brak"}
          hint={`potrzeba ${zlc(r.target.requiredRevenue)} przychodów`}
          tone={r.target.gap > 0 ? "warn" : "good"}
        />
        <Stat label="Wynik netto" value={zlc(t.profit)} hint={`marża ${pct(t.margin)}`} tone={t.profit < 0 ? "crit" : "good"} />
      </div>

      <Card title="Najważniejsze punkty" className="mt-6">
        <PointList points={points.slice(0, TOP_POINTS)} />
        {points.length > TOP_POINTS && (
          <details className="mt-4 border-t border-line pt-3">
            <summary className="cursor-pointer text-[12.5px] font-semibold text-ink-soft hover:text-ink">
              Pozostałe punkty ({points.length - TOP_POINTS})
            </summary>
            <div className="mt-4">
              <PointList points={points.slice(TOP_POINTS)} />
            </div>
          </details>
        )}
      </Card>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card
          title="Przychody i koszty"
          description="Netto, według miesiąca wpływu od klienta"
          action={
            <Link href={financeHref("/finance/wynik", view.year, r.scenario)} className="link text-[12.5px]">
              Rachunek wyników →
            </Link>
          }
        >
          <MonthlyFlowChart months={r.months} />
        </Card>
        <Card
          title="Saldo gotówki na koniec miesiąca"
          description={`Start 1 stycznia: ${r.cash.openingKnown ? zl(r.cash.opening) : "nie wpisano (liczone od 0 zł)"}`}
        >
          <CashChart opening={r.cash.opening} cash={r.months.map((m) => m.cash)} />
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card title="Scenariusze" description="Kliknij, żeby przełączyć cały moduł" padded={false}>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Scenariusz</th>
                  <th className="num">Przychody</th>
                  <th className="num">EBIT</th>
                  <th className="num">Wynik netto</th>
                  <th className="num">Najniższe saldo</th>
                  <th className="num">Na kolejny rok</th>
                </tr>
              </thead>
              <tbody>
                {presets.map((s) => (
                  <tr key={s.key} className={shell.preset === s.key ? "bg-accent-soft" : ""}>
                    <td>
                      <Link href={financeHref("/finance", view.year, s.result.scenario)} className="link font-semibold" title={s.hint}>
                        {s.label}
                      </Link>
                      <span className="block whitespace-nowrap text-[11.5px] text-muted">
                        {s.short}
                        {s.key !== base?.key && base && sameOutcome(s.result, base.result) ? " · wynik jak w bazowym" : ""}
                      </span>
                    </td>
                    <td className="num">{zlc(s.result.totals.revenue)}</td>
                    <td className="num">
                      {zlc(s.result.totals.ebit)}
                      <span className="block text-[11px] text-muted">{pct(s.result.totals.ebitMargin)}</span>
                    </td>
                    <td className="num">{zlc(s.result.totals.profit)}</td>
                    <td className="num">
                      {zlc(s.result.cash.min)}
                      <span className="block text-[11px] text-muted">{MONTHS[s.result.cash.minMonth - 1]}</span>
                    </td>
                    <td className="num">{zlc(s.result.totals.movedNextYear)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Predykcja: skąd domknąć lukę" description="Pipeline ważony = wartość × prawdopodobieństwo">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
            <div>
              <dt className="eyebrow">Luka do celu marży</dt>
              <dd className="mt-1 text-[20px] font-semibold">{p.gap > 0 ? zlc(p.gap) : "brak"}</dd>
            </div>
            <div>
              <dt className="eyebrow">Pokrycie luki pipeline&apos;em</dt>
              <dd className="mt-1 text-[20px] font-semibold">{p.coverage === null ? "—" : pct(p.coverage)}</dd>
            </div>
            <div>
              <dt className="eyebrow">Budżet bez planu płatności</dt>
              <dd className="mt-1 text-[15px] font-semibold">{zlc(p.unscheduledWeighted)}</dd>
              <dd className="text-[11.5px] text-muted">
                {r.unscheduled.count} {plural(r.unscheduled.count, "projekt", "projekty", "projektów")}, ważone
              </dd>
            </div>
            <div>
              <dt className="eyebrow">Szanse w CRM</dt>
              <dd className="mt-1 text-[15px] font-semibold">{zlc(p.crm.weighted)}</dd>
              <dd className="text-[11.5px] text-muted">
                {p.crm.openCount} {plural(p.crm.openCount, "otwarta", "otwarte", "otwartych")}{p.crm.unpriced ? `, ${p.crm.unpriced} bez wyceny` : ""}
              </dd>
            </div>
            {p.contractsNeeded !== null && p.contractsNeeded > 0 && (
              <div className="col-span-2 border-t border-line pt-3 text-[12.5px] leading-relaxed text-ink-soft">
                Luka odpowiada ok. <strong>{p.contractsNeeded} umowom</strong> o medianie wartości {zlc(p.medianContract ?? 0)} (gdyby całe honorarium
                wpłynęło w tym roku), czyli ok. <strong>{p.analysesNeeded} analizom chłonności</strong> przy konwersji 30%. Średnio gotówka
                ubywa o {zlc(p.burnMonthly)} miesięcznie.
              </div>
            )}
          </dl>
          <p className="mt-4 text-[12px]">
            <Link href={financeHref("/finance/projekty", view.year, r.scenario)} className="link font-semibold">
              Projekty i pipeline →
            </Link>
          </p>
        </Card>
      </div>

      <Card
        className="mt-6"
        title="Wykonanie wobec planu"
        description={actuals ? `Wykonanie od stycznia do ${MONTH_GEN[actuals.lastMonth - 1]}` : "Faktyczne wpływy i wydatki z banku albo księgowości"}
        padded={!actuals}
      >
        {actuals ? (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Miesiąc</th>
                  <th className="num">Wpływy plan</th>
                  <th className="num">Wpływy wykonanie</th>
                  <th className="num">Różnica</th>
                  <th className="num">Wydatki plan</th>
                  <th className="num">Wydatki wykonanie</th>
                  <th className="num">Różnica</th>
                </tr>
              </thead>
              <tbody>
                {actuals.rows
                  .filter((row) => row.actualIn !== null)
                  .map((row) => (
                    <tr key={row.month}>
                      <td>{MONTH_NAME[row.month - 1]}</td>
                      <td className="num">{zl(row.planIn)}</td>
                      <td className="num font-semibold">{zl(row.actualIn ?? 0)}</td>
                      <td className="num">{zl((row.actualIn ?? 0) - row.planIn)}</td>
                      <td className="num">{zl(row.planOut)}</td>
                      <td className="num font-semibold">{zl(row.actualOut ?? 0)}</td>
                      <td className="num">{zl((row.actualOut ?? 0) - row.planOut)}</td>
                    </tr>
                  ))}
                <tr>
                  <td className="font-semibold">Razem</td>
                  <td className="num">{zl(actuals.ytd.planIn)}</td>
                  <td className="num font-semibold">{zl(actuals.ytd.actualIn)}</td>
                  <td className="num font-semibold">{zl(actuals.ytd.actualIn - actuals.ytd.planIn)}</td>
                  <td className="num">{zl(actuals.ytd.planOut)}</td>
                  <td className="num font-semibold">{zl(actuals.ytd.actualOut)}</td>
                  <td className="num font-semibold">{zl(actuals.ytd.actualOut - actuals.ytd.planOut)}</td>
                </tr>
              </tbody>
            </table>
            <p className="border-t border-line px-5 py-3 text-[12.5px] text-ink-soft">
              Saldo na koniec roku (wykonanie do {MONTH_GEN[actuals.lastMonth - 1]} + plan na resztę roku):{" "}
              <strong>{zl(actuals.projectedCashEnd)}</strong> wobec {zl(r.cash.end)} w samym planie.
            </p>
          </div>
        ) : (
          <p className="text-[13px] text-muted">
            Brak danych wykonania. Wczytaj CSV „Wykonanie” (miesiąc, rodzaj, kwota) w zakładce{" "}
            <Link href="/finance/import" className="link font-semibold text-ink">
              Import i Dysk Google
            </Link>{" "}
            — wtedy zobaczysz trend: plan kontra rzeczywistość i saldo na koniec roku liczone z faktów.
          </p>
        )}
      </Card>
    </FinanceShell>
  );
}

/** Na przeglądzie widać kilka pierwszych wniosków; resztę rozwija się na żądanie. */
const TOP_POINTS = 4;

function PointList({ points }: { points: { title: string; text: string; tone: Parameters<typeof ToneIcon>[0]["tone"] }[] }) {
  return (
    <ul className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
      {points.map((pt) => (
        <li key={pt.title} className="flex gap-3">
          <ToneIcon tone={pt.tone} />
          <div>
            <p className="text-[13.5px] font-semibold leading-snug">{pt.title}</p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-soft">{pt.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
