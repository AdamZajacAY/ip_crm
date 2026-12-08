import Link from "next/link";
import { BarList } from "@/components/charts/charts";
import { FinanceShell, Stat } from "@/components/finance/FinanceShell";
import { Card, EmptyState, Pill } from "@/components/ui/primitives";
import { STAGE_LABEL, type Stage } from "@/lib/domain";
import {
  AMOUNT_FLAG_LABEL,
  MONTH_NAME,
  MONTHS,
  PRODUCT_LABEL,
  PRODUCTS,
  PROJECT_STATUS_LABEL,
  PROJECT_STATUSES,
  plural,
  type AmountFlag,
  type ProjectStatus,
} from "@/lib/finance/dict";
import { matchProjectsToCrm } from "@/lib/finance/insights";
import { formatDate, formatMoney } from "@/lib/format";
import { financePage, type FinanceSearch } from "@/server/finance/page";

export const dynamic = "force-dynamic";

const zl = (v: number) => formatMoney(v);
const zlc = (v: number) => formatMoney(v, true);
const pct = (v: number) => `${Math.round(v * 100)}%`;

const STATUS_TONE: Record<ProjectStatus, "neutral" | "dark" | "outline"> = {
  ZREALIZOWANY: "outline",
  W_REALIZACJI: "dark",
  NOWY: "neutral",
};

export default async function FinanceProjectsPage({ searchParams }: { searchParams: Promise<FinanceSearch> }) {
  const { view, shell } = await financePage(searchParams);
  if (!view.budget) {
    return (
      <FinanceShell tab="projekty" {...shell}>
        <EmptyState title="Nie ma jeszcze budżetu">
          <Link href="/finance/import" className="link font-semibold text-ink">
            Wczytaj budżet
          </Link>
        </EmptyState>
      </FinanceShell>
    );
  }

  const r = view.result;
  const p = view.prediction;
  const matches = matchProjectsToCrm(view.budget.input.projects, view.opps);
  const matchedIds = new Set([...matches.values()].map((o) => o.id));
  const projects = [...r.projects].sort((a, b) => b.expectedTotal - a.expectedTotal || (b.contractValue ?? 0) - (a.contractValue ?? 0));
  const scheduled = projects.filter((x) => x.scheduled);
  const monthMax = Math.max(...scheduled.flatMap((x) => x.expected), 1);
  const openOpps = view.opps.filter((o) => !o.closedAt).sort((a, b) => (b.value ?? 0) * b.probability - (a.value ?? 0) * a.probability);
  const signed = r.byStatus.W_REALIZACJI.expected + r.byStatus.ZREALIZOWANY.expected;

  return (
    <FinanceShell tab="projekty" {...shell}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Wpływy z podpisanych umów" value={zlc(signed)} hint={`${pct(r.totals.revenue ? signed / r.totals.revenue : 0)} wpływów roku`} />
        <Stat label="Wpływy z nowych projektów" value={zlc(r.byStatus.NOWY.expected)} hint={`${r.byStatus.NOWY.count} ${plural(r.byStatus.NOWY.count, "projekt", "projekty", "projektów")}, ważone prawdopodobieństwem`} />
        <Stat label="Pipeline poza prognozą" value={zlc(p.unscheduledWeighted + p.crm.weighted)} hint="budżet bez planu płatności + leady w CRM, ważone" />
        <Stat
          label="Pokrycie luki do celu"
          value={p.coverage === null ? "—" : pct(p.coverage)}
          hint={p.gap > 0 ? `luka ${zlc(p.gap)}` : "cel marży osiągnięty"}
          tone={p.coverage === null ? "good" : p.coverage >= 1 ? "good" : p.coverage >= 0.5 ? "warn" : "crit"}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Wpływy według statusu projektu" description="Etap portfela: podpisane, nowe, zakończone">
          <BarList
            rows={PROJECT_STATUSES.map((s) => ({
              key: s,
              label: `${PROJECT_STATUS_LABEL[s]} (${r.byStatus[s].count})`,
              value: r.byStatus[s].expected,
              display: zlc(r.byStatus[s].expected),
              hint: `${PROJECT_STATUS_LABEL[s]}: ${zl(r.byStatus[s].expected)} oczekiwanych wpływów, plan ${zl(r.byStatus[s].plan)}`,
            }))}
          />
        </Card>
        <Card title="Wpływy według produktu" description="Rodzaj usługi rozpoznany z nazwy projektu">
          <BarList
            rows={PRODUCTS.filter((x) => r.byProduct[x].count > 0).map((x) => ({
              key: x,
              label: `${PRODUCT_LABEL[x]} (${r.byProduct[x].count})`,
              value: r.byProduct[x].expected,
              display: zlc(r.byProduct[x].expected),
            }))}
          />
        </Card>
      </div>

      <Card title="Projekty w budżecie" className="mt-6" padded={false} description="Posortowane wg wpływów w roku. „Oczekiwane” = plan płatności po opóźnieniu × prawdopodobieństwo; „% umowy w roku” — ile honorarium wpływa w tym budżecie.">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Projekt</th>
                <th>Status i produkt</th>
                <th className="num">Wartość umowy</th>
                <th className="num">Prawd.</th>
                <th className="num">Oczekiwane w roku</th>
                <th className="num">Udział</th>
                <th className="num">% umowy w roku</th>
                <th>Uwagi</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((x) => {
                const opp = matches.get(x.index);
                return (
                  <tr key={x.index}>
                    <td className="min-w-[200px]">
                      <span className="font-semibold">{x.project.name}</span>
                      <span className="block text-[11.5px] text-muted">
                        {x.project.code ? `nr ${x.project.code}` : "bez numeru"}
                        {x.delay > 0 ? ` · opóźnienie ${x.delay} mies.` : ""}
                      </span>
                    </td>
                    <td>
                      <Pill tone={STATUS_TONE[x.project.status]}>{PROJECT_STATUS_LABEL[x.project.status]}</Pill>
                      <span className="mt-1 block text-[11.5px] text-muted">{PRODUCT_LABEL[x.project.product]}</span>
                    </td>
                    <td className="num">{x.contractValue === null ? "—" : zl(x.contractValue)}</td>
                    <td className="num">{pct(x.probability)}</td>
                    <td className="num">
                      <span className="font-semibold">{x.expectedTotal ? zl(x.expectedTotal) : "—"}</span>
                      {/* Plan z arkusza tylko wtedy, gdy scenariusz (opóźnienie, prawdopodobieństwo) go zmienia. */}
                      {x.plan > 0 && Math.abs(x.plan - x.expectedTotal) >= 1 && (
                        <span className="block text-[11.5px] text-muted">plan {zl(x.plan)}</span>
                      )}
                      {x.plan === 0 && <span className="block text-[11.5px] text-muted">bez planu płatności</span>}
                    </td>
                    <td className="num">{x.share ? pct(x.share) : "—"}</td>
                    <td className="num">{x.contractValue && x.plan ? pct(x.plan / x.contractValue) : "—"}</td>
                    <td className="min-w-[150px] space-x-1 space-y-1">
                      {x.project.flags.map((f) => (
                        <Pill key={f} tone="warn">
                          ! {AMOUNT_FLAG_LABEL[f as AmountFlag] ?? f}
                        </Pill>
                      ))}
                      {x.movedNextYear > 0 && <Pill tone="outline">{zlc(x.movedNextYear)} na kolejny rok</Pill>}
                      {opp && (
                        <Link href={`/pipeline/${opp.id}`} className="inline-block">
                          <Pill tone="outline">CRM: {STAGE_LABEL[opp.stage as Stage] ?? opp.stage}</Pill>
                        </Link>
                      )}
                      {!opp && x.project.status === "NOWY" && <Pill tone="outline">brak w CRM</Pill>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        title="Harmonogram wpływów"
        className="mt-6"
        padded={false}
        description="Oczekiwane wpływy (po opóźnieniu × prawdopodobieństwo). Ciemniejsze pole = większa kwota."
      >
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Projekt</th>
                {MONTHS.map((m) => (
                  <th key={m} className="num">
                    {m}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scheduled.map((x) => (
                <tr key={x.index}>
                  <td className="min-w-[180px] font-semibold">{x.project.name}</td>
                  {x.expected.map((v, i) => {
                    const level = v <= 0 ? 0 : v / monthMax > 0.5 ? 3 : v / monthMax > 0.15 ? 2 : 1;
                    return (
                      <td key={i} className="num p-1" title={v ? `${x.project.name}, ${MONTH_NAME[i]}: ${zl(v)}` : undefined}>
                        {v > 0 ? (
                          <span
                            className={`block rounded-[2px] px-1.5 py-1 text-[11.5px] ${
                              level === 3 ? "bg-ramp-3 text-white" : level === 2 ? "bg-ramp-2 text-white" : "bg-surface-2 text-ink"
                            }`}
                          >
                            {zlc(v)}
                          </span>
                        ) : (
                          <span className="text-muted">·</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card title="Pipeline CRM według etapu" description="Otwarte leady spoza budżetu, ważone prawdopodobieństwem etapu">
          <BarList
            empty="Brak otwartych leadów z wyceną"
            rows={p.crm.byStage.map((s) => ({
              key: s.stage,
              label: `${STAGE_LABEL[s.stage as Stage] ?? s.stage} (${s.count})`,
              value: s.weighted,
              display: zlc(s.weighted),
              hint: `${s.count} leadów, wartość ${zl(s.value)}, ważone ${zl(s.weighted)}`,
            }))}
          />
          <p className="mt-4 text-[12px] text-muted">
            {p.crm.matchedCount > 0 ? `${p.crm.matchedCount} leadów dopasowano do projektów w budżecie — nie są liczone drugi raz. ` : ""}
            {p.crm.unpriced > 0 ? `${p.crm.unpriced} leadów bez wyceny honorarium.` : ""}
          </p>
        </Card>
        <Card title="Otwarte leady" padded={false}>
          {openOpps.length === 0 ? (
            <p className="p-5 text-[13px] text-muted">Brak otwartych szans w CRM.</p>
          ) : (
            <div className="max-h-[420px] overflow-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Szansa</th>
                    <th>Etap</th>
                    <th className="num">Wartość</th>
                    <th className="num">Ważone</th>
                    <th>Decyzja</th>
                  </tr>
                </thead>
                <tbody>
                  {openOpps.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link href={`/pipeline/${o.id}`} className="link font-semibold">
                          {o.title}
                        </Link>
                        <span className="block text-[11.5px] text-muted">
                          {o.clientName}
                          {matchedIds.has(o.id) ? " · w budżecie" : ""}
                        </span>
                      </td>
                      <td className="text-[12.5px]">{STAGE_LABEL[o.stage as Stage] ?? o.stage}</td>
                      <td className="num">{o.value === null ? "—" : zlc(o.value)}</td>
                      <td className="num">{o.value === null ? "—" : zlc(o.value * o.probability)}</td>
                      <td className="text-[12.5px]">{formatDate(o.expectedCloseDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </FinanceShell>
  );
}
