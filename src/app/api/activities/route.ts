import { ok, parseBody, withAuth } from "@/server/api";
import { createActivity } from "@/server/services/activities";
import { activityCreateSchema } from "@/server/validators/schemas";

export const POST = withAuth("activities", async (user, req) => {
  const input = await parseBody(req, activityCreateSchema);
  const activity = await createActivity(user, input);
  return ok({ id: activity.id }, 201);
});
