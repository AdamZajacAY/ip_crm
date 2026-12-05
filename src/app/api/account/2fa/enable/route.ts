import { ok, parseBody, withAuth } from "@/server/api";
import { confirmSetup } from "@/server/services/twoFactor";
import { totpCodeSchema } from "@/server/validators/schemas";

export const POST = withAuth("account", async (user, req) => {
  const { code } = await parseBody(req, totpCodeSchema);
  const recoveryCodes = await confirmSetup(user.id, code);
  return ok({ recoveryCodes });
});
