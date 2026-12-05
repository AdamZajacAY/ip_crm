import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canErasePersonalData } from "@/lib/rbac";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { emailHash } from "@/server/services/privacy";

const schema = z.object({
  email: z.email("Nieprawidłowy e-mail"),
  action: z.enum(["check", "remove"]),
});

/**
 * Lista wykluczeń przechowuje tylko skróty adresów, więc sprawdzić można jedynie
 * konkretny adres. Zdjęcie z listy — np. gdy osoba sama wróciła i wyraziła zgodę — tylko zarząd.
 */
export const POST = withAuth("privacy", async (user, req) => {
  const { email, action } = await parseBody(req, schema);
  const hash = emailHash(email);
  const entry = await prisma.suppression.findUnique({ where: { emailHash: hash } });
  if (action === "check") return ok({ listed: !!entry, reason: entry?.reason ?? null, since: entry?.createdAt ?? null });

  if (!canErasePersonalData(user.role)) throw new ApiError(403, "Zdjęcie z listy wykluczeń wykonuje wspólnik albo administrator");
  if (!entry) throw new ApiError(404, "Tego adresu nie ma na liście wykluczeń");
  await prisma.suppression.delete({ where: { emailHash: hash } });
  await audit(user.id, "SUPPRESSION_REMOVED", "suppression", entry.id, { reason: entry.reason });
  return ok({ removed: true });
});
