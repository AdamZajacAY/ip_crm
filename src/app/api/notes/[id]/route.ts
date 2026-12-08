import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { deleteNote, updateNote } from "@/server/services/notes";
import { notePatchSchema } from "@/server/validators/schemas";

export const PATCH = withAuth("activities", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const input = await parseBody(req, notePatchSchema);
  await updateNote(user, id, input.body);
  return ok({ id });
});

export const DELETE = withAuth("activities", async (user, _req, ctx: IdContext) => {
  const { id } = await ctx.params;
  await deleteNote(user, id);
  return ok({ id });
});
