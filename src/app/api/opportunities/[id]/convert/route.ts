import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { convertOpportunity } from "@/server/services/pipeline";
import { convertSchema } from "@/server/validators/schemas";

export const POST = withAuth("pipeline", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const input = await parseBody(req, convertSchema);
  const result = await convertOpportunity(user, id, input);
  return ok({ id: result.clientId, tasks: result.tasks });
});
