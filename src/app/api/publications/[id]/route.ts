import { prisma } from "@/lib/prisma";
import { dateOnlyUtc, dayKey } from "@/lib/format";
import { ApiError, ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { publicationPatchSchema } from "@/server/validators/schemas";

export const PATCH = withAuth("sources", async (user, req, ctx: IdContext) => {
  requireSalesWrite(user);
  const { id } = await ctx.params;
  const input = await parseBody(req, publicationPatchSchema);
  const existing = await prisma.publication.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Nie znaleziono publikacji");

  const publishing = input.status === "OPUBLIKOWANA" && !existing.publishedAt && !input.publishedAt;
  await prisma.publication.update({
    where: { id },
    data: { ...input, ...(publishing ? { publishedAt: dateOnlyUtc(dayKey(new Date())) } : {}) },
  });
  await audit(user.id, "UPDATE", "publication", id, Object.keys(input));
  return ok({ id });
});

export const DELETE = withAuth("sources", async (user, _req, ctx: IdContext) => {
  requireSalesWrite(user);
  const { id } = await ctx.params;
  await prisma.publication.delete({ where: { id } });
  await audit(user.id, "DELETE", "publication", id);
  return ok({ id });
});
