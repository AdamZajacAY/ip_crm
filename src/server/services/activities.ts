import type { z } from "zod";
import type { Activity } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isContactKind, nextRecurrenceDay, type Recurrence } from "@/lib/domain";
import { canWriteSales } from "@/lib/rbac";
import { dateOnlyUtc, dayKey, fromDateTimeInput, toDateTimeInput } from "@/lib/format";
import { ApiError } from "@/server/api";
import { canEditActivity, canEditOpportunity } from "@/server/access";
import { audit } from "@/server/services/audit";
import { promoteClientStatus, touchLastContact } from "@/server/services/contact";
import type { CurrentUser } from "@/server/session";
import type { activityCreateSchema, activityPatchSchema } from "@/server/validators/schemas";

type CreateInput = z.output<typeof activityCreateSchema>;
type PatchInput = z.output<typeof activityPatchSchema>;

type Timing = { dueAt: Date | null; endAt: Date | null; hasTime: boolean };

/**
 * Dzień i godzina „od” oraz opcjonalnie dzień i godzina „do” (czas warszawski) → termin w bazie.
 * Bez godzin: wydarzenie całodniowe, z „do” — kilkudniowe.
 */
function composeTiming(
  date: string | null | undefined,
  timeFrom: string | null | undefined,
  dateTo: string | null | undefined,
  timeTo: string | null | undefined,
): Timing {
  if (!date) {
    if (dateTo || timeFrom || timeTo) throw new ApiError(422, "Podaj dzień rozpoczęcia");
    return { dueAt: null, endAt: null, hasTime: false };
  }
  const endDay = dateTo || date;
  if (endDay < date) throw new ApiError(422, "Dzień „do” nie może być przed dniem „od”");
  if (!timeFrom) {
    if (timeTo) throw new ApiError(422, "Godzina „do” wymaga godziny „od”");
    return { dueAt: dateOnlyUtc(date), endAt: endDay > date ? dateOnlyUtc(endDay) : null, hasTime: false };
  }
  const dueAt = fromDateTimeInput(`${date}T${timeFrom}`);
  if (!timeTo) {
    if (endDay > date) throw new ApiError(422, "Przy kilku dniach podaj godzinę zakończenia");
    return { dueAt, endAt: null, hasTime: true };
  }
  const endAt = fromDateTimeInput(`${endDay}T${timeTo}`);
  if (endAt < dueAt) throw new ApiError(422, "„Od” nie może być po „do”");
  return { dueAt, endAt, hasTime: true };
}

/** Reguły terminu i drugiej strony, wspólne dla dodania i edycji. */
function checkRules(
  kind: string,
  timing: Timing,
  ctx: { clientId: string | null; partnerId: string | null; eventId: string | null },
  recurrence: string | null,
) {
  if (isContactKind(kind) && !timing.dueAt) throw new ApiError(422, "Spotkanie i telefon wymagają daty");
  if (kind === "SPOTKANIE" && timing.hasTime && !timing.endAt) {
    throw new ApiError(422, "Spotkanie: podaj godzinę zakończenia (od–do)");
  }
  // Wskaźniki liczone per klient i projekt potrzebują drugiej strony spotkania i telefonu.
  if (isContactKind(kind) && !ctx.clientId && !ctx.partnerId && !ctx.eventId) {
    throw new ApiError(422, "Wskaż firmę (albo partnera lub wydarzenie) — spotkanie i telefon liczą się do wskaźników leada i klienta");
  }
  if (recurrence && !timing.dueAt) throw new ApiError(422, "Zadanie cykliczne wymaga daty pierwszego wystąpienia");
}

/**
 * Kontekst aktywności musi być spójny: szansa wyznacza klienta, osoba kontaktowa
 * należy do klienta. Architekt dopisuje aktywności do szans, które może zmieniać.
 */
async function resolveContext(
  user: CurrentUser,
  input: { clientId?: string | null; contactId?: string | null; opportunityId?: string | null },
) {
  let clientId = input.clientId ?? null;
  if (input.opportunityId) {
    const opp = await prisma.opportunity.findUnique({
      where: { id: input.opportunityId },
      select: { clientId: true, ownerId: true, teamLeadId: true },
    });
    if (!opp) throw new ApiError(422, "Nie znaleziono szansy");
    if (!canEditOpportunity(user, opp)) throw new ApiError(403, "Brak dostępu do tej szansy");
    clientId = opp.clientId;
  }
  if (input.contactId) {
    const contact = await prisma.contact.findUnique({ where: { id: input.contactId }, select: { clientId: true } });
    if (!contact) throw new ApiError(422, "Nie znaleziono osoby kontaktowej");
    if (clientId && contact.clientId !== clientId) throw new ApiError(422, "Osoba kontaktowa nie należy do tej firmy");
    clientId = contact.clientId;
  }
  return clientId;
}

function untilDate(v: string | null | undefined): Date | null | undefined {
  if (v === undefined) return undefined;
  return v ? dateOnlyUtc(v) : null;
}

/**
 * Następne wystąpienie serii po odhaczeniu. Termin liczony od poprzedniego, przesuwany
 * do przodu za dzisiaj — zaległe wystąpienia nie mnożą się. Nie powstaje, gdy seria
 * ma już otwarte wystąpienie albo minął dzień „powtarzaj do”.
 */
async function spawnNext(a: Activity): Promise<Activity | null> {
  if (!a.recurrence || !a.dueAt || a.archivedAt) return null;
  const seriesId = a.seriesId ?? a.id;
  if (!a.seriesId) await prisma.activity.update({ where: { id: a.id }, data: { seriesId } });
  const open = await prisma.activity.findFirst({
    where: { seriesId, completedAt: null, archivedAt: null, id: { not: a.id } },
    select: { id: true },
  });
  if (open) return null;

  const first = seriesId === a.id ? a : await prisma.activity.findUnique({ where: { id: seriesId }, select: { dueAt: true } });
  const anchorDay = Number(dayKey(first?.dueAt ?? a.dueAt).slice(8));
  const today = dayKey(new Date());
  let key = dayKey(a.dueAt);
  do {
    key = nextRecurrenceDay(key, a.recurrence as Recurrence, anchorDay);
  } while (key <= today);
  if (a.recurrenceUntil && key > dayKey(a.recurrenceUntil)) return null;

  const dueAt = a.hasTime ? fromDateTimeInput(`${key}T${toDateTimeInput(a.dueAt).slice(11)}`) : dateOnlyUtc(key);
  const endAt = a.endAt ? new Date(dueAt.getTime() + (a.endAt.getTime() - a.dueAt.getTime())) : null;
  return prisma.activity.create({
    data: {
      kind: a.kind,
      title: a.title,
      description: a.description,
      clientId: a.clientId,
      contactId: a.contactId,
      opportunityId: a.opportunityId,
      partnerId: a.partnerId,
      eventId: a.eventId,
      ownerId: a.ownerId,
      createdById: a.createdById,
      dueAt,
      endAt,
      hasTime: a.hasTime,
      location: a.location,
      recurrence: a.recurrence,
      recurrenceUntil: a.recurrenceUntil,
      seriesId,
    },
  });
}

async function afterCompleted(user: CurrentUser, activity: Activity) {
  if (isContactKind(activity.kind)) {
    await touchLastContact(activity, activity.dueAt ?? new Date());
    if (activity.clientId) await promoteClientStatus(activity.clientId, activity.kind === "SPOTKANIE" ? "ROZMOWY" : "KONTAKT");
  }
  const next = await spawnNext(activity);
  if (next) await audit(user.id, "CREATE", "activity", next.id, { kind: next.kind, series: next.seriesId });
  return next;
}

export async function createActivity(user: CurrentUser, input: CreateInput) {
  const clientId = await resolveContext(user, input);
  const timing = composeTiming(input.date, input.timeFrom, input.dateTo, input.timeTo);
  const recurrence = input.recurrence ?? null;
  checkRules(input.kind, timing, { clientId, partnerId: input.partnerId ?? null, eventId: input.eventId ?? null }, recurrence);

  // Wykonawcę innego niż siebie wskazuje zespół sprzedaży (wzorzec ELEVATE OS).
  const ownerId = input.ownerId && canWriteSales(user.role) ? input.ownerId : user.id;

  let activity = await prisma.activity.create({
    data: {
      kind: input.kind,
      title: input.title,
      description: input.description ?? null,
      clientId,
      contactId: input.contactId ?? null,
      opportunityId: input.opportunityId ?? null,
      partnerId: input.partnerId ?? null,
      eventId: input.eventId ?? null,
      ownerId,
      createdById: user.id,
      ...timing,
      location: input.location ?? null,
      newContact: input.newContact ?? false,
      completedAt: input.completed ? new Date() : null,
      outcome: input.outcome ?? null,
      recurrence,
      recurrenceUntil: recurrence ? (untilDate(input.recurrenceUntil) ?? null) : null,
    },
  });
  if (recurrence) activity = await prisma.activity.update({ where: { id: activity.id }, data: { seriesId: activity.id } });
  await audit(user.id, "CREATE", "activity", activity.id, { kind: activity.kind, recurrence });
  if (activity.completedAt) await afterCompleted(user, activity);
  return activity;
}

export async function updateActivity(user: CurrentUser, id: string, input: PatchInput) {
  const existing = await prisma.activity.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Nie znaleziono aktywności");
  if (!canEditActivity(user, existing)) throw new ApiError(403, "Aktywność zmienia jej wykonawca, autor albo zespół sprzedaży");

  const timingTouched = input.date !== undefined || input.timeFrom !== undefined || input.dateTo !== undefined || input.timeTo !== undefined;
  const timing: Timing = timingTouched
    ? composeTiming(input.date, input.timeFrom, input.dateTo, input.timeTo)
    : { dueAt: existing.dueAt, endAt: existing.endAt, hasTime: existing.hasTime };
  const kind = input.kind ?? existing.kind;

  const contextTouched = input.clientId !== undefined || input.contactId !== undefined || input.opportunityId !== undefined;
  const clientId = contextTouched
    ? await resolveContext(user, {
        clientId: input.clientId === undefined ? existing.clientId : input.clientId,
        contactId: input.contactId === undefined ? existing.contactId : input.contactId,
        opportunityId: input.opportunityId === undefined ? existing.opportunityId : input.opportunityId,
      })
    : existing.clientId;
  const recurrence = input.recurrence === undefined ? existing.recurrence : input.recurrence;

  // Reguły sprawdzamy, gdy zmienia się to, czego dotyczą — samo odhaczenie starej aktywności przechodzi.
  if (timingTouched || contextTouched || input.kind !== undefined || input.recurrence !== undefined) {
    checkRules(
      kind,
      timing,
      {
        clientId,
        partnerId: input.partnerId === undefined ? existing.partnerId : input.partnerId,
        eventId: input.eventId === undefined ? existing.eventId : input.eventId,
      },
      recurrence,
    );
  }

  const wasDone = !!existing.completedAt;
  const updated = await prisma.activity.update({
    where: { id },
    data: {
      kind: input.kind,
      title: input.title,
      description: input.description,
      clientId,
      contactId: input.contactId,
      opportunityId: input.opportunityId,
      partnerId: input.partnerId,
      eventId: input.eventId,
      ownerId: input.ownerId && canWriteSales(user.role) ? input.ownerId : undefined,
      ...(timingTouched ? timing : {}),
      location: input.location,
      newContact: input.newContact,
      outcome: input.outcome,
      recurrence: input.recurrence,
      ...(input.recurrence !== undefined || input.recurrenceUntil !== undefined
        ? { recurrenceUntil: recurrence ? (untilDate(input.recurrenceUntil) ?? existing.recurrenceUntil) : null }
        : {}),
      ...(recurrence && !existing.seriesId ? { seriesId: existing.id } : {}),
      ...(input.archived === undefined ? {} : { archivedAt: input.archived ? (existing.archivedAt ?? new Date()) : null }),
      ...(input.completed === undefined ? {} : { completedAt: input.completed ? (existing.completedAt ?? new Date()) : null }),
    },
  });
  await audit(user.id, input.archived === undefined ? "UPDATE" : input.archived ? "ARCHIVE" : "RESTORE", "activity", id, Object.keys(input));
  const next = !wasDone && updated.completedAt ? await afterCompleted(user, updated) : null;
  return { activity: updated, next };
}

export async function deleteActivity(user: CurrentUser, id: string) {
  const existing = await prisma.activity.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Nie znaleziono aktywności");
  if (!canEditActivity(user, existing)) throw new ApiError(403, "Brak uprawnień");
  await prisma.activity.delete({ where: { id } });
  await audit(user.id, "DELETE", "activity", id, { kind: existing.kind });
}
