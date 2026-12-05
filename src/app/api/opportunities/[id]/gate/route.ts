import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { saveGate } from "@/server/services/pipeline";
import { gateSchema } from "@/server/validators/schemas";

export const PUT = withAuth("pipeline", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const input = await parseBody(req, gateSchema);
  return ok(await saveGate(user, id, input));
});
