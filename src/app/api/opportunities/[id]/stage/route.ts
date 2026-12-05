import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { moveStage } from "@/server/services/pipeline";
import { stageMoveSchema } from "@/server/validators/schemas";

export const POST = withAuth("pipeline", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const { stage } = await parseBody(req, stageMoveSchema);
  const opp = await moveStage(user, id, stage);
  return ok({ id, stage: opp.stage });
});
