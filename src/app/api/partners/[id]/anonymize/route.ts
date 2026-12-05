import { canErasePersonalData } from "@/lib/rbac";
import { ApiError, ok, withAuth, type IdContext } from "@/server/api";
import { anonymizePartner } from "@/server/services/privacy";

/** Usunięcie danych partnera polecającego (art. 17) — anonimizacja, nieodwracalna. Tylko zarząd. */
export const POST = withAuth("privacy", async (user, _req, ctx: IdContext) => {
  if (!canErasePersonalData(user.role)) throw new ApiError(403, "Usunięcie danych osoby wykonuje wspólnik albo administrator");
  const { id } = await ctx.params;
  await anonymizePartner(id, user.id);
  return ok({ id });
});
