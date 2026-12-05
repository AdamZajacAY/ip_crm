import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { createOpportunity } from "@/server/services/pipeline";
import { outreachPatchSchema } from "@/server/validators/schemas";

/**
 * Krok sekwencji albo jej zamknięcie. Spotkanie zakłada szansę na ścieżce
 * relacyjnej (źródło: LinkedIn outreach); brak odpowiedzi po dniu 20 przenosi
 * osobę do kandydatów newslettera — subskrybentem zostaje dopiero ze zgodą.
 */
export const PATCH = withAuth("sources", async (user, req, ctx: IdContext) => {
  requireSalesWrite(user);
  const { id } = await ctx.params;
  const input = await parseBody(req, outreachPatchSchema);
  const seq = await prisma.outreachSequence.findUnique({
    where: { id },
    include: {
      contact: {
        select: { id: true, fullName: true, clientId: true, newsletter: true, objectedAt: true, anonymizedAt: true, client: { select: { name: true } } },
      },
    },
  });
  if (!seq) throw new ApiError(404, "Nie znaleziono sekwencji");
  // Po sprzeciwie wolno już tylko zamknąć sekwencję odmową.
  const blocked = seq.contact.objectedAt || seq.contact.anonymizedAt;
  if (blocked && !(input.outcome === "ODMOWA" && Object.keys(input).length === 1)) {
    throw new ApiError(409, "Ta osoba wniosła sprzeciw albo jej dane usunięto — sekwencję można tylko zamknąć");
  }

  for (const key of ["acceptedAt", "valueSentAt", "proposalSentAt", "finalFollowUpAt"] as const) {
    const v = input[key];
    if (v && v < seq.invitedAt) throw new ApiError(422, "Krok sekwencji nie może być przed zaproszeniem");
  }

  const closing = input.outcome && input.outcome !== "W_TOKU" && seq.outcome === "W_TOKU";
  let opportunityId = seq.opportunityId;

  if (closing && input.outcome === "SPOTKANIE" && !opportunityId) {
    const opp = await createOpportunity(user, {
      title: `${seq.contact.client.name} — rozmowa z outreachu`,
      clientId: seq.contact.clientId,
      contactId: seq.contact.id,
      path: "RELACYJNA",
      source: "LINKEDIN_OUTREACH",
      sourceDetail: `Sekwencja LinkedIn: ${seq.contact.fullName}`,
    });
    opportunityId = opp.id;
  }
  if (closing && input.outcome === "NEWSLETTER" && seq.contact.newsletter === "BRAK") {
    await prisma.contact.update({
      where: { id: seq.contact.id },
      data: { newsletter: "KANDYDAT", newsletterConsentSource: "OUTREACH" },
    });
  }

  await prisma.outreachSequence.update({
    where: { id },
    data: {
      ...input,
      ...(closing ? { outcomeAt: new Date() } : {}),
      ...(input.outcome === "W_TOKU" ? { outcomeAt: null } : {}),
      opportunityId,
    },
  });
  await audit(user.id, "UPDATE", "outreach", id, Object.keys(input));
  return ok({ id, opportunityId });
});
