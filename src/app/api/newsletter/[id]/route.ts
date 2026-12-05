import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { newsletterPatchSchema } from "@/server/validators/schemas";

/**
 * `send: true` oznacza wydanie jako wysłane i zamraża liczbę odbiorców
 * (subskrybenci ze zgodą w tej chwili) — późniejsze zapisy nie zmieniają historii.
 */
export const PATCH = withAuth("sources", async (user, req, ctx: IdContext) => {
  requireSalesWrite(user);
  const { id } = await ctx.params;
  const { send, ...input } = await parseBody(req, newsletterPatchSchema);
  const existing = await prisma.newsletterIssue.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Nie znaleziono wydania");
  if (input.status === "WYSLANY" && !send && existing.status !== "WYSLANY") {
    throw new ApiError(422, "Wysyłkę zapisz przyciskiem „Oznacz jako wysłany”");
  }

  let sendData = {};
  if (send) {
    if (existing.status === "WYSLANY") throw new ApiError(409, "Wydanie jest już wysłane");
    const recipients = await prisma.contact.count({ where: { newsletter: "ZAPISANY", isActive: true } });
    sendData = { status: "WYSLANY", sentAt: new Date(), recipients };
  }

  await prisma.newsletterIssue.update({ where: { id }, data: { ...input, ...sendData } });
  await audit(user.id, send ? "SEND" : "UPDATE", "newsletter", id, Object.keys(input));
  return ok({ id });
});
