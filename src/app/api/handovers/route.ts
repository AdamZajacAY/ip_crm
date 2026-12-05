import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { referenceDates } from "@/server/services/references";
import { handoverCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("sources", async (user, req) => {
  requireSalesWrite(user);
  const input = await parseBody(req, handoverCreateSchema);
  const handover = await prisma.handover.create({
    data: { ...input, ...referenceDates(input.referenceStatus, null) },
  });
  await audit(user.id, "CREATE", "handover", handover.id, { project: handover.projectName });
  return ok({ id: handover.id }, 201);
});
