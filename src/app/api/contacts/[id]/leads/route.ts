import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { linkPerson } from "@/server/services/leadPeople";
import { personLeadSchema } from "@/server/validators/schemas";

/** Powiąż osobę z leadem — z karty osoby. */
export const POST = withAuth("pipeline", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const { opportunityId } = await parseBody(req, personLeadSchema);
  const result = await linkPerson(user, opportunityId, id);
  return ok({ id, ...result });
});
