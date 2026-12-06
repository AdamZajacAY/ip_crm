import Link from "next/link";
import { BarList, FunnelChart, WeekColumns } from "@/components/charts/charts";
import { TargetsDialog } from "@/components/kpi/TargetsDialog";
import { Card, KpiTile, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { LOSS_FACTOR_LABEL, WIN_FACTOR_LABEL, labelOf } from "@/lib/domain";
import { elapsedShare, formatDateShort } from "@/lib/format";
import { KPI_DEFS, KPI_GROUP_LABEL, evaluateKpi, formatKpiTarget, formatKpiValue, type KpiStatus } from "@/lib/kpi";
import { canEditTargets } from "@/lib/rbac";
import { computeKpis, decisionFactors, getTargets, weeklyHistory } from "@/server/services/metrics";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

const CELL: Record<KpiStatus, string> = {
  GOOD: "text-good",
  WARN: "text-warn",
  CRIT: "text-crit",
  NONE: "text-muted",
};
const ICON: Record<KpiStatus, string> = { GOOD: "✓", WARN: "!", CRIT: "✕", NONE: "–" };
/** Większość wskaźników prowadzi wspólnik ds. komercji — pokazujemy tylko odstępstwa. */
const DEFAULT_OWNER = "Wspólnik ds. komercji";

export default async function KpiPage() {
  const user = await requireModule("kpi");
  const now = new Date();
  const [kpis, history, factors, targets] = await Promise.all([
    computeKpis(now),
    weeklyHistory(8, now),
    decisionFactors(now),
    getTargets(),
  ]);

  const weeklyDefs = KPI_DEFS.filter((d) => d.group === "WEEKLY" && d.cadence === "WEEK");
  const current = history.weeks[history.weeks.length - 1];
  const currentElapsed = elapsedShare(current, now);

  return (
    <>
      <PageHeader
        title="KPI i cele"
        description="Liczone z danych w CRM. „—” to brak danych, nie zero."
        actions={
          canEditTargets(user.role) && (
            <TargetsDialog
              rows={KPI_DEFS.map((d) => ({
                key: d.key,
                label: d.label,
                group: KPI_GROUP_LABEL[d.group],
                unit: d.unit,
                defaultTarget: d.target,
                target: targets[d.key] ?? d.target,
              }))}
            />
          )
        }
      />

      <Card
        title="Tygodniowy rytm sprzedaży"
        description="Bieżący tydzień oceniany po tempie"
        padded={false}
      >
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Wskaźnik</th>
                <th>Cel</th>
                {history.weeks.map((w, i) => (
                  <th key={w.key} className={`num ${i === history.weeks.length - 1 ? "bg-accent" : ""}`} title={w.label}>
                    {formatDateShort(w.start)}
                  </th>
                ))}
                <th className="w-[120px]">8 tygodni</th>
              </tr>
            </thead>
            <tbody>
              {weeklyDefs.map((d) => {
                const values = history.values[d.key] ?? [];
                const target = history.targets[d.key] ?? d.target;
                return (
                  <tr key={d.key}>
                    <td title={`Źródło: ${d.source} · odpowiada: ${d.owner}`}>
                      <span className="font-semibold">{d.label}</span>
                      {d.owner !== DEFAULT_OWNER && <span className="block text-[11.5px] text-muted">{d.owner}</span>}
                    </td>
                    <td className="whitespace-nowrap">{formatKpiTarget(d, target)}</td>
                    {values.map((v, i) => {
                      const last = i === values.length - 1;
                      const { status } = evaluateKpi(d, v, target, last ? currentElapsed : 1);
                      return (
                        <td
                          key={i}
                          className={`num whitespace-nowrap ${last ? "bg-accent-soft" : ""}`}
                          title={`${history.weeks[i].label}: ${formatKpiValue(d.unit, v)}`}
                        >
                          <span className={v === null ? "text-muted" : "font-semibold"}>{formatKpiValue(d.unit, v)}</span>
                          {status !== "NONE" && (
                            <span className={`ml-1 text-[11px] font-bold ${CELL[status]}`} aria-hidden="true">
                              {ICON[status]}
                            </span>
                          )}
                        </td>
                      );
                    })}
                    <td>
                      <WeekColumns
                        values={values}
                        target={target}
                        labels={history.weeks.map((w) => w.label)}
                        format={(v) => formatKpiValue(d.unit, v)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-[11.5px] text-muted">
          ✓ na celu · ! blisko (≥ 70% tempa lub ≥ 80% celu) · ✕ poniżej · – brak danych
        </p>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="Lejek ścieżki relacyjnej" description="Segmenty B i C · od 1 stycznia">
          <FunnelChart
            rows={[
              { label: "Spotkania", value: kpis.meetings_year.value ?? 0, target: kpis.meetings_year.target, expected: kpis.meetings_year.expected, step: 1 },
              {
                label: "Analizy chłonności",
                value: kpis.analyses_year.value ?? 0,
                target: kpis.analyses_year.target,
                expected: kpis.analyses_year.expected,
                step: 2,
              },
              { label: "Umowy", value: kpis.contracts_year.value ?? 0, target: kpis.contracts_year.target, expected: kpis.contracts_year.expected, step: 3 },
            ]}
          />
          <div className="mt-5 grid grid-cols-3 gap-4 border-t border-line pt-4">
            {(["conv_meeting_analysis", "conv_analysis_contract", "cycle_days"] as const).map((k) => (
              <div key={k}>
                <p className="eyebrow">{kpis[k].def.label}</p>
                <p className="mt-1.5 text-[22px] font-semibold leading-none">{formatKpiValue(kpis[k].def.unit, kpis[k].value)}</p>
                <p className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-muted">
                  <StatusBadge status={kpis[k].status} compact /> cel {formatKpiTarget(kpis[k].def, kpis[k].target)}
                </p>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Czynniki wygranych i przegranych" description="Ostatnie 12 miesięcy">
          <div id="czynniki" className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="eyebrow mb-3">
                <span className="text-good">✓</span> Wygrane · {factors.wonCount}
              </p>
              <BarList
                empty="Brak danych"
                rows={factors.win.map((f) => ({ key: f.key, label: labelOf(WIN_FACTOR_LABEL, f.key), value: f.count }))}
              />
            </div>
            <div>
              <p className="eyebrow mb-3">
                <span className="text-crit">✕</span> Przegrane i rezygnacje · {factors.lostCount}
              </p>
              <BarList
                empty="Brak danych"
                rows={factors.loss.map((f) => ({ key: f.key, label: labelOf(LOSS_FACTOR_LABEL, f.key), value: f.count }))}
              />
            </div>
          </div>
        </Card>
      </div>

      <section className="mt-6">
        <div className="mb-3 flex items-end justify-between">
          <p className="eyebrow">{KPI_GROUP_LABEL.SOURCES}</p>
          <Link href="/sources" className="link text-[12.5px]">
            Źródła leadów →
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {KPI_DEFS.filter((d) => d.group === "SOURCES").map((d) => (
            <KpiTile key={d.key} kpi={kpis[d.key]} />
          ))}
          <KpiTile kpi={kpis.referrals_month} />
        </div>
      </section>

    </>
  );
}
