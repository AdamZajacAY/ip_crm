import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { audit } from "@/server/services/audit";
import { hashPassword, passwordProblem } from "@/server/services/password";
import { userPatchSchema } from "@/server/validators/schemas";

/**
 * Ostatnie aktywne konto administratora jest chronione przed degradacją
 * i dezaktywacją — inaczej nikt nie wszedłby do panelu (reguła ELEVATE OS).
 * Nowe hasło albo dezaktywacja wylogowuje osobę ze wszystkich urządzeń od razu.
 */
export const PATCH = withAuth("admin", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const { password, ...input } = await parseBody(req, userPatchSchema);
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new ApiError(404, "Nie znaleziono konta");
  if (target.anonymizedAt) throw new ApiError(409, "Konto zostało zanonimizowane");

  const losesAdmin = target.role === "ADMIN" && ((input.role && input.role !== "ADMIN") || input.isActive === false);
  if (losesAdmin) {
    const admins = await prisma.user.count({ where: { role: "ADMIN", isActive: true } });
    if (admins <= 1) throw new ApiError(409, "To ostatnie aktywne konto administratora");
  }
  if (password) {
    const problem = passwordProblem(password, { email: target.email, fullName: input.fullName ?? target.fullName });
    if (problem) throw new ApiError(422, problem);
  }

  const revokeSessions = !!password || (input.isActive === false && target.isActive);
  await prisma.user.update({
    where: { id },
    data: {
      ...input,
      ...(password ? { passwordHash: await hashPassword(password), passwordChangedAt: new Date() } : {}),
      ...(revokeSessions ? { sessionVersion: { increment: 1 } } : {}),
    },
  });
  await audit(user.id, "UPDATE", "user", id, { fields: Object.keys(input), passwordChanged: !!password });
  return ok({ id });
});
