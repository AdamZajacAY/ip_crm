import { ok, withAuth } from "@/server/api";
import { unlinkPerson } from "@/server/services/leadPeople";

/** Odłącz osobę od leada (osoba zostaje w bazie). */
export const DELETE = withAuth("pipeline", async (user, _req, ctx: { params: Promise<{ id: string; contactId: string }> }) => {
  const { id, contactId } = await ctx.params;
  await unlinkPerson(user, id, contactId);
  return ok({ id });
});
