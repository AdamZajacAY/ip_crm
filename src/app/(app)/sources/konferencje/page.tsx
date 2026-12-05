import { SourcesNav } from "@/components/SourcesNav";
import { ActionButton } from "@/components/ui/ActionButton";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, Figure, KpiTile, PageHeader, Pill, SegmentTag } from "@/components/ui/primitives";
import { EVENT_STATUS_LABEL, labelOf } from "@/lib/domain";
import { addDays, formatDate, formatDateShort, toDateInput, yearOf } from "@/lib/format";
import { activityFields, eventFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canWriteSales } from "@/lib/rbac";
import { formOptions } from "@/server/options";
import { computeKpis } from "@/server/services/metrics";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

const DAY = 86_400_000;

export default async function EventsPage() {
  const user = await requireModule("sources");
  const now = new Date();
  const year = yearOf(now);
  const salesWriter = canWriteSales(user.role);

  const [kpis, events, options] = await Promise.all([
    computeKpis(now),
    prisma.event.findMany({
      where: { OR: [{ startDate: { gte: addDays(now, -400) } }, { status: { in: ["PLANOWANE", "POTWIERDZONE"] } }] },
      orderBy: { startDate: "asc" },
      include: {
        activities: { select: { id: true, kind: true, completedAt: true } },
        _count: { select: { opportunities: true } },
      },
    }),
    formOptions(),
  ]);

  const upcoming = events.filter((e) => (e.endDate ?? e.startDate) >= addDays(now, -1) && e.status !== "ODBYTE" && e.status !== "ODRZUCONE");
  const past = events.filter((e) => !upcoming.includes(e)).reverse();
  const thisYear = events.filter((e) => e.startDate >= year.start && e.startDate < year.end && e.status !== "ODRZUCONE");

  const row = (e: (typeof events)[number]) => {
    const end = e.endDate ?? e.startDate;
    const held = e.activities.filter((a) => a.completedAt && (a.kind === "SPOTKANIE" || a.kind === "ROZMOWA")).length;
    // Follow-up do 48 godzin po wydarzeniu: liczone od końca ostatniego dnia.
    const followDue = new Date(end.getTime() + DAY + 48 * 3600_000);
    const followState =
      e.status !== "ODBYTE"
        ? null
        : e.followUpDoneAt
          ? e.followUpDoneAt <= followDue
            ? "ok"
            : "late"
          : now > followDue
            ? "overdue"
            : "pending";
    return (
      <li key={e.id} className="px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
              <span className="font-semibold uppercase tracking-[0.06em] text-ink">
                {formatDateShort(e.startDate)}
                {e.endDate && e.endDate.getTime() !== e.startDate.getTime() ? `–${formatDateShort(e.endDate)}` : ""}
              </span>
              {e.city && <span>{e.city}</span>}
              {e.organizer && <span>{e.organizer}</span>}
              <Pill tone={e.status === "POTWIERDZONE" ? "accent" : e.status === "ODBYTE" ? "dark" : "outline"}>
                {labelOf(EVENT_STATUS_LABEL, e.status)}
              </Pill>
            </p>
            <p className="mt-1 text-[14px] font-semibold">{e.name}</p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-soft">
              {e.segments.map((s) => (
                <SegmentTag key={s} segment={s} />
              ))}
              {e.hasTalk ? (
                <span className="ml-1">
                  <span className="mr-1 font-bold text-good">✓</span>Wystąpienie: {e.talkTitle ?? "temat do ustalenia"}
                </span>
              ) : (
                <span className="ml-1 text-muted">bez wystąpienia</span>
              )}
            </p>
          </div>
          {salesWriter && (
            <span className="flex flex-wrap gap-1">
              {e.status !== "ODBYTE" && e.status !== "ODRZUCONE" && end <= now && (
                <ActionButton url={`/api/events/${e.id}`} body={{ status: "ODBYTE" }} success="Zapisano">
                  Odbyte
                </ActionButton>
              )}
              {(followState === "pending" || followState === "overdue") && (
                <ActionButton url={`/api/events/${e.id}`} body={{ followUpDone: true }} success="Follow-up zapisany">
                  Follow-up zrobiony
                </ActionButton>
              )}
              <FormDialog
                title={`Spotkanie na: ${e.name}`}
                trigger="+ Spotkanie"
                triggerVariant="secondary"
                triggerSize="sm"
                fields={activityFields(options, { fixed: { eventId: e.id }, salesWriter })}
                initial={{ eventId: e.id, kind: "SPOTKANIE", ownerId: user.id, date: toDateInput(e.startDate), newContact: true }}
                url="/api/activities"
                successMessage="Dodano"
              />
              <FormDialog
                title="Edycja wydarzenia"
                trigger="Edytuj"
                triggerVariant="ghost"
                triggerSize="sm"
                fields={eventFields()}
                initial={{
                  name: e.name,
                  organizer: e.organizer ?? "",
                  city: e.city ?? "",
                  startDate: toDateInput(e.startDate),
                  endDate: toDateInput(e.endDate),
                  status: e.status,
                  meetingsPlanned: e.meetingsPlanned === null ? "" : String(e.meetingsPlanned),
                  segments: e.segments,
                  hasTalk: e.hasTalk,
                  talkTitle: e.talkTitle ?? "",
                  notes: e.notes ?? "",
                }}
                url={`/api/events/${e.id}`}
                method="PATCH"
                successMessage="Zapisano"
              />
            </span>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-4 border-t border-line pt-3 sm:grid-cols-4">
          <Figure label="Umówione przed" value={e.meetingsPlanned ?? "—"} hint="cel 3–5" />
          <Figure label="Spotkania odbyte" value={held} hint="cel ≥ 3" />
          <Figure label="Szanse z wydarzenia" value={e._count.opportunities} />
          <div>
            <p className="eyebrow">Follow-up 48 h</p>
            <p className="mt-1.5 text-[13px] font-semibold">
              {followState === null && <span className="text-muted">po wydarzeniu</span>}
              {followState === "ok" && <span className="text-good">✓ w terminie</span>}
              {followState === "late" && <span className="text-warn">! po terminie</span>}
              {followState === "pending" && <span className="text-ink">do {formatDate(followDue)}</span>}
              {followState === "overdue" && <span className="text-crit">✕ zaległy</span>}
            </p>
          </div>
        </div>
        {e.notes && <p className="mt-3 whitespace-pre-line text-[12.5px] text-ink-soft">{e.notes}</p>}
      </li>
    );
  };

  return (
    <>
      <PageHeader
        eyebrow="Źródło 3 · spotkania na żywo"
        title="Konferencje branżowe"
        description="Mniej wydarzeń, lepiej przygotowanych: 4–6 w roku, wystąpienie lub panel zamiast stoiska, 3–5 spotkań umówionych przed, follow-up do 48 godzin po."
        actions={
          salesWriter && (
            <FormDialog
              title="Nowe wydarzenie"
              trigger="+ Wydarzenie"
              fields={eventFields()}
              initial={{ status: "PLANOWANE", segments: [] }}
              url="/api/events"
              successMessage="Dodano"
            />
          )
        }
      />
      <SourcesNav active="konferencje" />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-[3px] border border-line bg-surface p-4">
          <Figure
            label={`Wydarzenia ${year.label}`}
            value={thisYear.length}
            hint={thisYear.length > 6 ? "! ponad 6 — rozważ selekcję" : "cel 4–6 w roku"}
          />
        </div>
        <KpiTile kpi={kpis.talks_year} />
        <KpiTile kpi={kpis.meetings_per_event} />
      </div>

      <div className="space-y-6">
        <Card title="Nadchodzące" description={`${upcoming.length}`} padded={false}>
          {upcoming.length ? <ul className="divide-y divide-line">{upcoming.map(row)}</ul> : <p className="px-5 py-4 text-[13px] text-muted">Brak zaplanowanych wydarzeń.</p>}
        </Card>
        <Card title="Odbyte i odrzucone" padded={false}>
          {past.length ? <ul className="divide-y divide-line">{past.map(row)}</ul> : <p className="px-5 py-4 text-[13px] text-muted">Brak.</p>}
        </Card>
      </div>
    </>
  );
}
