import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { verifyPassword } from "@/server/services/password";
import { consumeSecondFactor, disableTwoFactor } from "@/server/services/twoFactor";
import { twoFactorDisableSchema } from "@/server/validators/schemas";

/** Wyłączenie wymaga hasła i kodu — przejęta sesja sama nie zdejmie zabezpieczenia. */
export const POST = withAuth("account", async (user, req) => {
  const { password, code } = await parseBody(req, twoFactorDisableSchema);
  const record = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { id: true, passwordHash: true, totpSecret: true, totpLastStep: true, recoveryCodes: true },
  });
  if (!record.totpSecret) throw new ApiError(409, "Weryfikacja dwuetapowa nie jest włączona");
  if (!(await verifyPassword(password, record.passwordHash))) throw new ApiError(422, "Nieprawidłowe hasło");
  if (!(await consumeSecondFactor(record, code))) throw new ApiError(422, "Nieprawidłowy albo już użyty kod");
  await disableTwoFactor(user.id, user.id);
  return ok({ disabled: true });
});
