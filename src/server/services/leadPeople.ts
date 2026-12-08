import type { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/server/api";
import { canEditOpportunity } from "@/server/access";
import { audit } from "@/server/services/audit";
import type { CurrentUser } from "@/server/session";

/**
 * Osoby leada. Lead może mieć wiele osób — także spoza swojej firmy (np. doradca inwestora).
 * Osoba główna (`Opportunity.contactId`) jest jedna i zawsze z firmy leada; jest też na liście osób.
 */

type Db = Prisma.TransactionClient | typeof prisma;

/** Lead, którego osoby zmienia użytkownik — z kontrolą uprawnień. */
export async function loadLeadForPeople(user: CurrentUser, opportunityId: string) {
  const opp = await prisma.opportunity.findUnique({
    where: { id: opportunityId },
    select: { id: true, clientId: true, ownerId: true, teamLeadId: true, contactId: true },
  });
  if (!opp) throw new ApiError(404, "Nie znaleziono leada");
  if (!canEditOpportunity(user, opp)) {
    throw new ApiError(403, "Osoby leada zmienia jego prowadzący, szef zespołu albo zespół sprzedaży");
  }
  return opp;
}

/** Osoba główna jest zawsze także na liście osób leada. */
export async function ensureLeadLink(db: Db, opportunityId: string, contactId: string) {
  await db.opportunityContact.upsert({
    where: { opportunityId_contactId: { opportunityId, contactId } },
    create: { opportunityId, contactId },
    update: {},
  });
}

/**
 * Powiąż osobę z leadem. `primary` ustawia ją jako osobę główną; pierwsza osoba z firmy leada
 * zostaje główną sama — żeby lead nie wisiał bez osoby do kontaktu.
 */
export async function linkPerson(user: CurrentUser, opportunityId: string, contactId: string, { primary = false } = {}) {
  const opp = await loadLeadForPeople(user, opportunityId);
  const contact = await prisma.contact.findUnique({
    where: { id: contactId },
    select: { clientId: true, anonymizedAt: true },
  });
  if (!contact) throw new ApiError(422, "Nie znaleziono osoby");
  if (contact.anonymizedAt) throw new ApiError(409, "Dane tej osoby zostały usunięte (RODO)");
  const sameCompany = contact.clientId === opp.clientId;
  if (primary && !sameCompany) throw new ApiError(422, "Osobą główną leada może być tylko osoba z jego firmy");
  const makePrimary = primary || (!opp.contactId && sameCompany);

  await prisma.$transaction(async (tx) => {
    await ensureLeadLink(tx, opportunityId, contactId);
    if (makePrimary) await tx.opportunity.update({ where: { id: opportunityId }, data: { contactId } });
  });
  await audit(user.id, "LINK_PERSON", "opportunity", opportunityId, { contactId, primary: makePrimary });
  return { primary: makePrimary };
}

/** Odłącz osobę od leada. Gdy była osobą główną, lead zostaje bez osoby głównej. */
export async function unlinkPerson(user: CurrentUser, opportunityId: string, contactId: string) {
  const opp = await loadLeadForPeople(user, opportunityId);
  await prisma.$transaction(async (tx) => {
    await tx.opportunityContact.deleteMany({ where: { opportunityId, contactId } });
    if (opp.contactId === contactId) await tx.opportunity.update({ where: { id: opportunityId }, data: { contactId: null } });
  });
  await audit(user.id, "UNLINK_PERSON", "opportunity", opportunityId, { contactId });
}
