import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { eventCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("sources", async (user, req) => {
  requireSalesWrite(user);
  const input = await parseBody(req, eventCreateSchema);
  const event = await prisma.event.create({ data: input });
  await audit(user.id, "CREATE", "event", event.id, { name: event.name });
  return ok({ id: event.id }, 201);
});
