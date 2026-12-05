import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { audit } from "@/server/services/audit";
import { userPatchSchema } from "@/server/validators/schemas";

/**
 * Ostatnie aktywne konto administratora jest chronione przed degradacją
 * i dezaktywacją — inaczej nikt nie wszedłby do panelu (reguła ELEVATE OS).
 */
export const PATCH = withAuth("admin", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const { password, ...input } = await parseBody(req, userPatchSchema);
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new ApiError(404, "Nie znaleziono konta");

  const losesAdmin = target.role === "ADMIN" && ((input.role && input.role !== "ADMIN") || input.isActive === false);
  if (losesAdmin) {
    const admins = await prisma.user.count({ where: { role: "ADMIN", isActive: true } });
    if (admins <= 1) throw new ApiError(409, "To ostatnie aktywne konto administratora");
  }

  await prisma.user.update({
    where: { id },
    data: { ...input, ...(password ? { passwordHash: await bcrypt.hash(password, 12) } : {}) },
  });
  await audit(user.id, "UPDATE", "user", id, { fields: Object.keys(input), passwordChanged: !!password });
  return ok({ id });
});
