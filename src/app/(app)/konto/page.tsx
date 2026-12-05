import Link from "next/link";
import { LogoutEverywhere, PasswordChange, TwoFactor } from "@/components/account/AccountSecurity";
import { Card, Field, PageHeader, Pill } from "@/components/ui/primitives";
import { ROLE_LABEL, labelOf } from "@/lib/domain";
import { formatDate, formatDateTime } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Moje konto — IP CRM" };

export default async function AccountPage() {
  const user = await requireModule("account");
  const [record, logins] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { totpEnabledAt: true, recoveryCodes: true, passwordChangedAt: true, lastLoginAt: true, createdAt: true },
    }),
    prisma.loginAttempt.findMany({
      where: { email: user.email },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, createdAt: true, success: true, ip: true },
    }),
  ]);
  const twoFactor = !!record.totpEnabledAt;

  return (
    <>
      <PageHeader
        eyebrow="Moje konto"
        title={user.fullName}
        description="Hasło, weryfikacja dwuetapowa i Twoje dane w systemie."
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card
            title="Weryfikacja dwuetapowa"
            description="Najskuteczniejsza ochrona konta — zalecana dla wszystkich, a dla wspólników i administratora konieczna"
            action={twoFactor ? <Pill tone="good">✓ włączona</Pill> : <Pill tone="warn">! wyłączona</Pill>}
          >
            <TwoFactor enabled={twoFactor} codesLeft={record.recoveryCodes.length} />
          </Card>

          <Card title="Zmiana hasła" description={`Ostatnia zmiana: ${record.passwordChangedAt ? formatDate(record.passwordChangedAt) : "brak danych"}`}>
            <PasswordChange />
          </Card>

          <Card
            title="Ostatnie logowania"
            description="Nie rozpoznajesz któregoś logowania? Zmień hasło i wyloguj się ze wszystkich urządzeń."
            padded={false}
          >
            {logins.length === 0 ? (
              <p className="px-5 py-4 text-[13px] text-muted">Brak zapisanych prób w ostatnich 30 dniach.</p>
            ) : (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Kiedy</th>
                    <th>Wynik</th>
                    <th>Adres IP</th>
                  </tr>
                </thead>
                <tbody>
                  {logins.map((l) => (
                    <tr key={l.id}>
                      <td className="tabular-nums">{formatDateTime(l.createdAt)}</td>
                      <td>{l.success ? <Pill tone="good">✓ udane</Pill> : <Pill tone="crit">✕ nieudane</Pill>}</td>
                      <td className="text-ink-soft">{l.ip === "unknown" ? "—" : l.ip}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Konto">
            <dl className="space-y-3">
              <Field label="E-mail">{user.email}</Field>
              <Field label="Rola">{labelOf(ROLE_LABEL, user.role)}</Field>
              <Field label="Funkcja">{user.position ?? "—"}</Field>
              <Field label="Konto od">{formatDate(record.createdAt)}</Field>
            </dl>
          </Card>

          <Card title="Sesje">
            <p className="mb-3 text-[13px] leading-relaxed text-ink-soft">
              Sesja wygasa po 12 godzinach. Zgubiony laptop albo logowanie na cudzym komputerze? Wyloguj się wszędzie.
            </p>
            <LogoutEverywhere />
          </Card>

          <Card title="Moje dane (RODO)">
            <p className="mb-3 text-[13px] leading-relaxed text-ink-soft">
              Kopia danych, które system przechowuje o Tobie: konto, logowania, ewidencja czasu, Twoje operacje. Plik JSON.
            </p>
            <a href="/api/account/export" className="btn btn-secondary" download>
              Pobierz moje dane
            </a>
            <p className="mt-3 text-[12px] text-muted">
              <Link href="/rodo" className="link">
                Informacja o przetwarzaniu danych
              </Link>
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
