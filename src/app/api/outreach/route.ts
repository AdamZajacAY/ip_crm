import { prisma } from "@/lib/prisma";
import { dateOnlyUtc, dayKey } from "@/lib/format";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { promoteClientStatus } from "@/server/services/contact";
import { outreachCreateSchema } from "@/server/validators/schemas";

/** Start sekwencji: Dzień 0 — zaproszenie bez sprzedaży. */
export const POST = withAuth("sources", async (user, req) => {
  requireSalesWrite(user);
  const input = await parseBody(req, outreachCreateSchema);
  const contact = await prisma.contact.findUnique({
    where: { id: input.contactId },
    select: {
      clientId: true,
      objectedAt: true,
      anonymizedAt: true,
      outreach: { where: { outcome: "W_TOKU" }, select: { id: true } },
    },
  });
  if (!contact) throw new ApiError(422, "Nie znaleziono osoby");
  // Sprzeciw wobec marketingu bezpośredniego jest bezwzględny (art. 21 ust. 3 RODO).
  if (contact.objectedAt || contact.anonymizedAt) {
    throw new ApiError(409, "Ta osoba wniosła sprzeciw albo jej dane usunięto — nie kontaktujemy się z nią");
  }
  if (contact.outreach.length) throw new ApiError(409, "Ta osoba ma już sekwencję w toku");

  const seq = await prisma.outreachSequence.create({
    data: {
      contactId: input.contactId,
      ownerId: user.id,
      invitedAt: input.invitedAt ?? dateOnlyUtc(dayKey(new Date())),
      notes: input.notes ?? null,
    },
  });
  await promoteClientStatus(contact.clientId, "KONTAKT");
  await audit(user.id, "CREATE", "outreach", seq.id, { contactId: input.contactId });
  return ok({ id: seq.id }, 201);
});
