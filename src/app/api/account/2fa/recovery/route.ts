import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { consumeSecondFactor, regenerateRecoveryCodes } from "@/server/services/twoFactor";
import { totpCodeSchema } from "@/server/validators/schemas";

/** Nowe kody awaryjne (stare przestają działać) — po potwierdzeniu kodem z aplikacji. */
export const POST = withAuth("account", async (user, req) => {
  const { code } = await parseBody(req, totpCodeSchema);
  const record = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { id: true, totpSecret: true, totpLastStep: true, recoveryCodes: true },
  });
  if (!record.totpSecret) throw new ApiError(409, "Weryfikacja dwuetapowa nie jest włączona");
  if ((await consumeSecondFactor(record, code)) !== "totp") throw new ApiError(422, "Podaj aktualny kod z aplikacji");
  return ok({ recoveryCodes: await regenerateRecoveryCodes(user.id) });
});
