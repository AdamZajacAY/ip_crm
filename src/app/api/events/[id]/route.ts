import { prisma } from "@/lib/prisma";
import { ok, parseBody, withAuth, type IdContext } from "@/server/api";
import { requireSalesWrite } from "@/server/access";
import { audit } from "@/server/services/audit";
import { eventPatchSchema } from "@/server/validators/schemas";

export const PATCH = withAuth("sources", async (user, req, ctx: IdContext) => {
  requireSalesWrite(user);
  const { id } = await ctx.params;
  const { followUpDone, ...input } = await parseBody(req, eventPatchSchema);
  await prisma.event.update({
    where: { id },
    data: { ...input, ...(followUpDone === undefined ? {} : { followUpDoneAt: followUpDone ? new Date() : null }) },
  });
  await audit(user.id, "UPDATE", "event", id, Object.keys(input));
  return ok({ id });
});
