import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { closeOpportunity } from "@/server/services/pipeline";
import { closeSchema } from "@/server/validators/schemas";

export const POST = withAuth("pipeline", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const input = await parseBody(req, closeSchema);
  const opp = await closeOpportunity(user, id, input);
  return ok({ id, stage: opp.stage });
});
