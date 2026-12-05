import { prisma } from "@/lib/prisma";
import { ApiError, ok, withAuth, type IdContext } from "@/server/api";
import { audit } from "@/server/services/audit";

export const DELETE = withAuth("time", async (user, _req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const entry = await prisma.salesTimeEntry.findUnique({ where: { id } });
  if (!entry) throw new ApiError(404, "Nie znaleziono wpisu");
  if (entry.userId !== user.id && user.role !== "ADMIN") throw new ApiError(403, "Usuwasz tylko swoje wpisy");
  await prisma.salesTimeEntry.delete({ where: { id } });
  await audit(user.id, "DELETE", "time", id, { hours: entry.hours });
  return ok({ id });
});
