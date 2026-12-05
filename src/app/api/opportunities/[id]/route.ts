import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { updateOpportunity } from "@/server/services/pipeline";
import { opportunityPatchSchema } from "@/server/validators/schemas";

export const PATCH = withAuth("pipeline", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const input = await parseBody(req, opportunityPatchSchema);
  await updateOpportunity(user, id, input);
  return ok({ id });
});
