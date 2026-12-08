import type { Prisma } from "../../generated/prisma/client";
import { ACTIVITY_KIND_LABEL, RECURRENCE_SHORT, orgHref, type ActivityKind, type Recurrence } from "@/lib/domain";
import { activityInitial } from "@/lib/forms";
import { dayKey, formatDate, formatDateTime, formatWhen } from "@/lib/format";
import { canWriteSales } from "@/lib/rbac";
import { canEditActivity } from "@/server/access";
import type { CurrentUser } from "@/server/session";
import type { ActivityItem } from "@/components/activities/ActivityList";

export const activitySelect = {
  id: true,
  kind: true,
  title: true,
  description: true,
  dueAt: true,
  endAt: true,
  hasTime: true,
  location: true,
  newContact: true,
  completedAt: true,
  outcome: true,
  recurrence: true,
  recurrenceUntil: true,
  seriesId: true,
  archivedAt: true,
  ownerId: true,
  createdById: true,
  clientId: true,
  contactId: true,
  opportunityId: true,
  partnerId: true,
  eventId: true,
  owner: { select: { fullName: true } },
  client: { select: { name: true, status: true } },
  contact: { select: { fullName: true } },
  opportunity: { select: { title: true } },
  partner: { select: { fullName: true } },
  event: { select: { name: true } },
  notes: {
    orderBy: { createdAt: "asc" },
    select: { id: true, body: true, createdAt: true, authorId: true, author: { select: { fullName: true } } },
  },
} satisfies Prisma.ActivitySelect;

type Row = Prisma.ActivityGetPayload<{ select: typeof activitySelect }>;

/** Rekord aktywności → dane dla listy (serializowalne, z gotowymi etykietami). */
export function toActivityItem(a: Row, user: CurrentUser, now: Date = new Date()): ActivityItem {
  const overdue = !a.completedAt && !a.archivedAt && !!a.dueAt && (a.hasTime ? a.dueAt < now : dayKey(a.dueAt) < dayKey(now));
  const recurrence = a.recurrence ? RECURRENCE_SHORT[a.recurrence as Recurrence] : null;
  return {
    id: a.id,
    kind: a.kind,
    kindLabel: ACTIVITY_KIND_LABEL[a.kind as ActivityKind] ?? a.kind,
    title: a.title,
    description: a.description,
    outcome: a.outcome,
    when: formatWhen(a.dueAt, a.endAt, a.hasTime),
    location: a.location,
    done: !!a.completedAt,
    overdue,
    newContact: a.newContact,
    recurrence: recurrence ? `${recurrence}${a.recurrenceUntil ? ` do ${formatDate(a.recurrenceUntil)}` : ""}` : null,
    archived: !!a.archivedAt,
    notes: a.notes.map((n) => ({
      id: n.id,
      body: n.body,
      author: n.author?.fullName ?? "—",
      at: formatDateTime(n.createdAt),
      canEdit: n.authorId === user.id || canWriteSales(user.role),
    })),
    owner: a.owner.fullName,
    context: [
      a.client && { label: a.client.name, href: orgHref(a.clientId!, a.client.status) },
      a.opportunity && { label: a.opportunity.title, href: `/pipeline/${a.opportunityId}` },
      a.contact && { label: a.contact.fullName, href: a.clientId ? orgHref(a.clientId, a.client?.status) : null },
      a.partner && { label: `Partner: ${a.partner.fullName}`, href: "/sources/rekomendacje" },
      a.event && { label: a.event.name, href: "/sources/konferencje" },
    ].filter(Boolean) as ActivityItem["context"],
    canEdit: canEditActivity(user, a),
    initial: activityInitial(a),
    fixed: {
      ...(a.opportunityId ? { opportunityId: a.opportunityId } : {}),
      ...(a.partnerId ? { partnerId: a.partnerId } : {}),
      ...(a.eventId ? { eventId: a.eventId } : {}),
    },
  };
}
