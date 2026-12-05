import { prisma } from "../../lib/prisma";
import { RETENTION } from "../../lib/domain";

/**
 * Sprzątanie danych technicznych po okresie przechowywania (art. 5 ust. 1 lit. e RODO).
 * Moduł bez zależności od Next.js — uruchamia go także skrypt startowy (scripts/maintenance.ts).
 */

function monthsAgo(months: number, now: Date) {
  const d = new Date(now);
  d.setMonth(d.getMonth() - months);
  return d;
}

/** Sprzątanie danych technicznych — przy starcie aplikacji i z panelu RODO. */
export async function cleanupTechnicalData(now = new Date()) {
  const loginCutoff = new Date(now.getTime() - RETENTION.loginAttemptDays * 86_400_000);
  const auditCutoff = monthsAgo(RETENTION.auditLogMonths, now);
  const [logins, auditLogs, pending2fa] = await prisma.$transaction([
    prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: loginCutoff } } }),
    prisma.auditLog.deleteMany({ where: { createdAt: { lt: auditCutoff } } }),
    // Rozpoczęte, a niedokończone włączanie 2FA nie powinno trzymać sekretu w nieskończoność.
    prisma.user.updateMany({
      where: { totpPendingSecret: { not: null }, updatedAt: { lt: new Date(now.getTime() - 86_400_000) } },
      data: { totpPendingSecret: null },
    }),
  ]);
  return { loginAttempts: logins.count, auditLogs: auditLogs.count, pending2fa: pending2fa.count };
}
