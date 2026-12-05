import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { assertNotSuppressed, recordObjection } from "@/server/services/privacy";
import { contactCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("clients", async (user, req) => {
  requireSalesWrite(user);
  const { objected, ...input } = await parseBody(req, contactCreateSchema);
  const client = await prisma.client.findUnique({ where: { id: input.clientId }, select: { id: true } });
  if (!client) throw new ApiError(422, "Nie znaleziono klienta");
  // Osoba, która wniosła sprzeciw albo zażądała usunięcia danych, nie wraca do bazy.
  await assertNotSuppressed(input.email);
  if (objected && input.newsletter === "ZAPISANY") {
    throw new ApiError(422, "Osoba ze sprzeciwem nie może być zapisana na newsletter");
  }

  const contact = await prisma.$transaction(async (tx) => {
    // Jeden kontakt główny na klienta.
    if (input.isPrimary) await tx.contact.updateMany({ where: { clientId: input.clientId }, data: { isPrimary: false } });
    return tx.contact.create({
      data: {
        ...input,
        newsletterConsentAt: input.newsletter === "ZAPISANY" ? new Date() : null,
        newsletterWithdrawnAt: input.newsletter === "WYPISANY" ? new Date() : null,
      },
    });
  });
  if (objected) await recordObjection(contact.id, user.id);
  await audit(user.id, "CREATE", "contact", contact.id, { clientId: contact.clientId });
  return ok({ id: contact.id }, 201);
});
