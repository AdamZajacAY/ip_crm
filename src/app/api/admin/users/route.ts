import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { userCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("admin", async (user, req) => {
  const input = await parseBody(req, userCreateSchema);
  const exists = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (exists) throw new ApiError(409, "Konto z tym adresem już istnieje");

  const created = await prisma.user.create({
    data: {
      email: input.email,
      fullName: input.fullName,
      role: input.role,
      position: input.position ?? null,
      passwordHash: await bcrypt.hash(input.password, 12),
    },
  });
  // Hasło nigdy nie trafia do dziennika audytu.
  await audit(user.id, "CREATE", "user", created.id, { email: created.email, role: created.role });
  return ok({ id: created.id }, 201);
});
