import { ActionButton } from "@/components/ui/ActionButton";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, PageHeader, Pill } from "@/components/ui/primitives";
import { ROLE_LABEL, labelOf, type Role } from "@/lib/domain";
import { formatDateTime } from "@/lib/format";
import { userFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

/** Operacje, na które administrator powinien zwrócić uwagę przy przeglądzie dziennika. */
const SENSITIVE = new Set(["ANONYMIZE", "EXPORT", "2FA_RESET", "2FA_DISABLED", "SUPPRESSION_REMOVED", "RECOVERY_CODE_USED", "LOGOUT_ALL"]);

const ROLE_DESC: Record<Role, string> = {
  ADMIN: "Pełny dostęp i zarządzanie kontami",
  PARTNER: "Sprzedaż, KPI, cele, decyzje zarządu w paśmie 8–11 pkt",
  COO: "Koordynacja: pipeline, karty go/no-go, przypomnienia, KPI",
  ARCHITEKT: "Swoje szanse, aktywności i odbiory; bez kwot i KPI",
};

export default async function AdminPage() {
  const user = await requireModule("admin");
  const [users, log] = await Promise.all([
    prisma.user.findMany({ orderBy: [{ isActive: "desc" }, { fullName: "asc" }] }),
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 40, include: { user: { select: { fullName: true } } } }),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="Administracja"
        title="Użytkownicy i dostęp"
        description="Konta nie są usuwane — dezaktywacja zachowuje historię i od razu wylogowuje. Konto byłego pracownika po zakończeniu współpracy można zanonimizować. Ostatnie aktywne konto administratora jest chronione."
        actions={
          <FormDialog
            title="Nowe konto"
            trigger="+ Konto"
            fields={userFields(true)}
            initial={{ role: "ARCHITEKT" }}
            url="/api/admin/users"
            successMessage="Konto utworzone"
          />
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(Object.keys(ROLE_DESC) as Role[]).map((r) => (
          <div key={r} className="rounded-[3px] border border-line bg-surface p-4">
            <p className="text-[14px] font-semibold">{ROLE_LABEL[r]}</p>
            <p className="mt-1 text-[12px] leading-snug text-ink-soft">{ROLE_DESC[r]}</p>
            <p className="mt-2 text-[11.5px] text-muted">{users.filter((u) => u.role === r && u.isActive).length} aktywnych</p>
          </div>
        ))}
      </div>

      <Card title="Konta" padded={false}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Osoba</th>
                <th>Rola</th>
                <th>Funkcja</th>
                <th>Ostatnie logowanie</th>
                <th>2FA</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.isActive ? "" : "opacity-55"}>
                  <td>
                    <span className="font-semibold">{u.fullName}</span>
                    <span className="block text-[11.5px] text-muted">{u.email}</span>
                  </td>
                  <td>{labelOf(ROLE_LABEL, u.role)}</td>
                  <td className="text-ink-soft">{u.position ?? "—"}</td>
                  <td className="text-ink-soft">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "—"}</td>
                  <td>
                    {u.anonymizedAt ? (
                      <span className="text-muted">—</span>
                    ) : u.totpEnabledAt ? (
                      <Pill tone="good">✓ tak</Pill>
                    ) : (
                      <Pill tone={u.role === "ADMIN" || u.role === "PARTNER" ? "warn" : "outline"}>
                        {u.role === "ADMIN" || u.role === "PARTNER" ? "! nie" : "nie"}
                      </Pill>
                    )}
                  </td>
                  <td>
                    {u.anonymizedAt ? (
                      <Pill tone="outline">zanonimizowane</Pill>
                    ) : u.isActive ? (
                      <Pill tone="good">✓ aktywne</Pill>
                    ) : (
                      <Pill tone="outline">nieaktywne</Pill>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-right">
                    {!u.anonymizedAt && (
                    <span className="inline-flex gap-1">
                      <FormDialog
                        title={`Edycja: ${u.fullName}`}
                        trigger="Edytuj"
                        triggerVariant="ghost"
                        triggerSize="sm"
                        fields={userFields(false)}
                        initial={{ fullName: u.fullName, role: u.role, position: u.position ?? "", password: "" }}
                        url={`/api/admin/users/${u.id}`}
                        method="PATCH"
                        successMessage="Zapisano"
                      />
                      {u.id !== user.id && (
                        <ActionButton
                          url={`/api/admin/users/${u.id}`}
                          body={{ isActive: !u.isActive }}
                          variant="ghost"
                          confirm={u.isActive ? `Dezaktywować konto ${u.fullName}? Osoba straci dostęp od razu.` : undefined}
                          success={u.isActive ? "Dezaktywowano" : "Przywrócono"}
                        >
                          {u.isActive ? "Dezaktywuj" : "Przywróć"}
                        </ActionButton>
                      )}
                      {u.totpEnabledAt && u.id !== user.id && (
                        <ActionButton
                          url={`/api/admin/users/${u.id}/reset-2fa`}
                          method="POST"
                          variant="ghost"
                          confirm={`Wyłączyć weryfikację dwuetapową dla ${u.fullName}? Zrób to tylko po potwierdzeniu tożsamości (np. telefonicznie) — osoba zaloguje się samym hasłem i powinna od razu włączyć 2FA ponownie.`}
                          success="2FA zresetowane"
                        >
                          Reset 2FA
                        </ActionButton>
                      )}
                      {!u.isActive && (
                        <ActionButton
                          url={`/api/admin/users/${u.id}/anonymize`}
                          method="POST"
                          variant="ghost"
                          confirm={`Zanonimizować konto ${u.fullName}? Imię, e-mail i historia logowań zostaną usunięte, wpisy w CRM zostaną przypisane do „Byłego pracownika”. Nie można cofnąć.`}
                          success="Konto zanonimizowane"
                        >
                          Anonimizuj
                        </ActionButton>
                      )}
                    </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        className="mt-6"
        title="Dziennik zmian"
        description="Ostatnie 40 zapisów — każdy zapis w CRM zostawia ślad. Wpisy starsze niż 24 miesiące są usuwane automatycznie."
        padded={false}
      >
        <ul className="divide-y divide-line">
          {log.map((l) => (
            <li key={l.id} className="flex flex-wrap gap-x-3 px-5 py-2 text-[12.5px]">
              <span className="w-[150px] shrink-0 tabular-nums text-muted">{formatDateTime(l.createdAt)}</span>
              <span className="font-semibold">{l.user?.fullName ?? "system"}</span>
              <span className={SENSITIVE.has(l.action) ? "font-semibold text-crit" : ""}>
                {l.action} · {l.entity}
              </span>
            </li>
          ))}
          {log.length === 0 && <li className="px-5 py-3 text-[13px] text-muted">Pusto.</li>}
        </ul>
      </Card>
    </>
  );
}
