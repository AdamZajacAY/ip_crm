import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { assertNotSuppressed } from "@/server/services/privacy";
import { partnerPatchSchema } from "@/server/validators/schemas";

/** Partnera z historią poleceń dezaktywujemy, nie usuwamy. */
export const PATCH = withAuth("sources", async (user, req, ctx: IdContext) => {
  requireSalesWrite(user);
  const { id } = await ctx.params;
  const input = await parseBody(req, partnerPatchSchema);
  const existing = await prisma.referralPartner.findUnique({ where: { id }, select: { email: true, anonymizedAt: true } });
  if (!existing) throw new ApiError(404, "Nie znaleziono partnera");
  if (existing.anonymizedAt) throw new ApiError(409, "Dane tej osoby zostały usunięte (RODO) — rekordu nie edytujemy");
  if (input.email && input.email.toLowerCase() !== existing.email?.toLowerCase()) await assertNotSuppressed(input.email);
  await prisma.referralPartner.update({ where: { id }, data: input });
  await audit(user.id, "UPDATE", "partner", id, Object.keys(input));
  return ok({ id });
});
