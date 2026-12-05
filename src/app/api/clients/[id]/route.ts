import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { clientPatchSchema } from "@/server/validators/schemas";

/** Klienta z historią nie usuwamy — status „Nieaktywny" (reguła ELEVATE OS). */
export const PATCH = withAuth("clients", async (user, req, ctx: IdContext) => {
  requireSalesWrite(user);
  const { id } = await ctx.params;
  const input = await parseBody(req, clientPatchSchema);
  await prisma.client.update({ where: { id }, data: input });
  await audit(user.id, "UPDATE", "client", id, Object.keys(input));
  return ok({ id });
});
