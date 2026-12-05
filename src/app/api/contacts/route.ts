import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { contactCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("clients", async (user, req) => {
  requireSalesWrite(user);
  const input = await parseBody(req, contactCreateSchema);
  const client = await prisma.client.findUnique({ where: { id: input.clientId }, select: { id: true } });
  if (!client) throw new ApiError(422, "Nie znaleziono klienta");

  const contact = await prisma.$transaction(async (tx) => {
    // Jeden kontakt główny na klienta.
    if (input.isPrimary) await tx.contact.updateMany({ where: { clientId: input.clientId }, data: { isPrimary: false } });
    return tx.contact.create({
      data: {
        ...input,
        newsletterConsentAt: input.newsletter === "ZAPISANY" ? new Date() : null,
      },
    });
  });
  await audit(user.id, "CREATE", "contact", contact.id, { clientId: contact.clientId });
  return ok({ id: contact.id }, 201);
});
