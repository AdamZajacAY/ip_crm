import { ok, withAuth, type IdContext } from "@/server/api";
import { anonymizeUser } from "@/server/services/privacy";

/** Konto byłego pracownika po okresie przechowywania — anonimizacja, nie usunięcie (historia zostaje). */
export const POST = withAuth("admin", async (user, _req, ctx: IdContext) => {
  const { id } = await ctx.params;
  await anonymizeUser(id, user.id);
  return ok({ id });
});
