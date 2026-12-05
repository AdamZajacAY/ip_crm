import { withAuth, type IdContext } from "@/server/api";
import { exportPartner } from "@/server/services/privacy";

/** Kopia danych osoby (art. 15) w formacie do odczytu maszynowego (art. 20). Każdy eksport w dzienniku. */
export const GET = withAuth("privacy", async (user, _req, ctx: IdContext) => {
  const { id } = await ctx.params;
  const data = await exportPartner(id, user.id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="dane-partnera-${id}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
