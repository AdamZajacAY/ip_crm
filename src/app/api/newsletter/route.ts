import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { newsletterCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("sources", async (user, req) => {
  requireSalesWrite(user);
  const input = await parseBody(req, newsletterCreateSchema);
  // Wysyłka idzie przez osobną akcję, która zamraża liczbę odbiorców.
  const issue = await prisma.newsletterIssue.create({
    data: { ...input, status: input.status === "WYSLANY" ? "W_PRZYGOTOWANIU" : input.status },
  });
  await audit(user.id, "CREATE", "newsletter", issue.id, { quarter: issue.quarter });
  return ok({ id: issue.id }, 201);
});
