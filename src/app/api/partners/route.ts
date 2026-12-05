import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { assertNotSuppressed } from "@/server/services/privacy";
import { partnerCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("sources", async (user, req) => {
  requireSalesWrite(user);
  const input = await parseBody(req, partnerCreateSchema);
  await assertNotSuppressed(input.email);
  const partner = await prisma.referralPartner.create({ data: { ...input, ownerId: input.ownerId ?? user.id } });
  // Bez imienia i nazwiska w dzienniku — dziennik żyje dłużej niż dane po anonimizacji.
  await audit(user.id, "CREATE", "partner", partner.id, { type: partner.type });
  return ok({ id: partner.id }, 201);
});
