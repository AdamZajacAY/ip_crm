import { DrivePanel } from "@/components/finance/DrivePanel";
import { FinanceShell } from "@/components/finance/FinanceShell";
import { ImportPanel } from "@/components/finance/ImportPanel";
import { Card, Pill } from "@/components/ui/primitives";
import { CSV_TABLES, CSV_TABLE_LABEL } from "@/lib/finance/dict";
import { formatDateTime } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { serviceAccountEmail } from "@/server/finance/drive";
import { financePage, type FinanceSearch } from "@/server/finance/page";
import { AUTO_SYNC_MINUTES } from "@/server/finance/service";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, { label: string; tone: "good" | "neutral" | "crit" }> = {
  ZAKTUALIZOWANO: { label: "✓ zaktualizowano", tone: "good" },
  BEZ_ZMIAN: { label: "✓ bez zmian", tone: "neutral" },
  BLAD: { label: "✕ błąd", tone: "crit" },
};

const CSV_HINT: Record<(typeof CSV_TABLES)[number], string> = {
  projekty: "ID, nazwa, status, produkt, wartość, prawdopodobieństwo, opóźnienie, Sty…Gru",
  zespol: "stanowisko, forma, wynagrodzenie, od miesiąca, premia %, koszt pracodawcy",
  koszty: "kategoria (np. Biuro i lokal, Samochody — nazwy z zakładki Budżety), pozycja, kwota miesięcznie",
  zalozenia: "parametr, wartość",
  wykonanie: "miesiąc, rodzaj (wpływ / wydatek), kategoria (nazwa z zakładki Budżety), kwota, opis",
};

export default async function FinanceImportPage({ searchParams }: { searchParams: Promise<FinanceSearch> }) {
  const { view, shell } = await financePage(searchParams);
  const year = view.year ?? new Date().getFullYear() + 1;
  const source = view.driveSource && view.driveSource.year === year ? view.driveSource : null;
  const email = serviceAccountEmail();
  const history = await prisma.auditLog.findMany({
    where: { entity: { in: ["finance_budget", "finance_drive_source"] } },
    orderBy: { createdAt: "desc" },
    take: 12,
    include: { user: { select: { fullName: true } } },
  });

  return (
    <FinanceShell tab="import" {...shell}>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title="Wczytaj plik" description="Excel (.xlsx) z całym budżetem albo CSV z jedną tabelą">
          <ImportPanel defaultYear={year} />
        </Card>

        <Card
          title="Dysk Google"
          description={`Budżet ${year} aktualizuje się sam z pliku na Dysku — przy otwarciu modułu, nie częściej niż co ${AUTO_SYNC_MINUTES} minut`}
        >
          {!view.driveConfigured ? (
            <div className="space-y-3 text-[13px] leading-relaxed text-ink-soft">
              <p className="rounded-[2px] bg-warn-soft px-3 py-2 text-warn">
                ! Połączenie z Dyskiem nie jest jeszcze skonfigurowane na serwerze.
              </p>
              <p>Jednorazowo, w Google Cloud (ok. 10 minut):</p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>Utwórz projekt i włącz w nim „Google Drive API”.</li>
                <li>Utwórz konto usługi (Service Account) i pobierz jego klucz w formacie JSON.</li>
                <li>
                  Zawartość pliku JSON wklej do zmiennej <code className="bg-surface-2 px-1">GOOGLE_SERVICE_ACCOUNT_JSON</code> — lokalnie w pliku{" "}
                  <code className="bg-surface-2 px-1">.env</code>, na Renderze w zakładce Environment.
                </li>
                <li>Udostępnij arkusz budżetu adresowi e-mail konta usługi z rolą „Przeglądający”.</li>
                <li>Uruchom aplikację ponownie i wklej tutaj link do arkusza.</li>
              </ol>
              <p className="text-[12px] text-muted">Szczegóły krok po kroku są w README, w sekcji „Finanse i Dysk Google”.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-[12.5px] text-ink-soft">
                Konto usługi: <code className="bg-surface-2 px-1">{email}</code> — temu adresowi udostępnij arkusz (rola „Przeglądający”). CRM tylko
                czyta plik, niczego w nim nie zmienia.
              </p>
              {source && (
                <dl className="grid grid-cols-2 gap-3 rounded-[3px] border border-line p-3 text-[12.5px]">
                  <div>
                    <dt className="eyebrow">Plik</dt>
                    <dd className="mt-0.5 font-semibold">{source.fileName ?? "jeszcze nie pobrany"}</dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Ostatnia synchronizacja</dt>
                    <dd className="mt-0.5">
                      {source.lastSyncAt ? formatDateTime(source.lastSyncAt) : "—"}{" "}
                      {source.lastStatus && <Pill tone={STATUS_LABEL[source.lastStatus]?.tone ?? "neutral"}>{STATUS_LABEL[source.lastStatus]?.label}</Pill>}
                    </dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Zmiana pliku na Dysku</dt>
                    <dd className="mt-0.5">{formatDateTime(source.driveModifiedAt)}</dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Imiona i nazwiska</dt>
                    <dd className="mt-0.5">{source.keepNames ? "zachowane" : "zastąpione „Osoba N”"}</dd>
                  </div>
                  {source.lastError && <dd className="col-span-2 rounded-[2px] bg-crit-soft px-2 py-1.5 text-crit">✕ {source.lastError}</dd>}
                </dl>
              )}
            </div>
          )}
          <div className="mt-4 border-t border-line pt-4">
            <DrivePanel
              year={year}
              link={source ? `https://drive.google.com/file/d/${source.fileId}/view` : ""}
              keepNames={source?.keepNames ?? false}
              configured={view.driveConfigured}
              connected={!!source}
            />
          </div>
        </Card>
      </div>

      <Card title="Szablony i eksport CSV" className="mt-6" padded={false} description="Plik z danymi budżetu w tym samym układzie, który przyjmuje import — popraw w Excelu i wczytaj z powrotem">
        <table className="tbl">
          <thead>
            <tr>
              <th>Tabela</th>
              <th>Kolumny</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {CSV_TABLES.map((t) => (
              <tr key={t}>
                <td className="font-semibold">{CSV_TABLE_LABEL[t]}</td>
                <td className="text-[12.5px] text-ink-soft">{CSV_HINT[t]}</td>
                <td className="text-right">
                  <a href={`/api/finance/export?tabela=${t}${view.year ? `&rok=${view.year}` : ""}`} className="btn btn-secondary btn-sm">
                    {view.year ? "Pobierz CSV" : "Pobierz szablon"}
                  </a>
                </td>
              </tr>
            ))}
            {view.budget && (
              <tr>
                <td className="font-semibold">
                  Budżety kategorii
                  <span className="block text-[11.5px] font-normal text-muted">tylko eksport — zmiany w zakładce Budżety</span>
                </td>
                <td className="text-[12.5px] text-ink-soft">grupa, kategoria, źródło budżetu, Sty…Gru, budżet roczny, plan z danych</td>
                <td className="text-right">
                  <a href={`/api/finance/export?tabela=budzety&rok=${view.budgets.year}`} className="btn btn-secondary btn-sm">
                    Pobierz CSV
                  </a>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <Card title="Historia importów i eksportów" className="mt-6" padded={false}>
        {history.length === 0 ? (
          <p className="p-5 text-[13px] text-muted">Jeszcze nic nie wczytano.</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Kiedy</th>
                <th>Kto</th>
                <th>Co</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => {
                const meta = h.meta ? (JSON.parse(h.meta) as Record<string, unknown>) : {};
                const what =
                  h.entity === "finance_drive_source"
                    ? h.action === "DELETE"
                      ? `Odłączono plik z Dysku (budżet ${h.entityId})`
                      : `Ustawiono plik na Dysku (budżet ${h.entityId})`
                    : h.action === "EXPORT"
                      ? `Eksport CSV: ${String(meta.table ?? "")} (budżet ${h.entityId})`
                      : `Import ${meta.source === "DYSK_GOOGLE" ? "z Dysku Google" : String(meta.source ?? "")}: ${String(meta.file ?? "")}${
                          meta.table ? ` → ${CSV_TABLE_LABEL[meta.table as (typeof CSV_TABLES)[number]] ?? meta.table}` : ""
                        } (budżet ${h.entityId})`;
                return (
                  <tr key={h.id}>
                    <td className="whitespace-nowrap">{formatDateTime(h.createdAt)}</td>
                    <td>{h.user?.fullName ?? "system"}</td>
                    <td className="text-[12.5px]">{what}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </FinanceShell>
  );
}
