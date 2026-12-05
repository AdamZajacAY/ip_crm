import { prisma } from "@/lib/prisma";
import { ApiError, ok, withAuth } from "@/server/api";
import { beginSetup } from "@/server/services/twoFactor";

export const POST = withAuth("account", async (user) => {
  const record = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { totpEnabledAt: true } });
  if (record.totpEnabledAt) throw new ApiError(409, "Weryfikacja dwuetapowa jest już włączona");
  return ok(await beginSetup(user.id, user.email));
});
