import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { deleteActivity, updateActivity } from "@/server/services/activities";
import { activityPatchSchema } from "@/server/validators/schemas";

export const PATCH = withAuth("activities", async (user, req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const input = await parseBody(req, activityPatchSchema);
  const { next } = await updateActivity(user, id, input);
  return ok({ id, next: next ? { id: next.id, dueAt: next.dueAt } : null });
});

export const DELETE = withAuth("activities", async (user, _req, ctx: IdContext) => {
  const { id } = await ctx.params;
  await deleteActivity(user, id);
  return ok({ id });
});
