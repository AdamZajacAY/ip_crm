import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { linkPerson } from "@/server/services/leadPeople";
import { leadPersonSchema } from "@/server/validators/schemas";

/** Powiąż osobę z leadem; `primary: true` ustawia ją jako osobę główną. */
export const POST = withAuth("pipeline", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const { contactId, primary } = await parseBody(req, leadPersonSchema);
  const result = await linkPerson(user, id, contactId, { primary });
  return ok({ id, ...result });
});
