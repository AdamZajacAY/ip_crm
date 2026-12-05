import { ok, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { cleanupTechnicalData } from "@/server/services/privacy";

/** Ręczne uruchomienie sprzątania danych technicznych (to samo robi start aplikacji). */
export const POST = withAuth("privacy", async (user) => {
  const result = await cleanupTechnicalData();
  await audit(user.id, "CLEANUP", "system", null, result);
  return ok(result);
});
