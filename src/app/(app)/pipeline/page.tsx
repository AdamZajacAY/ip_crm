import Link from "next/link";
import { PipelineBoard, type BoardCard } from "@/components/pipeline/PipelineBoard";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, PageHeader } from "@/components/ui/primitives";
import {
  LEAD_SOURCE_LABEL,
  PATHS,
  PATH_LABEL,
  SEGMENTS,
  SEGMENT_LABEL,
  STAGE_HINT,
  STAGE_LABEL,
  STAGE_PROBABILITY,
  gateDecision,
  gateTotal,
  stagesForPath,
  type LeadSource,
  type SalesPath,
  type Stage,
} from "@/lib/domain";
import { addDays, dayKey, daysUntil, formatDateShort, formatMoney, warsawMidnight } from "@/lib/format";
import { opportunityFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canSeeFinancials, canWriteSales } from "@/lib/rbac";
import { canEditOpportunity } from "@/server/access";
import { formOptions } from "@/server/options";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

type Search = { path?: string; owner?: string; segment?: string };

export default async function PipelinePage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireModule("pipeline");
  const sp = await searchParams;
  const path: SalesPath = PATHS.includes(sp.path as SalesPath) ? (sp.path as SalesPath) : "RELACYJNA";
  const segment = SEGMENTS.includes(sp.segment as never) ? sp.segment : undefined;
  const mine = sp.owner === "moje";
  const financial = canSeeFinancials(user.role);
  const now = new Date();

  const where = {
    path,
    ...(segment ? { client: { segment } } : {}),
    ...(mine ? { OR: [{ ownerId: user.id }, { teamLeadId: user.id }] } : {}),
  };

  const [open, closed, options, unconverted] = await Promise.all([
    prisma.opportunity.findMany({
      where: { ...where, stage: { notIn: ["UMOWA", "PRZEGRANA", "REZYGNACJA"] } },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        stage: true,
        source: true,
        value: true,
        submissionDeadline: true,
        clientId: true,
        contactId: true,
        ownerId: true,
        teamLeadId: true,
        client: { select: { name: true, segment: true } },
        owner: { select: { fullName: true } },
        gate: { select: { scores: true, boardDecision: true } },
        activities: {
          where: { archivedAt: null },
          orderBy: { dueAt: { sort: "asc", nulls: "last" } },
          select: { kind: true, title: true, dueAt: true, hasTime: true, completedAt: true },
        },
        _count: { select: { noteThread: true } },
      },
    }),
    prisma.opportunity.groupBy({
      by: ["stage"],
      where: { ...where, stage: { in: ["UMOWA", "PRZEGRANA", "REZYGNACJA"] }, closedAt: { gte: addDays(now, -90) } },
      _count: { _all: true },
    }),
    formOptions(),
    // Wygrane, które jeszcze nie są klientem — konwersja zamyka proces sprzedaży.
    prisma.opportunity.findMany({
      where: { ...where, stage: "UMOWA", convertedAt: null },
      orderBy: { closedAt: "asc" },
      select: { id: true, title: true, client: { select: { name: true } } },
    }),
  ]);

  const todayStart = warsawMidnight(dayKey(now));
  const cards: BoardCard[] = open.map((o) => {
    const openActs = o.activities.filter((a) => !a.completedAt);
    const doneActs = o.activities.filter((a) => a.completedAt);
    const late = (a: { dueAt: Date | null; hasTime: boolean }) => !!a.dueAt && (a.hasTime ? a.dueAt < now : a.dueAt < todayStart);
    const next = openActs[0];
    const due = next?.dueAt ?? null;
    const overdue = !!next && late(next);
    const lastContact = doneActs
      .filter((a) => (a.kind === "SPOTKANIE" || a.kind === "ROZMOWA") && a.dueAt && a.dueAt <= now)
      .reduce<Date | null>((m, a) => (!m || (a.dueAt as Date) > m ? (a.dueAt as Date) : m), null);
    const deadlineDays = o.submissionDeadline ? daysUntil(o.submissionDeadline, now) : null;
    return {
      id: o.id,
      title: o.title,
      stage: o.stage,
      clientName: o.client.name,
      segment: o.client.segment,
      sourceLabel: LEAD_SOURCE_LABEL[o.source as LeadSource] ?? o.source,
      owner: o.owner?.fullName ?? null,
      value: financial ? o.value : undefined,
      gate: o.gate ? { total: gateTotal(o.gate.scores), decision: gateDecision(o.gate) } : null,
      nextStep: next ? { label: next.title, due: due ? formatDateShort(due) : null, overdue } : null,
      clientId: o.clientId,
      contactId: o.contactId,
      canEdit: canEditOpportunity(user, o),
      counts: {
        meetings: doneActs.filter((a) => a.kind === "SPOTKANIE").length,
        calls: doneActs.filter((a) => a.kind === "ROZMOWA").length,
        open: openActs.length,
        overdue: openActs.filter(late).length,
        notes: o._count.noteThread,
      },
      lastContactDays: lastContact ? Math.max(0, -(daysUntil(lastContact, now) ?? 0)) : null,
      deadline:
        deadlineDays !== null && deadlineDays >= 0
          ? { label: `złożenie ${formatDateShort(o.submissionDeadline)} · ${deadlineDays} dni`, days: deadlineDays }
          : null,
    };
  });

  const columns = stagesForPath(path).map((s) => ({
    stage: s,
    label: STAGE_LABEL[s],
    hint: STAGE_HINT[s],
    probability: STAGE_PROBABILITY[s],
  }));

  const totalValue = financial ? open.reduce((s, o) => s + (o.value ?? 0), 0) : 0;
  const closedCount = (stage: Stage) => closed.find((c) => c.stage === stage)?._count._all ?? 0;

  const qs = (patch: Partial<Search>) => {
    const next = { path, owner: mine ? "moje" : undefined, segment, ...patch };
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    return `/pipeline?${p.toString()}`;
  };

  return (
    <>
      <PageHeader
        title="Pipeline"
        description="Przeciągnij kartę, żeby zmienić etap. Za bramkę go/no-go przechodzi tylko szansa z decyzją GO."
        actions={
          <FormDialog
            title="Nowa szansa"
            trigger="+ Nowa szansa"
            fields={opportunityFields(options, { withClient: true, financial })}
            initial={{ path, source: path === "FORMALNA" ? "KONKURSY_PRZETARGI" : "" }}
            url="/api/opportunities"
            redirectTo="/pipeline/{id}"
            successMessage="Szansa dodana"
          />
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav className="flex rounded-[3px] border border-ink p-0.5" aria-label="Ścieżka">
          {PATHS.map((p) => (
            <Link
              key={p}
              href={qs({ path: p })}
              className={`rounded-[2px] px-3.5 py-1.5 text-[13px] font-semibold ${p === path ? "bg-ink text-white" : "hover:bg-surface-3"}`}
            >
              {PATH_LABEL[p]}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
          <span className="eyebrow mr-1">Segment</span>
          <FilterLink href={qs({ segment: undefined })} active={!segment}>
            Wszystkie
          </FilterLink>
          {SEGMENTS.map((s) => (
            <FilterLink key={s} href={qs({ segment: s })} active={segment === s} title={SEGMENT_LABEL[s]}>
              {s}
            </FilterLink>
          ))}
          <span className="eyebrow ml-3 mr-1">Prowadzi</span>
          <FilterLink href={qs({ owner: undefined })} active={!mine}>
            Wszyscy
          </FilterLink>
          <FilterLink href={qs({ owner: "moje" })} active={mine}>
            Moje
          </FilterLink>
        </div>
      </div>

      <p className="mb-4 text-[13px] text-ink-soft">
        {open.length} otwartych
        {financial && totalValue > 0 ? <> · {formatMoney(totalValue, true)} honorariów w grze</> : null}
      </p>

      <PipelineBoard
        columns={columns}
        cards={cards}
        showValue={financial}
        options={options}
        salesWriter={canWriteSales(user.role)}
        userId={user.id}
        today={dayKey(now)}
      />

      <Card className="mt-6" title="Zamknięte w ostatnich 90 dniach" padded>
        <div className="flex flex-wrap gap-x-8 gap-y-2 text-[13px]">
          <span>
            <span className="mr-1 font-bold text-good">✓</span>Umowy: <strong>{closedCount("UMOWA")}</strong>
          </span>
          <span>
            <span className="mr-1 font-bold text-crit">✕</span>Przegrane: <strong>{closedCount("PRZEGRANA")}</strong>
          </span>
          <span>
            <span className="mr-1 font-bold text-muted">–</span>Rezygnacje po go/no-go: <strong>{closedCount("REZYGNACJA")}</strong>
          </span>
          <Link href="/kpi#czynniki" className="link ml-auto">
            Czynniki wygranych i przegranych →
          </Link>
        </div>
        {unconverted.length > 0 && (
          <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-[13px]">
            {unconverted.map((o) => (
              <li key={o.id} className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-bold text-warn" aria-hidden="true">
                  !
                </span>
                <span>
                  <strong>{o.client.name}</strong> <span className="text-muted">· {o.title} · umowa, jeszcze nie klient</span>
                </span>
                <Link href={`/pipeline/${o.id}`} className="link ml-auto font-semibold">
                  Konwertuj na klienta →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function FilterLink({ href, active, children, title }: { href: string; active: boolean; children: React.ReactNode; title?: string }) {
  return (
    <Link
      href={href}
      title={title}
      className={`rounded-[2px] border px-2 py-1 font-semibold ${active ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}
    >
      {children}
    </Link>
  );
}
