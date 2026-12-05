import { withAuth } from "@/server/api";
import { exportUser } from "@/server/services/privacy";

/** Każdy pobiera własne dane bez pytania administratora (art. 15 i 20 RODO). */
export const GET = withAuth("account", async (user) => {
  const data = await exportUser(user.id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="moje-dane-ip-crm.json"`,
      "Cache-Control": "no-store",
    },
  });
});
