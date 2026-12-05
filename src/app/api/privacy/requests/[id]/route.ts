import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { audit } from "@/server/services/audit";
import { privacyRequestPatchSchema } from "@/server/validators/schemas";

const CLOSED = ["ZREALIZOWANE", "ODRZUCONE"];

/**
 * Zmiana statusu albo przedłużenie terminu. Zamknięcie wymaga opisu odpowiedzi — to dowód
 * rozliczalności (art. 5 ust. 2). Odmowę trzeba uzasadnić i pouczyć o skardze do UODO (art. 12 ust. 4).
 */
export const PATCH = withAuth("privacy", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const input = await parseBody(req, privacyRequestPatchSchema);
  const existing = await prisma.privacyRequest.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Nie znaleziono żądania");

  const status = input.status ?? existing.status;
  const resolution = input.resolution !== undefined ? input.resolution : existing.resolution;
  const closing = CLOSED.includes(status);
  if (closing && !resolution) throw new ApiError(422, "Opisz, jak odpowiedziano na żądanie — to dowód realizacji");

  const receivedAt = input.receivedAt ?? existing.receivedAt;
  if (input.extendedUntil) {
    const max = new Date(receivedAt);
    max.setMonth(max.getMonth() + 3);
    if (input.extendedUntil <= receivedAt || input.extendedUntil > max) {
      throw new ApiError(422, "Termin można przedłużyć najwyżej o dwa miesiące (łącznie trzy od wpływu)");
    }
  }

  await prisma.privacyRequest.update({
    where: { id },
    data: {
      ...input,
      resolvedAt: closing ? (existing.resolvedAt ?? new Date()) : null,
      handledById: user.id,
    },
  });
  await audit(user.id, "UPDATE", "privacy_request", id, { fields: Object.keys(input), status });
  return ok({ id });
});
