import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { privacyRequestCreateSchema } from "@/server/validators/schemas";

/** Nowe żądanie osoby, której dane dotyczą — termin odpowiedzi liczy się od dnia wpływu. */
export const POST = withAuth("privacy", async (user, req) => {
  const input = await parseBody(req, privacyRequestCreateSchema);
  const created = await prisma.privacyRequest.create({
    data: { ...input, channel: input.channel ?? "EMAIL", handledById: user.id },
  });
  await audit(user.id, "CREATE", "privacy_request", created.id, { kind: created.kind });
  return ok({ id: created.id }, 201);
});
