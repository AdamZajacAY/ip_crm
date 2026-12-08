import { ORG_TYPE_SEGMENT } from "@/lib/domain";
import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { clientCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("clients", async (user, req) => {
  requireSalesWrite(user);
  const input = await parseBody(req, clientCreateSchema);
  const orgType = input.orgType ?? "INNY";
  const client = await prisma.client.create({
    data: { ...input, orgType, segment: input.segment ?? ORG_TYPE_SEGMENT[orgType], ownerId: input.ownerId ?? user.id },
  });
  await audit(user.id, "CREATE", "client", client.id, { name: client.name, segment: client.segment });
  return ok({ id: client.id }, 201);
});
