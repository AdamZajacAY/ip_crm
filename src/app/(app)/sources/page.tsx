import Link from "next/link";
import { SourcesNav } from "@/components/SourcesNav";
import { Card, Dots, PageHeader, SegmentTag } from "@/components/ui/primitives";
import {
  LEAD_SOURCES,
  LEAD_SOURCE_LABEL,
  NEW_LEAD_SOURCES,
  SEGMENTS,
  SEGMENT_LABEL,
  SEGMENT_PRIORITY,
  SOURCE_PROFILE,
} from "@/lib/domain";
import { formatMoney, formatPercent, yearOf } from "@/lib/format";
import { canSeeFinancials } from "@/lib/rbac";
import { sourceAnalysis } from "@/server/services/metrics";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function SourcesPage() {
  const user = await requireModule("sources");
  const year = yearOf(new Date());
  const rows = await sourceAnalysis(year);
  const financial = canSeeFinancials(user.role);
  const byKey = Object.fromEntries(rows.map((r) => [r.source, r]));
  const shown = LEAD_SOURCES.filter((s) => s !== "INNE" || (byKey[s]?.leads ?? 0) > 0);

  return (
    <>
      <PageHeader
        eyebrow="Pozyskiwanie klientów 2027"
        title="Źródła leadów"
        description="Pięć nowych źródeł zasila ścieżkę relacyjną; konkursy i przetargi zostają bez zmian. Siła źródła w segmencie to ocena z prezentacji — obok widać, co mówią dane."
      />
      <SourcesNav active="przeglad" />

      <Card
        title="Które źródło działa w którym segmencie"
        description={`Kropki: ocena AdviseYou (3 = główne źródło, 0 = nie działa) · liczby: szanse z ${year.label}`}
        padded={false}
      >
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Źródło</th>
                {SEGMENTS.map((s) => (
                  <th key={s} className="text-center" title={SEGMENT_LABEL[s]}>
                    <span className="inline-flex flex-col items-center gap-1">
                      <SegmentTag segment={s} />
                      <span className="text-[10px] font-medium normal-case tracking-normal">{SEGMENT_PRIORITY[s]}</span>
                    </span>
                  </th>
                ))}
                <th>Rola w lejku</th>
                <th>Wsparcie COO</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const p = SOURCE_PROFILE[s];
                const r = byKey[s];
                return (
                  <tr key={s}>
                    <td>
                      {p.href ? (
                        <Link href={p.href} className="font-semibold hover:underline">
                          {LEAD_SOURCE_LABEL[s]}
                        </Link>
                      ) : (
                        <span className="font-semibold">{LEAD_SOURCE_LABEL[s]}</span>
                      )}
                      <span className="block text-[11.5px] text-muted">
                        {NEW_LEAD_SOURCES.includes(s) ? "nowe źródło · " : ""}prowadzi: {p.leads}
                      </span>
                    </td>
                    {SEGMENTS.map((seg) => (
                      <td key={seg} className="text-center">
                        <span className="inline-flex flex-col items-center gap-1">
                          <Dots value={p.strength[seg]} />
                          <span className="text-[11.5px] tabular-nums text-muted" title={`Szanse z segmentu ${seg} w tym roku`}>
                            {r?.bySegment[seg] ? r.bySegment[seg] : "·"}
                          </span>
                        </span>
                      </td>
                    ))}
                    <td className="text-ink-soft">{p.funnelRole}</td>
                    <td className="text-ink-soft">{p.cooSupport}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-[11.5px] text-muted">
          Ocena siły źródeł do weryfikacji po dwóch kwartałach — gdy liczby w kolumnie segmentu rozchodzą się z kropkami, warto
          wrócić do alokacji czasu wspólnika.
        </p>
      </Card>

      <Card className="mt-6" title={`Wyniki źródeł · ${year.label}`} description="Według daty leada" padded={false}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Źródło</th>
                <th className="num">Szanse</th>
                <th className="num">Spotkania</th>
                <th className="num">Otwarte</th>
                <th className="num">Wygrane</th>
                <th className="num">Przegr./rez.</th>
                <th className="num">Skuteczność</th>
                {financial && <th className="num">Wygrane honoraria</th>}
                {financial && <th className="num">Pipeline ważony</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const r = byKey[s];
                return (
                  <tr key={s}>
                    <td className="font-semibold">{LEAD_SOURCE_LABEL[s]}</td>
                    <td className="num">{r.leads}</td>
                    <td className="num">{r.meetings}</td>
                    <td className="num">{r.open}</td>
                    <td className="num">{r.won}</td>
                    <td className="num">{r.lost}</td>
                    <td className="num">{formatPercent(r.winRate)}</td>
                    {financial && <td className="num">{r.wonValue ? formatMoney(r.wonValue, true) : "—"}</td>}
                    {financial && <td className="num">{r.pipelineWeighted ? formatMoney(r.pipelineWeighted, true) : "—"}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-[11.5px] text-muted">
          Skuteczność = wygrane / (wygrane + przegrane + rezygnacje). „—” oznacza brak zamkniętych szans, nie zero.
        </p>
      </Card>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {NEW_LEAD_SOURCES.map((s) => (
          <Link
            key={s}
            href={SOURCE_PROFILE[s].href ?? "/sources"}
            className="rounded-[3px] border border-line bg-surface p-4 hover:border-ink"
          >
            <p className="eyebrow">Przestrzeń robocza</p>
            <p className="mt-1.5 text-[14px] font-semibold">{LEAD_SOURCE_LABEL[s]}</p>
            <p className="mt-1 text-[12px] leading-snug text-ink-soft">{SOURCE_PROFILE[s].funnelRole}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
