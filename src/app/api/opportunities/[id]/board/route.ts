import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { decideBoard } from "@/server/services/pipeline";
import { boardDecisionSchema } from "@/server/validators/schemas";

export const POST = withAuth("pipeline", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const input = await parseBody(req, boardDecisionSchema);
  await decideBoard(user, id, input);
  return ok({ id });
});
