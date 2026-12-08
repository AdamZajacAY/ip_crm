import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { canWriteSales } from "@/lib/rbac";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { resolveCompany } from "@/server/services/company";
import { linkPerson, loadLeadForPeople } from "@/server/services/leadPeople";
import { assertNotSuppressed, recordObjection } from "@/server/services/privacy";
import { contactCreateSchema } from "@/server/validators/schemas";

/**
 * Nowa osoba. Firma: z karty firmy (clientId), wpisana nazwa (baza osób — istniejąca firma albo nowa
 * jako lead „Cel”) albo firma leada, z którym osobę od razu wiążemy (opportunityId).
 * Poza zespołem sprzedaży osobę dodaje też ten, kto prowadzi lead (do jego firmy) albo opiekuje się firmą.
 */
export const POST = withAuth("clients", async (user, req) => {
  const { objected, company, opportunityId, clientId: pickedId, ...input } = await parseBody(req, contactCreateSchema);
  const lead = opportunityId ? await loadLeadForPeople(user, opportunityId) : null;
  const picked = pickedId ? await prisma.client.findUnique({ where: { id: pickedId }, select: { id: true, ownerId: true } }) : null;
  if (pickedId && !picked) throw new ApiError(422, "Nie znaleziono firmy");
  if (!canWriteSales(user.role)) {
    const ownCompany = !!picked && picked.ownerId === user.id;
    const leadCompany = !!lead && (!picked || picked.id === lead.clientId);
    if (company?.trim() || !(ownCompany || leadCompany)) requireSalesWrite(user);
  }
  // Osoba, która wniosła sprzeciw albo zażądała usunięcia danych, nie wraca do bazy.
  await assertNotSuppressed(input.email);
  if (objected && input.newsletter === "ZAPISANY") {
    throw new ApiError(422, "Osoba ze sprzeciwem nie może być zapisana na newsletter");
  }

  const { contact, createdCompany } = await prisma.$transaction(async (tx) => {
    let clientId = pickedId ?? null;
    let createdCompany: string | null = null;
    if (!clientId && company?.trim()) {
      const firm = await resolveCompany(tx, { name: company }, { status: "CEL", ownerId: user.id });
      clientId = firm.id;
      if (firm.created) createdCompany = firm.id;
    }
    clientId ??= lead?.clientId ?? null;
    if (!clientId) throw new ApiError(422, "Wpisz firmę");
    // Jeden kontakt główny na firmę.
    if (input.isPrimary) await tx.contact.updateMany({ where: { clientId }, data: { isPrimary: false } });
    const contact = await tx.contact.create({
      data: {
        ...input,
        clientId,
        newsletterConsentAt: input.newsletter === "ZAPISANY" ? new Date() : null,
        newsletterWithdrawnAt: input.newsletter === "WYPISANY" ? new Date() : null,
      },
    });
    return { contact, createdCompany };
  });
  if (createdCompany) await audit(user.id, "CREATE", "client", createdCompany, { via: "contact" });
  if (objected) await recordObjection(contact.id, user.id);
  await audit(user.id, "CREATE", "contact", contact.id, { clientId: contact.clientId });
  if (opportunityId) await linkPerson(user, opportunityId, contact.id);
  return ok({ id: contact.id, clientId: contact.clientId }, 201);
});
