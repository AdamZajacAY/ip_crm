import { ok, parseBody, withAuth } from "@/server/api";
import { createOpportunity } from "@/server/services/pipeline";
import { opportunityCreateSchema } from "@/server/validators/schemas";

/** Lead może zapisać każdy — także kierownik projektu, który dostał polecenie przy odbiorze. */
export const POST = withAuth("pipeline", async (user, req) => {
  const input = await parseBody(req, opportunityCreateSchema);
  const opp = await createOpportunity(user, input);
  return ok({ id: opp.id }, 201);
});
