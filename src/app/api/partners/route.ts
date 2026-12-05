import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { partnerCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("sources", async (user, req) => {
  requireSalesWrite(user);
  const input = await parseBody(req, partnerCreateSchema);
  const partner = await prisma.referralPartner.create({ data: { ...input, ownerId: input.ownerId ?? user.id } });
  await audit(user.id, "CREATE", "partner", partner.id, { name: partner.fullName });
  return ok({ id: partner.id }, 201);
});
