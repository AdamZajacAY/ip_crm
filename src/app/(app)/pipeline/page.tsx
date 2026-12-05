import Link from "next/link";
import { PipelineBoard, type BoardCard } from "@/components/pipeline/PipelineBoard";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, PageHeader } from "@/components/ui/primitives";
import {
  LEAD_SOURCE_LABEL,
  PATHS,
  PATH_DESC,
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
import { addDays, daysUntil, formatDateShort, formatMoney } from "@/lib/format";
import { opportunityFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canSeeFinancials } from "@/lib/rbac";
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

  const [open, closed, options] = await Promise.all([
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
        client: { select: { name: true, segment: true } },
        owner: { select: { fullName: true } },
        gate: { select: { scores: true, boardDecision: true } },
        activities: {
          where: { completedAt: null },
          orderBy: { dueAt: "asc" },
          take: 1,
          select: { title: true, dueAt: true, hasTime: true },
        },
      },
    }),
    prisma.opportunity.groupBy({
      by: ["stage"],
      where: { ...where, stage: { in: ["UMOWA", "PRZEGRANA", "REZYGNACJA"] }, closedAt: { gte: addDays(now, -90) } },
      _count: { _all: true },
    }),
    formOptions(),
  ]);

  const cards: BoardCard[] = open.map((o) => {
    const next = o.activities[0];
    const due = next?.dueAt ?? null;
    const overdue = !!due && (next.hasTime ? due < now : (daysUntil(due, now) ?? 0) < 0);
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
        eyebrow="Proces sprzedaży"
        title="Pipeline"
        description="Dwie ścieżki sprzedaży z jedną bramką go/no-go. Szansę przesuwasz, przeciągając kartę; do etapów za bramką przechodzi tylko szansa z decyzją GO."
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
        {PATH_DESC[path]} <span className="text-muted">·</span> {open.length} otwartych
        {financial && totalValue > 0 ? <> · {formatMoney(totalValue, true)} honorariów w grze</> : null}
      </p>

      <PipelineBoard columns={columns} cards={cards} showValue={financial} />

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
