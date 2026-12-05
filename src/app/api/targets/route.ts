import { prisma } from "@/lib/prisma";
import { KPI_BY_KEY } from "@/lib/kpi";
import { canEditTargets } from "@/lib/rbac";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { targetsSchema } from "@/server/validators/schemas";

/** Cele ustawia zarząd. Wartość równa domyślnej z prezentacji usuwa nadpisanie. */
export const PUT = withAuth("kpi", async (user, req) => {
  if (!canEditTargets(user.role)) throw new ApiError(403, "Cele wskaźników ustawia zarząd");
  const { targets } = await parseBody(req, targetsSchema);

  const unknown = Object.keys(targets).filter((k) => !KPI_BY_KEY[k]);
  if (unknown.length) throw new ApiError(422, `Nieznane wskaźniki: ${unknown.join(", ")}`);

  await prisma.$transaction(
    Object.entries(targets).map(([key, value]) =>
      value === KPI_BY_KEY[key].target
        ? prisma.kpiTarget.deleteMany({ where: { key } })
        : prisma.kpiTarget.upsert({
            where: { key },
            create: { key, value, updatedById: user.id },
            update: { value, updatedById: user.id },
          }),
    ),
  );
  await audit(user.id, "UPDATE", "kpi_targets", null, targets);
  return ok({ updated: Object.keys(targets).length });
});
