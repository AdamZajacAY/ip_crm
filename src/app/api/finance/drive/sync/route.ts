import { ok, parseBody, withAuth } from "@/server/api";
import { syncDrive } from "@/server/finance/service";
import { driveSyncSchema } from "@/server/validators/schemas";

/** Synchronizacja Dysk → CRM: ręczna („Synchronizuj teraz”) albo automatyczna przy otwarciu modułu. */
export const POST = withAuth("finance", async (user, req) => {
  const body = await parseBody(req, driveSyncSchema);
  return ok(await syncDrive(body.year, { force: body.force, auto: body.auto, userId: user.id }));
});
