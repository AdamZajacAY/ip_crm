import "dotenv/config";
import { hashPassword, passwordProblem } from "../src/server/services/password";
// Wspólny klient: konfiguracja SSL dla połączeń zdalnych (Render wymaga TLS) jest w jednym miejscu.
import { prisma } from "../src/lib/prisma";

/**
 * Zakłada pierwsze konto administratora na świeżym wdrożeniu.
 *
 * Świeża baza na Renderze jest pusta, a jedyną drogą do środka jest hasło —
 * bez tego skryptu nie da się wejść do aplikacji. Seed tego nie załatwia,
 * bo wsypuje dane demonstracyjne, których na produkcji nie chcemy.
 *
 * Uruchomienie (lokalnie, z zewnętrznym adresem bazy z Rendera):
 *   DATABASE_URL='postgresql://…' ADMIN_EMAIL=jan@firma.pl ADMIN_PASSWORD='…' ADMIN_NAME='Jan Kowalski' npm run db:bootstrap
 *
 * Skrypt jest idempotentny: istniejące konto dostaje rolę ADMIN i nowe hasło.
 *
 * Z flagą `--if-no-users` (tak woła go `npm run start` na Renderze) działa tylko na
 * pustej bazie: bez zmiennych ADMIN_* albo gdy jest już jakiekolwiek konto — nic nie
 * robi. Dzięki temu restart usługi nie nadpisze hasła zmienionego w aplikacji.
 */

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const fullName = process.env.ADMIN_NAME?.trim() || "Administrator";

  if (process.argv.includes("--if-no-users")) {
    if (!email || !password) {
      console.log("Konto administratora: brak ADMIN_EMAIL / ADMIN_PASSWORD — pomijam.");
      await prisma.$disconnect();
      return;
    }
    if ((await prisma.user.count()) > 0) {
      console.log("Konto administratora: w bazie są już konta — pomijam.");
      await prisma.$disconnect();
      return;
    }
  }

  if (!email || !password) {
    console.error(
      "Wymagane zmienne: ADMIN_EMAIL i ADMIN_PASSWORD.\n" +
        "Przykład:  ADMIN_EMAIL=jan@firma.pl ADMIN_PASSWORD='…' npm run db:bootstrap",
    );
    process.exit(1);
  }
  // Ta sama polityka haseł co w formularzu zakładania kont.
  const problem = passwordProblem(password, { email, fullName });
  if (problem) {
    console.error(`${problem}.`);
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  const user = await prisma.user.upsert({
    where: { email },
    // Awaryjne przywrócenie dostępu: nowe hasło, wylogowanie starych sesji i reset 2FA
    // (zgubiony telefon administratora nie może zamknąć pracowni drzwi do systemu).
    update: {
      role: "ADMIN",
      isActive: true,
      passwordHash,
      passwordChangedAt: new Date(),
      sessionVersion: { increment: 1 },
      totpSecret: null,
      totpPendingSecret: null,
      totpEnabledAt: null,
      totpLastStep: null,
      recoveryCodes: [],
    },
    create: { email, fullName, role: "ADMIN", isActive: true, passwordHash, passwordChangedAt: new Date() },
    select: { email: true, fullName: true },
  });

  console.log(
    existing
      ? `Konto ${user.email} podniesione do roli Administrator, hasło zmienione.`
      : `Utworzono konto administratora: ${user.fullName} <${user.email}>`,
  );
  console.log("Zaloguj się i od razu zmień hasło w panelu Administracja.");
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error("Nie udało się utworzyć konta:", err instanceof Error ? err.message : err);
  await prisma.$disconnect();
  process.exit(1);
});
