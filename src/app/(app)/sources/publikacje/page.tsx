import { SourcesNav } from "@/components/SourcesNav";
import { WeekColumns } from "@/components/charts/charts";
import { ActionButton } from "@/components/ui/ActionButton";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, KpiTile, PageHeader, Pill } from "@/components/ui/primitives";
import {
  PUBLICATION_CHANNEL_LABEL,
  PUBLICATION_FORMAT_LABEL,
  PUBLICATION_PILLARS,
  PUBLICATION_PILLAR_DESC,
  PUBLICATION_PILLAR_LABEL,
  PUBLICATION_STATUSES,
  PUBLICATION_STATUS_LABEL,
  labelOf,
} from "@/lib/domain";
import { addDays, formatDate, quarterOf, toDateInput } from "@/lib/format";
import { publicationFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canWriteSales } from "@/lib/rbac";
import { formOptions } from "@/server/options";
import { computeKpis, weeklyHistory } from "@/server/services/metrics";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function PublicationsPage() {
  const user = await requireModule("sources");
  const now = new Date();
  const quarter = quarterOf(now);
  const salesWriter = canWriteSales(user.role);

  const [kpis, history, pubs, options] = await Promise.all([
    computeKpis(now),
    weeklyHistory(8, now),
    prisma.publication.findMany({
      where: { OR: [{ status: { not: "OPUBLIKOWANA" } }, { publishedAt: { gte: addDays(now, -120) } }] },
      orderBy: [{ plannedAt: { sort: "asc", nulls: "last" } }, { publishedAt: "desc" }],
      include: { author: { select: { fullName: true } } },
    }),
    formOptions(),
  ]);

  const publishedQ = pubs.filter((p) => p.status === "OPUBLIKOWANA" && p.publishedAt && p.publishedAt >= quarter.start);
  const posts = history.values.posts_week ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Źródło 4 · świadomość i wsparcie outreachu"
        title="LinkedIn publikacje"
        description="Profil wspólnika jako główny kanał, strona firmy jako drugi. Dwa posty tygodniowo, 15 minut dziennie na komentarze, trzy case studies na kwartał."
        actions={
          salesWriter && (
            <FormDialog
              title="Nowa publikacja"
              trigger="+ Publikacja"
              fields={publicationFields(options)}
              initial={{ status: "POMYSL", channel: "PROFIL_WSPOLNIKA", format: "POST", pillar: "REALIZACJE", authorId: user.id }}
              url="/api/publications"
              successMessage="Dodano"
            />
          )
        }
      />
      <SourcesNav active="publikacje" />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <KpiTile kpi={kpis.posts_week} />
        <KpiTile kpi={kpis.case_studies_q} />
        <div className="rounded-[3px] border border-line bg-surface p-4">
          <p className="text-[12.5px] font-medium text-ink-soft">Posty w ostatnich 8 tygodniach</p>
          <p className="mt-1 text-[11.5px] text-muted">linia przerywana = cel {history.targets.posts_week} / tydz.</p>
          <div className="mt-3">
            <WeekColumns
              values={posts}
              target={history.targets.posts_week}
              labels={history.weeks.map((w) => w.label)}
              format={(v) => (v === null ? "brak danych" : `${v} post.`)}
            />
          </div>
        </div>
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {PUBLICATION_PILLARS.map((p) => {
          const n = publishedQ.filter((x) => x.pillar === p).length;
          return (
            <div key={p} className="rounded-[3px] border border-line bg-surface p-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[14px] font-semibold">{PUBLICATION_PILLAR_LABEL[p]}</p>
                <p className="text-[12px] tabular-nums text-muted" title={`Opublikowane w ${quarter.label}`}>
                  <span className="text-[18px] font-semibold text-ink">{n}</span> w kw.
                </p>
              </div>
              <p className="mt-1.5 text-[12px] leading-snug text-ink-soft">{PUBLICATION_PILLAR_DESC[p]}</p>
            </div>
          );
        })}
      </div>

      <div className="space-y-6">
        {PUBLICATION_STATUSES.map((status) => {
          const list = pubs.filter((p) => p.status === status);
          if (!list.length && status !== "ZAPLANOWANA") return null;
          return (
            <Card
              key={status}
              title={PUBLICATION_STATUS_LABEL[status]}
              description={status === "OPUBLIKOWANA" ? "Ostatnie 120 dni" : `${list.length}`}
              padded={false}
            >
              {list.length === 0 ? (
                <p className="px-5 py-4 text-[13px] text-muted">Nic nie zaplanowano — dwa posty w tygodniu wymagają kolejki.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Temat</th>
                        <th>Filar</th>
                        <th>Format</th>
                        <th>Kanał</th>
                        <th>{status === "OPUBLIKOWANA" ? "Opublikowano" : "Plan"}</th>
                        <th>Autor</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((p) => (
                        <tr key={p.id}>
                          <td>
                            {p.url ? (
                              <a href={p.url} target="_blank" rel="noreferrer" className="font-semibold hover:underline">
                                {p.title} ↗
                              </a>
                            ) : (
                              <span className="font-semibold">{p.title}</span>
                            )}
                            {p.notes && <span className="block max-w-md truncate text-[11.5px] text-muted">{p.notes}</span>}
                          </td>
                          <td className="text-ink-soft">{labelOf(PUBLICATION_PILLAR_LABEL, p.pillar)}</td>
                          <td>
                            {p.format === "CASE_STUDY" ? (
                              <Pill tone="accent">Case study</Pill>
                            ) : (
                              <span className="text-ink-soft">{labelOf(PUBLICATION_FORMAT_LABEL, p.format)}</span>
                            )}
                          </td>
                          <td className="text-ink-soft">{labelOf(PUBLICATION_CHANNEL_LABEL, p.channel)}</td>
                          <td className="whitespace-nowrap text-ink-soft">
                            {status === "OPUBLIKOWANA" ? formatDate(p.publishedAt) : formatDate(p.plannedAt)}
                          </td>
                          <td className="text-ink-soft">{p.author?.fullName ?? "—"}</td>
                          <td className="whitespace-nowrap text-right">
                            {salesWriter && (
                              <span className="inline-flex gap-1">
                                {status !== "OPUBLIKOWANA" && (
                                  <ActionButton
                                    url={`/api/publications/${p.id}`}
                                    body={{ status: "OPUBLIKOWANA", publishedAt: toDateInput(now) }}
                                    success="Opublikowano"
                                  >
                                    Opublikowano
                                  </ActionButton>
                                )}
                                <FormDialog
                                  title="Edycja publikacji"
                                  trigger="Edytuj"
                                  triggerVariant="ghost"
                                  triggerSize="sm"
                                  fields={publicationFields(options)}
                                  initial={{
                                    title: p.title,
                                    pillar: p.pillar,
                                    channel: p.channel,
                                    format: p.format,
                                    status: p.status,
                                    plannedAt: toDateInput(p.plannedAt),
                                    publishedAt: toDateInput(p.publishedAt),
                                    authorId: p.authorId ?? "",
                                    url: p.url ?? "",
                                    notes: p.notes ?? "",
                                  }}
                                  url={`/api/publications/${p.id}`}
                                  method="PATCH"
                                  successMessage="Zapisano"
                                />
                                <ActionButton
                                  url={`/api/publications/${p.id}`}
                                  method="DELETE"
                                  variant="ghost"
                                  confirm="Usunąć publikację?"
                                  success="Usunięto"
                                  title="Usuń"
                                >
                                  ✕
                                </ActionButton>
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
