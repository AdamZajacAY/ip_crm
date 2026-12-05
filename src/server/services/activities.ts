import type { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isContactKind } from "@/lib/domain";
import { canWriteSales } from "@/lib/rbac";
import { dateOnlyUtc, fromDateTimeInput } from "@/lib/format";
import { ApiError } from "@/server/api";
import { canEditActivity, canEditOpportunity } from "@/server/access";
import { audit } from "@/server/services/audit";
import { promoteClientStatus, touchLastContact } from "@/server/services/contact";
import type { CurrentUser } from "@/server/session";
import type { activityCreateSchema, activityPatchSchema } from "@/server/validators/schemas";

type CreateInput = z.output<typeof activityCreateSchema>;
type PatchInput = z.output<typeof activityPatchSchema>;

/** Dzień + opcjonalne godziny od–do w czasie warszawskim → termin w bazie. */
function composeTiming(date: string | null | undefined, timeFrom: string | null | undefined, timeTo: string | null | undefined) {
  if (!date) return { dueAt: null, endAt: null, hasTime: false };
  if (!timeFrom) {
    if (timeTo) throw new ApiError(422, "Godzina „do” wymaga godziny „od”");
    return { dueAt: dateOnlyUtc(date), endAt: null, hasTime: false };
  }
  const dueAt = fromDateTimeInput(`${date}T${timeFrom}`);
  const endAt = timeTo ? fromDateTimeInput(`${date}T${timeTo}`) : null;
  if (endAt && endAt < dueAt) throw new ApiError(422, "„Od” nie może być po „do”");
  return { dueAt, endAt, hasTime: true };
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
    if (clientId && contact.clientId !== clientId) throw new ApiError(422, "Osoba kontaktowa nie należy do tego klienta");
    clientId = contact.clientId;
  }
  return clientId;
}

async function afterCompleted(activity: {
  kind: string;
  clientId: string | null;
  contactId: string | null;
  partnerId: string | null;
  dueAt: Date | null;
}) {
  if (!isContactKind(activity.kind)) return;
  await touchLastContact(activity, activity.dueAt ?? new Date());
  if (activity.clientId) await promoteClientStatus(activity.clientId, activity.kind === "SPOTKANIE" ? "ROZMOWY" : "KONTAKT");
}

export async function createActivity(user: CurrentUser, input: CreateInput) {
  const clientId = await resolveContext(user, input);
  const timing = composeTiming(input.date, input.timeFrom, input.timeTo);
  if (isContactKind(input.kind) && !timing.dueAt) throw new ApiError(422, "Spotkanie i rozmowa wymagają daty");

  // Wykonawcę innego niż siebie wskazuje zespół sprzedaży (wzorzec ELEVATE OS).
  const ownerId = input.ownerId && canWriteSales(user.role) ? input.ownerId : user.id;

  const activity = await prisma.activity.create({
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
    },
  });
  if (activity.completedAt) await afterCompleted(activity);
  await audit(user.id, "CREATE", "activity", activity.id, { kind: activity.kind });
  return activity;
}

export async function updateActivity(user: CurrentUser, id: string, input: PatchInput) {
  const existing = await prisma.activity.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Nie znaleziono aktywności");
  if (!canEditActivity(user, existing)) throw new ApiError(403, "Aktywność zmienia jej wykonawca, autor albo zespół sprzedaży");

  const timingTouched = input.date !== undefined || input.timeFrom !== undefined || input.timeTo !== undefined;
  const timing = timingTouched ? composeTiming(input.date, input.timeFrom, input.timeTo) : {};
  const kind = input.kind ?? existing.kind;
  const dueAt = "dueAt" in timing ? timing.dueAt : existing.dueAt;
  if (isContactKind(kind) && !dueAt) throw new ApiError(422, "Spotkanie i rozmowa wymagają daty");

  const contextTouched = input.clientId !== undefined || input.contactId !== undefined || input.opportunityId !== undefined;
  const clientId = contextTouched
    ? await resolveContext(user, {
        clientId: input.clientId === undefined ? existing.clientId : input.clientId,
        contactId: input.contactId === undefined ? existing.contactId : input.contactId,
        opportunityId: input.opportunityId === undefined ? existing.opportunityId : input.opportunityId,
      })
    : existing.clientId;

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
      ...timing,
      location: input.location,
      newContact: input.newContact,
      outcome: input.outcome,
      ...(input.completed === undefined ? {} : { completedAt: input.completed ? (existing.completedAt ?? new Date()) : null }),
    },
  });
  if (!wasDone && updated.completedAt) await afterCompleted(updated);
  await audit(user.id, "UPDATE", "activity", id, Object.keys(input));
  return updated;
}

export async function deleteActivity(user: CurrentUser, id: string) {
  const existing = await prisma.activity.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Nie znaleziono aktywności");
  if (!canEditActivity(user, existing)) throw new ApiError(403, "Brak uprawnień");
  await prisma.activity.delete({ where: { id } });
  await audit(user.id, "DELETE", "activity", id, { title: existing.title });
}
