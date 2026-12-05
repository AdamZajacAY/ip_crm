import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { canEditHandover } from "@/server/access";
import { audit } from "@/server/services/audit";
import { referenceDates } from "@/server/services/references";
import { handoverPatchSchema } from "@/server/validators/schemas";

/** Kierownik projektu aktualizuje prośbę o referencję przy swoim odbiorze. */
export const PATCH = withAuth("sources", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const input = await parseBody(req, handoverPatchSchema);
  const existing = await prisma.handover.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Nie znaleziono odbioru");
  if (!canEditHandover(user, existing)) throw new ApiError(403, "Odbiór zmienia kierownik projektu albo zespół sprzedaży");

  await prisma.handover.update({
    where: { id },
    data: { ...input, ...referenceDates(input.referenceStatus, existing) },
  });
  await audit(user.id, "UPDATE", "handover", id, Object.keys(input));
  return ok({ id });
});
