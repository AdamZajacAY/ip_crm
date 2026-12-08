import type { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canWriteSales } from "@/lib/rbac";
import { ApiError } from "@/server/api";
import { canEditActivity, canEditOpportunity } from "@/server/access";
import { audit } from "@/server/services/audit";
import type { CurrentUser } from "@/server/session";
import type { noteCreateSchema } from "@/server/validators/schemas";

/**
 * Notatki z datą i autorem. Dopisuje ten, kto może zmieniać rzecz, której notatka dotyczy;
 * poprawia i usuwa autor albo zespół sprzedaży. W dzienniku zdarzeń bez treści — notatka
 * może zawierać dane osobowe.
 */

async function assertTarget(user: CurrentUser, t: { activityId?: string | null; opportunityId?: string | null; clientId?: string | null }) {
  if (t.activityId) {
    const a = await prisma.activity.findUnique({ where: { id: t.activityId }, select: { ownerId: true, createdById: true } });
    if (!a) throw new ApiError(404, "Nie znaleziono aktywności");
    if (!canEditActivity(user, a)) throw new ApiError(403, "Notatkę do aktywności dodaje jej wykonawca, autor albo zespół sprzedaży");
    return "activity";
  }
  if (t.opportunityId) {
    const o = await prisma.opportunity.findUnique({ where: { id: t.opportunityId }, select: { ownerId: true, teamLeadId: true } });
    if (!o) throw new ApiError(404, "Nie znaleziono szansy");
    if (!canEditOpportunity(user, o)) throw new ApiError(403, "Notatkę do szansy dodaje prowadzący, szef zespołu albo zespół sprzedaży");
    return "opportunity";
  }
  if (t.clientId) {
    const c = await prisma.client.findUnique({ where: { id: t.clientId }, select: { ownerId: true } });
    if (!c) throw new ApiError(404, "Nie znaleziono klienta");
    if (!canWriteSales(user.role) && c.ownerId !== user.id) throw new ApiError(403, "Notatkę do klienta dodaje opiekun albo zespół sprzedaży");
    return "client";
  }
  throw new ApiError(422, "Notatka musi czegoś dotyczyć");
}

export async function createNote(user: CurrentUser, input: z.output<typeof noteCreateSchema>) {
  const target = await assertTarget(user, input);
  const note = await prisma.note.create({
    data: {
      body: input.body,
      authorId: user.id,
      activityId: input.activityId ?? null,
      opportunityId: input.opportunityId ?? null,
      clientId: input.clientId ?? null,
    },
  });
  await audit(user.id, "CREATE", "note", note.id, { target });
  return note;
}

async function loadOwn(user: CurrentUser, id: string) {
  const note = await prisma.note.findUnique({ where: { id } });
  if (!note) throw new ApiError(404, "Nie znaleziono notatki");
  if (note.authorId !== user.id && !canWriteSales(user.role)) throw new ApiError(403, "Notatkę zmienia jej autor albo zespół sprzedaży");
  return note;
}

export async function updateNote(user: CurrentUser, id: string, body: string) {
  await loadOwn(user, id);
  await prisma.note.update({ where: { id }, data: { body } });
  await audit(user.id, "UPDATE", "note", id, {});
}

export async function deleteNote(user: CurrentUser, id: string) {
  await loadOwn(user, id);
  await prisma.note.delete({ where: { id } });
  await audit(user.id, "DELETE", "note", id, {});
}
