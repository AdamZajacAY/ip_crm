import Link from "next/link";
import { AttentionList } from "@/components/AttentionList";
import { BarList, FunnelChart } from "@/components/charts/charts";
import { Card, Figure, KpiTile, Meter, PageHeader, StatusBadge } from "@/components/ui/primitives";
import {
  LEAD_SOURCE_LABEL,
  PATH_LABEL,
  SOURCE_PROFILE,
  STAGE_LABEL,
  TIME_BUDGET,
  TIME_CATEGORIES,
  TIME_CATEGORY_LABEL,
  stagesForPath,
  type SalesPath,
} from "@/lib/domain";
import { formatDate, formatHours, formatMoney, weekOf, yearOf } from "@/lib/format";
import { KPI_DEFS, evaluateKpi, formatKpiValue } from "@/lib/kpi";
import { prisma } from "@/lib/prisma";
import { canRead, canSeeFinancials } from "@/lib/rbac";
import { attentionFor } from "@/server/services/attention";
import { computeKpis, pipelineSummary, sourceAnalysis, timeByCategory } from "@/server/services/metrics";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const params = await searchParams;
  const now = new Date();
  const week = weekOf(now);
  const year = yearOf(now);
  const seesKpi = canRead(user.role, "kpi");
  const financial = canSeeFinancials(user.role);

  const [attention, pipeline, kpis, sources, time, myUpcoming] = await Promise.all([
    attentionFor(user, now),
    pipelineSummary(),
    seesKpi ? computeKpis(now) : null,
    seesKpi ? sourceAnalysis(year) : null,
    seesKpi ? timeByCategory(week) : null,
    prisma.activity.findMany({
      where: { ownerId: user.id, completedAt: null, dueAt: { gte: now } },
      orderBy: { dueAt: "asc" },
      take: 6,
      select: {
        id: true,
        title: true,
        kind: true,
        dueAt: true,
        hasTime: true,
        client: { select: { name: true } },
        opportunityId: true,
      },
    }),
  ]);

  const firstName = user.fullName.split(" ")[0];
  const weekly = kpis ? KPI_DEFS.filter((d) => d.group === "WEEKLY").map((d) => kpis[d.key]) : [];
  const timeTotal = time ? Object.values(time).reduce((s, h) => s + h, 0) : 0;

  return (
    <>
      <PageHeader
        eyebrow={`Pulpit · ${week.label}`}
        title={`Dzień dobry, ${firstName}`}
        description="Tygodniowy rytm sprzedaży z prezentacji: 30 minut co tydzień, wspólnik ds. komercji i COO, liczby z CRM zamiast odczuć."
        actions={
          <>
            <Link href="/pipeline" className="btn btn-secondary">
              Pipeline
            </Link>
            {seesKpi && (
              <Link href="/kpi" className="btn btn-primary">
                Przegląd tygodnia
              </Link>
            )}
          </>
        }
      />

      {params["brak-dostepu"] && (
        <p role="alert" className="mb-6 rounded-[2px] border border-warn bg-warn-soft px-4 py-2.5 text-[13px]">
          <span className="mr-1.5 font-bold text-warn">!</span>
          Twoja rola nie ma dostępu do tego modułu. Jeśli to pomyłka, poproś administratora o zmianę roli.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          {kpis ? (
            <section>
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">Tygodniowy rytm sprzedaży</p>
                  <p className="mt-1 text-[12.5px] text-muted">
                    Cele narastające oceniamy po tempie tygodnia — w środę połowa celu to wynik „na celu”.
                  </p>
                </div>
                <Link href="/kpi" className="link shrink-0 whitespace-nowrap text-[12.5px]">
                  8 tygodni →
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {weekly.map((k) => (
                  <KpiTile key={k.def.key} kpi={k} />
                ))}
              </div>
            </section>
          ) : (
            <Card title="Twoje najbliższe sprawy">
              <UpcomingList items={myUpcoming} />
            </Card>
          )}

          {kpis && (
            <Card
              title={`Lejek ścieżki relacyjnej · ${year.label}`}
              description={`Segmenty B i C · cel roczny: ${kpis.meetings_year.target} spotkań → ${kpis.analyses_year.target} analiz chłonności → ${kpis.contracts_year.target} umów`}
              action={
                <Link href="/kpi" className="link text-[12.5px]">
                  Szczegóły
                </Link>
              }
            >
              <FunnelChart
                rows={[
                  {
                    label: "Spotkania",
                    sub: "z nowych źródeł, B i C",
                    value: kpis.meetings_year.value ?? 0,
                    target: kpis.meetings_year.target,
                    expected: kpis.meetings_year.expected,
                    step: 1,
                  },
                  {
                    label: "Analizy chłonności",
                    sub: `konwersja ${formatKpiValue("PERCENT", kpis.conv_meeting_analysis.value)} · cel ~${kpis.conv_meeting_analysis.target}%`,
                    value: kpis.analyses_year.value ?? 0,
                    target: kpis.analyses_year.target,
                    expected: kpis.analyses_year.expected,
                    step: 2,
                  },
                  {
                    label: "Umowy",
                    sub: `konwersja ${formatKpiValue("PERCENT", kpis.conv_analysis_contract.value)} · cel ${kpis.conv_analysis_contract.target}%`,
                    value: kpis.contracts_year.value ?? 0,
                    target: kpis.contracts_year.target,
                    expected: kpis.contracts_year.expected,
                    step: 3,
                  },
                ]}
              />
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-4">
                <Figure
                  label="Cykl sprzedaży"
                  value={formatKpiValue("DAYS", kpis.cycle_days.value)}
                  hint="cel 1–4 miesiące"
                />
                <Figure label="Polecenia w miesiącu" value={formatKpiValue("COUNT", kpis.referrals_month.value)} hint="cel ≥ 1" />
                <Figure label="Subskrybenci" value={formatKpiValue("COUNT", kpis.subscribers.value)} hint="cel 150 na koniec roku" />
                <Figure label="Aktywni partnerzy" value={formatKpiValue("COUNT", kpis.active_partners.value)} hint="cel 20" />
              </div>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {(["RELACYJNA", "FORMALNA"] as SalesPath[]).map((path) => {
              const p = pipeline[path];
              const stages = stagesForPath(path);
              return (
                <Card
                  key={path}
                  title={PATH_LABEL[path]}
                  description={`${p.count} otwartych szans`}
                  action={
                    <Link href={`/pipeline?path=${path}`} className="link text-[12.5px]">
                      Tablica →
                    </Link>
                  }
                >
                  {financial && (
                    <div className="mb-4 grid grid-cols-2 gap-4">
                      <Figure label="Honoraria w grze" value={formatMoney(p.value, true)} hint={p.unpriced ? `${p.unpriced} bez wyceny` : undefined} />
                      <Figure label="Ważone etapem" value={formatMoney(p.weighted, true)} hint="wartość × prawdopodobieństwo" />
                    </div>
                  )}
                  <BarList
                    empty="Brak otwartych szans"
                    rows={stages.map((s) => ({
                      key: s,
                      label: STAGE_LABEL[s],
                      value: p.byStage[s] ?? 0,
                      href: `/pipeline?path=${path}`,
                    }))}
                  />
                  {path === "FORMALNA" && pipeline.waitingForBoard > 0 && (
                    <p className="mt-4 text-[12.5px]">
                      <span className="mr-1 font-bold text-warn">!</span>
                      {pipeline.waitingForBoard} kart(y) czeka na decyzję zarządu (8–11 pkt).
                    </p>
                  )}
                </Card>
              );
            })}
          </div>

          {sources && (
            <Card
              title="Źródła leadów w tym roku"
              description="Liczba nowych szans według źródła · wygrane i skuteczność w module KPI"
              action={
                <Link href="/sources" className="link text-[12.5px]">
                  Źródła →
                </Link>
              }
            >
              <BarList
                empty="Brak szans w tym roku"
                rows={sources
                  .filter((r) => r.source !== "INNE" || r.leads > 0)
                  .map((r) => ({
                    key: r.source,
                    label: LEAD_SOURCE_LABEL[r.source],
                    value: r.leads,
                    display: `${r.leads}${r.won ? ` · ${r.won} wygr.` : ""}`,
                    href: SOURCE_PROFILE[r.source].href ?? undefined,
                    hint: `${r.leads} szans, ${r.meetings} spotkań, ${r.won} wygranych`,
                  }))}
              />
            </Card>
          )}
        </div>

        <aside className="space-y-6">
          <Card title="Wymaga uwagi" description={attention.length ? `${attention.length} spraw` : undefined}>
            <AttentionList items={attention} />
          </Card>

          {kpis && (
            <Card title="Najbliższe sprawy">
              <UpcomingList items={myUpcoming} />
            </Card>
          )}

          {time && (
            <Card
              title="Czas wspólnika ds. komercji"
              description={`${formatHours(timeTotal)} z 12 h w tym tygodniu`}
              action={
                <Link href="/time" className="link text-[12.5px]">
                  Wpisz czas
                </Link>
              }
            >
              <ul className="space-y-3">
                {TIME_CATEGORIES.map((c) => {
                  const spent = time[c] ?? 0;
                  const budget = TIME_BUDGET[c];
                  const { status } = evaluateKpi(
                    { ...KPI_DEFS.find((d) => d.key === "hours_week")!, target: budget },
                    spent,
                    budget,
                    Math.min(1, (now.getTime() - week.start.getTime()) / (week.end.getTime() - week.start.getTime())),
                  );
                  return (
                    <li key={c}>
                      <div className="mb-1 flex justify-between text-[12.5px]">
                        <span>{TIME_CATEGORY_LABEL[c]}</span>
                        <span className="tabular-nums text-muted">
                          <span className="font-semibold text-ink">{formatHours(spent)}</span> / {formatHours(budget)}
                        </span>
                      </div>
                      <Meter value={spent} target={budget} status={timeTotal === 0 ? "NONE" : status} label={TIME_CATEGORY_LABEL[c]} />
                    </li>
                  );
                })}
              </ul>
              {kpis && (
                <div className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-[12.5px]">
                  <StatusBadge status={kpis.hours_week.status} />
                  <span className="text-muted">tempo tygodnia</span>
                </div>
              )}
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}

const KIND_SHORT: Record<string, string> = { SPOTKANIE: "Spotkanie", ROZMOWA: "Rozmowa", FOLLOW_UP: "Follow-up", ZADANIE: "Zadanie" };

function UpcomingList({
  items,
}: {
  items: { id: string; title: string; kind: string; dueAt: Date | null; hasTime: boolean; client: { name: string } | null; opportunityId: string | null }[];
}) {
  if (!items.length) return <p className="text-[13px] text-muted">Brak zaplanowanych spraw.</p>;
  return (
    <ul className="divide-y divide-line">
      {items.map((a) => (
        <li key={a.id}>
          <Link href={a.opportunityId ? `/pipeline/${a.opportunityId}` : "/activities"} className="block py-2.5 hover:bg-surface-3">
            <span className="eyebrow">
              {KIND_SHORT[a.kind] ?? a.kind} · {a.dueAt ? formatDate(a.dueAt) : "bez terminu"}
            </span>
            <span className="mt-0.5 block text-[13.5px] font-semibold leading-snug">{a.title}</span>
            {a.client && <span className="block text-[12px] text-muted">{a.client.name}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
