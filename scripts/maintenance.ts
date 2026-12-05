import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { cleanupTechnicalData } from "../src/server/services/retention";

/**
 * Sprzątanie przy starcie aplikacji: stare próby logowania (30 dni), dziennik audytu
 * (24 miesiące), porzucone włączanie 2FA. Na Renderze usługa startuje po każdym
 * wdrożeniu i wybudzeniu, więc to wystarcza zamiast osobnego zadania cron.
 * Błąd sprzątania nie blokuje startu aplikacji.
 */
async function main() {
  try {
    const r = await cleanupTechnicalData();
    console.log(`Sprzątanie RODO: próby logowania ${r.loginAttempts}, wpisy dziennika ${r.auditLogs}, porzucone 2FA ${r.pending2fa}.`);
  } catch (err) {
    console.error("Sprzątanie RODO nieudane:", err instanceof Error ? err.message : err);
  } finally {
    await prisma.$disconnect();
  }
}

main();
