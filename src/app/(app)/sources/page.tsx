import Link from "next/link";
import { SourcesNav } from "@/components/SourcesNav";
import { Card, Dots, PageHeader, SegmentTag } from "@/components/ui/primitives";
import {
  LEAD_SOURCES,
  LEAD_SOURCE_LABEL,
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
        title="Źródła leadów"
      />
      <SourcesNav active="przeglad" />

      <Card
        title="Które źródło działa w którym segmencie"
        description={`Kropki: siła źródła (0–3) · liczby: szanse z ${year.label} · prowadzi wspólnik ds. komercji, chyba że zaznaczono`}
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
                      {p.leads !== "Wspólnik ds. komercji" && <span className="block text-[11.5px] text-muted">prowadzi: {p.leads}</span>}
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
          Skuteczność = wygrane / zamknięte (wygrane, przegrane, rezygnacje).
        </p>
      </Card>
    </>
  );
}
