import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { assertNotSuppressed, emailHash, recordObjection } from "@/server/services/privacy";
import { contactPatchSchema } from "@/server/validators/schemas";

export const PATCH = withAuth("clients", async (user, req, ctx: IdContext) => {
  requireSalesWrite(user);
  const { id } = await ctx.params;
  const { objected, ...input } = await parseBody(req, contactPatchSchema);
  const existing = await prisma.contact.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Nie znaleziono kontaktu");
  if (existing.anonymizedAt) throw new ApiError(409, "Dane tej osoby zostały usunięte (RODO) — rekordu nie edytujemy");

  if (input.email && input.email.toLowerCase() !== existing.email?.toLowerCase()) await assertNotSuppressed(input.email);
  // Przeniesienie do innej firmy (np. osoba zmieniła pracę).
  const clientId = input.clientId ?? existing.clientId;
  const moving = clientId !== existing.clientId;
  if (moving) {
    const target = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true } });
    if (!target) throw new ApiError(422, "Nie znaleziono firmy");
  }
  const willObject = objected ?? !!existing.objectedAt;
  if (willObject && input.newsletter === "ZAPISANY") {
    throw new ApiError(422, "Osoba ze sprzeciwem nie może być zapisana na newsletter");
  }

  const newsletter = input.newsletter;
  const subscribing = newsletter === "ZAPISANY" && existing.newsletter !== "ZAPISANY";
  const unsubscribing = newsletter === "WYPISANY" && existing.newsletter !== "WYPISANY";

  await prisma.$transaction(async (tx) => {
    if (input.isPrimary) {
      await tx.contact.updateMany({ where: { clientId, id: { not: id } }, data: { isPrimary: false } });
    }
    if (moving) {
      // Osobą główną leada jest tylko osoba z jego firmy; powiązanie z leadem zostaje (historia rozmów).
      await tx.opportunity.updateMany({ where: { contactId: id, clientId: { not: clientId } }, data: { contactId: null } });
    }
    await tx.contact.update({
      where: { id },
      data: {
        ...input,
        ...(moving && !input.isPrimary ? { isPrimary: false } : {}),
        // Data zgody to dowód zgody: ustawiana przy każdym (ponownym) zapisie, nie przy edycji innych pól.
        ...(subscribing ? { newsletterConsentAt: new Date(), newsletterWithdrawnAt: null } : {}),
        ...(unsubscribing ? { newsletterWithdrawnAt: new Date() } : {}),
        // Wycofanie sprzeciwu (np. osoba sama wróciła z zapytaniem).
        ...(objected === false && existing.objectedAt ? { objectedAt: null } : {}),
      },
    });
  });

  if (objected && !existing.objectedAt) await recordObjection(id, user.id);
  if (objected === false && existing.objectedAt) {
    const email = input.email ?? existing.email;
    if (email) await prisma.suppression.deleteMany({ where: { emailHash: emailHash(email), reason: "SPRZECIW" } });
    await audit(user.id, "OBJECTION_WITHDRAWN", "contact", id);
  }
  await audit(user.id, "UPDATE", "contact", id, moving ? { fields: Object.keys(input), movedFrom: existing.clientId } : Object.keys(input));
  return ok({ id });
});
