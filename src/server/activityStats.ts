import type { Prisma } from "../../generated/prisma/client";
import { ACTIVITY_KIND_LABEL, type ActivityKind } from "@/lib/domain";
import { dayKey, formatWhen, warsawMidnight } from "@/lib/format";
import { prisma } from "@/lib/prisma";

/**
 * Wskaźniki kontaktu per klient albo szansa — liczone z aktywności przy każdym odczycie
 * (zasada „liczone, nie wpisywane”). Te same aktywności zasilają tygodniowe KPI sprzedaży.
 * Archiwum nie liczy się do planów i zaległości; odbyte spotkania i telefony liczą się zawsze.
 */
export type ContactStats = {
  meetingsDone: number;
  meetingsPlanned: number;
  callsDone: number;
  callsPlanned: number;
  tasksOpen: number;
  overdue: number;
  notes: number;
  archived: number;
  lastContactAt: Date | null;
  next: { label: string; when: string; overdue: boolean } | null;
};

export async function contactStats(
  scope: { clientId: string } | { opportunityId: string },
  now: Date = new Date(),
): Promise<ContactStats> {
  const where: Prisma.ActivityWhereInput = scope;
  const open: Prisma.ActivityWhereInput = { ...where, completedAt: null, archivedAt: null };
  const todayStart = warsawMidnight(dayKey(now));
  const noteWhere: Prisma.NoteWhereInput =
    "clientId" in scope
      ? { OR: [{ clientId: scope.clientId }, { activity: { clientId: scope.clientId } }, { opportunity: { clientId: scope.clientId } }] }
      : { OR: [{ opportunityId: scope.opportunityId }, { activity: { opportunityId: scope.opportunityId } }] };

  const [done, planned, overdue, last, next, notes, archived] = await Promise.all([
    prisma.activity.groupBy({ by: ["kind"], where: { ...where, completedAt: { not: null } }, _count: { _all: true } }),
    prisma.activity.groupBy({ by: ["kind"], where: open, _count: { _all: true } }),
    prisma.activity.count({
      where: { ...open, OR: [{ hasTime: true, dueAt: { lt: now } }, { hasTime: false, dueAt: { lt: todayStart } }] },
    }),
    prisma.activity.aggregate({
      where: { ...where, completedAt: { not: null }, kind: { in: ["SPOTKANIE", "ROZMOWA"] }, dueAt: { lte: now } },
      _max: { dueAt: true },
    }),
    prisma.activity.findFirst({
      where: open,
      orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }],
      select: { kind: true, title: true, dueAt: true, endAt: true, hasTime: true },
    }),
    prisma.note.count({ where: noteWhere }),
    prisma.activity.count({ where: { ...where, archivedAt: { not: null } } }),
  ]);

  const count = (rows: typeof done, kinds: string[]) => rows.filter((r) => kinds.includes(r.kind)).reduce((s, r) => s + r._count._all, 0);
  const nextOverdue = !!next?.dueAt && (next.hasTime ? next.dueAt < now : next.dueAt < todayStart);
  return {
    meetingsDone: count(done, ["SPOTKANIE"]),
    meetingsPlanned: count(planned, ["SPOTKANIE"]),
    callsDone: count(done, ["ROZMOWA"]),
    callsPlanned: count(planned, ["ROZMOWA"]),
    tasksOpen: count(planned, ["ZADANIE", "FOLLOW_UP"]),
    overdue,
    notes,
    archived,
    lastContactAt: last._max.dueAt,
    next: next
      ? {
          label: `${ACTIVITY_KIND_LABEL[next.kind as ActivityKind] ?? next.kind}: ${next.title}`,
          when: formatWhen(next.dueAt, next.endAt, next.hasTime),
          overdue: nextOverdue,
        }
      : null,
  };
}
