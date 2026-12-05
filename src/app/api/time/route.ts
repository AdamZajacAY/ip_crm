import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { timeEntrySchema } from "@/server/validators/schemas";

/** Każdy zapisuje wyłącznie swój czas. */
export const POST = withAuth("time", async (user, req) => {
  const input = await parseBody(req, timeEntrySchema);
  const entry = await prisma.salesTimeEntry.create({ data: { ...input, userId: user.id } });
  await audit(user.id, "CREATE", "time", entry.id, { category: entry.category, hours: entry.hours });
  return ok({ id: entry.id }, 201);
});
