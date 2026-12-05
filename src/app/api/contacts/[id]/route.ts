import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { contactPatchSchema } from "@/server/validators/schemas";

export const PATCH = withAuth("clients", async (user, req, ctx: IdContext) => {
  requireSalesWrite(user);
  const { id } = await ctx.params;
  const input = await parseBody(req, contactPatchSchema);
  const existing = await prisma.contact.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Nie znaleziono kontaktu");

  await prisma.$transaction(async (tx) => {
    if (input.isPrimary) {
      await tx.contact.updateMany({ where: { clientId: existing.clientId, id: { not: id } }, data: { isPrimary: false } });
    }
    await tx.contact.update({
      where: { id },
      data: {
        ...input,
        // Data zgody to dowód zgody — ustawiamy ją przy zapisie, nie nadpisujemy później.
        ...(input.newsletter === "ZAPISANY" && !existing.newsletterConsentAt ? { newsletterConsentAt: new Date() } : {}),
      },
    });
  });
  await audit(user.id, "UPDATE", "contact", id, Object.keys(input));
  return ok({ id });
});
