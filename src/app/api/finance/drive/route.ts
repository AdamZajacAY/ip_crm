import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { extractFileId } from "@/server/finance/drive";
import { driveSourceSchema } from "@/server/validators/schemas";

/** Wskazanie pliku budżetu na Dysku Google. Zmiana pliku = pełny import przy najbliższej synchronizacji. */
export const PUT = withAuth("finance", async (user, req) => {
  const body = await parseBody(req, driveSourceSchema);
  const fileId = extractFileId(body.link);
  if (!fileId) throw new ApiError(422, "To nie wygląda na link do pliku z Dysku Google.");
  const data = { fileId, keepNames: body.keepNames, updatedById: user.id };
  const existing = await prisma.financeDriveSource.findUnique({ where: { year: body.year } });
  const changedFile = existing?.fileId !== fileId;
  await prisma.financeDriveSource.upsert({
    where: { year: body.year },
    create: { year: body.year, ...data },
    update: {
      ...data,
      ...(changedFile ? { driveModifiedAt: null, fileName: null, mimeType: null, lastSyncAt: null, lastStatus: null, lastError: null } : {}),
    },
  });
  await audit(user.id, existing ? "UPDATE" : "CREATE", "finance_drive_source", String(body.year), { fileId, keepNames: body.keepNames });
  return ok({ year: body.year, fileId });
});

export const DELETE = withAuth("finance", async (user, req) => {
  const year = Number(new URL(req.url).searchParams.get("rok"));
  if (!Number.isInteger(year)) throw new ApiError(422, "Brak roku budżetu.");
  await prisma.financeDriveSource.deleteMany({ where: { year } });
  await audit(user.id, "DELETE", "finance_drive_source", String(year));
  return ok({ year });
});
