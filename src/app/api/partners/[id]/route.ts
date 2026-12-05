import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { partnerPatchSchema } from "@/server/validators/schemas";

/** Partnera z historią poleceń dezaktywujemy, nie usuwamy. */
export const PATCH = withAuth("sources", async (user, req, ctx: IdContext) => {
  requireSalesWrite(user);
  const { id } = await ctx.params;
  const input = await parseBody(req, partnerPatchSchema);
  await prisma.referralPartner.update({ where: { id }, data: input });
  await audit(user.id, "UPDATE", "partner", id, Object.keys(input));
  return ok({ id });
});
