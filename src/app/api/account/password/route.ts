import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { hashPassword, passwordProblem, verifyPassword } from "@/server/services/password";
import { passwordChangeSchema } from "@/server/validators/schemas";

/** Zmiana własnego hasła. Wylogowuje ze wszystkich urządzeń — także z bieżącego. */
export const POST = withAuth("account", async (user, req) => {
  const { currentPassword, newPassword } = await parseBody(req, passwordChangeSchema);
  const record = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (!(await verifyPassword(currentPassword, record.passwordHash))) throw new ApiError(422, "Obecne hasło jest nieprawidłowe");
  if (currentPassword === newPassword) throw new ApiError(422, "Nowe hasło musi być inne niż obecne");
  const problem = passwordProblem(newPassword, user);
  if (problem) throw new ApiError(422, problem);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword), passwordChangedAt: new Date(), sessionVersion: { increment: 1 } },
  });
  await audit(user.id, "PASSWORD_CHANGED", "user", user.id);
  return ok({ relogin: true });
});
