import { prisma } from "@/lib/prisma";
import { ApiError, ok, withAuth, type IdContext } from "@/server/api";
import { disableTwoFactor } from "@/server/services/twoFactor";

/** Zgubiony telefon: administrator wyłącza 2FA, osoba loguje się hasłem i włącza ją od nowa. */
export const POST = withAuth("admin", async (user, _req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const target = await prisma.user.findUnique({ where: { id }, select: { totpEnabledAt: true } });
  if (!target) throw new ApiError(404, "Nie znaleziono konta");
  if (!target.totpEnabledAt) throw new ApiError(409, "To konto nie ma włączonej weryfikacji dwuetapowej");
  await disableTwoFactor(id, user.id);
  return ok({ id });
});
