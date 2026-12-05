import Link from "next/link";
import { SuppressionCheck } from "@/components/privacy/SuppressionCheck";
import { ActionButton } from "@/components/ui/ActionButton";
import { CopyText } from "@/components/ui/CopyText";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, Figure, PageHeader, Pill } from "@/components/ui/primitives";
import { COMPANY, companyDataComplete, shortInfoClause } from "@/lib/company";
import {
  DATA_SOURCE_LABEL,
  PRIVACY_REQUEST_CHANNEL_LABEL,
  PRIVACY_REQUEST_KIND_HINT,
  PRIVACY_REQUEST_KIND_LABEL,
  PRIVACY_REQUEST_STATUS_LABEL,
  RETENTION,
  labelOf,
  lcFirst,
  type PrivacyRequestKind,
} from "@/lib/domain";
import { dayKey, formatDate, toDateInput } from "@/lib/format";
import { privacyRequestEditFields, privacyRequestFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canErasePersonalData, isAdmin } from "@/lib/rbac";
import { formOptions } from "@/server/options";
import { requestDeadline, retentionReview } from "@/server/services/privacy";
import { publicBaseUrl } from "@/server/publicUrl";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ochrona danych — IP CRM" };

const DAY = 86_400_000;
const OPEN = ["NOWE", "W_TOKU"];

export default async function PrivacyPage() {
  const user = await requireModule("privacy");
  const now = new Date();
  const canErase = canErasePersonalData(user.role);
  const today = toDateInput(now);

  const [requests, review, options, suppressed, baseUrl] = await Promise.all([
    prisma.privacyRequest.findMany({
      orderBy: [{ resolvedAt: { sort: "desc", nulls: "first" } }, { receivedAt: "asc" }],
      take: 100,
      include: {
        contact: { select: { id: true, fullName: true, clientId: true } },
        partner: { select: { id: true, fullName: true } },
        handledBy: { select: { fullName: true } },
      },
    }),
    retentionReview(now),
    formOptions(),
    prisma.suppression.count(),
    publicBaseUrl(),
  ]);

  const open = requests.filter((r) => OPEN.includes(r.status));
  const overdue = open.filter((r) => requestDeadline(r) < now);

  return (
    <>
      <PageHeader
        eyebrow="RODO"
        title="Ochrona danych"
        description="Żądania osób, okresy przechowywania i obowiązek informacyjny. System wskazuje, kogo dotyczy problem — decyzję o usunięciu danych podejmuje człowiek."
        actions={
          <FormDialog
            title="Nowe żądanie RODO"
            trigger="+ Żądanie"
            description="Odpowiedź należy się w ciągu miesiąca od wpływu (art. 12 ust. 3). Przed wydaniem danych potwierdź tożsamość osoby."
            fields={privacyRequestFields(options)}
            initial={{ receivedAt: today, channel: "EMAIL" }}
            url="/api/privacy/requests"
            successMessage="Żądanie zarejestrowane"
          />
        }
      />

      {isAdmin(user.role) && !companyDataComplete() && (
        <p className="mb-6 rounded-[2px] border border-warn bg-warn-soft px-4 py-3 text-[13px]">
          <strong>Uzupełnij dane administratora.</strong> Klauzula informacyjna na stronie{" "}
          <Link href="/rodo" className="link">
            /rodo
          </Link>{" "}
          nie ma jeszcze NIP i numeru KRS spółki — strona pracowni ich nie podaje. Dane wpisuje się w pliku{" "}
          <code>src/lib/company.ts</code>.
        </p>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Tile label="Żądania otwarte" value={open.length} tone={open.length ? "warn" : "good"} hint="Odpowiedź w ciągu miesiąca" />
        <Tile label="Po terminie" value={overdue.length} tone={overdue.length ? "crit" : "good"} hint="Ryzyko skargi do UODO" />
        <Tile
          label="Bez klauzuli"
          value={review.uninformed.length}
          tone={review.uninformed.length ? "warn" : "good"}
          hint={`Osoby dodane ponad ${RETENTION.informDays} dni temu`}
          href="#klauzula"
        />
        <Tile
          label="Do przeglądu retencji"
          value={review.expiredContacts.length + review.expiredPartners.length}
          tone={review.expiredContacts.length + review.expiredPartners.length ? "warn" : "good"}
          hint="Okres przechowywania minął"
          href="#retencja"
        />
        <Tile label="Lista wykluczeń" value={suppressed} tone="neutral" hint="Sprzeciwy i usunięcia" href="#wykluczenia" />
      </div>

      <Card title="Rejestr żądań" description="Dowód rozliczalności (art. 5 ust. 2): kto, czego żądał, kiedy i jak odpowiedzieliśmy" padded={false}>
        {requests.length === 0 ? (
          <p className="px-5 py-4 text-[13px] text-muted">Brak żądań. Każde żądanie (e-mail, telefon, pismo) wpisz tutaj w dniu wpływu.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Żądanie</th>
                  <th>Kto</th>
                  <th>Wpłynęło</th>
                  <th>Termin</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => {
                  const deadline = requestDeadline(r);
                  const isOpen = OPEN.includes(r.status);
                  const daysLeft = Math.ceil((deadline.getTime() - now.getTime()) / DAY);
                  return (
                    <tr key={r.id} className={isOpen ? "" : "opacity-70"}>
                      <td className="max-w-[340px]">
                        <span className="font-semibold">{labelOf(PRIVACY_REQUEST_KIND_LABEL, r.kind)}</span>
                        {isOpen && (
                          <span className="block text-[11.5px] text-muted">{PRIVACY_REQUEST_KIND_HINT[r.kind as PrivacyRequestKind]}</span>
                        )}
                        {r.resolution && !isOpen && <span className="block text-[11.5px] text-muted">{r.resolution}</span>}
                      </td>
                      <td>
                        {r.requesterName}
                        <span className="block text-[11.5px] text-muted">
                          {labelOf(PRIVACY_REQUEST_CHANNEL_LABEL, r.channel)}
                          {r.contact && (
                            <>
                              {" · "}
                              <Link href={`/clients/${r.contact.clientId}`} className="link">
                                karta osoby
                              </Link>
                            </>
                          )}
                          {r.partner && (
                            <>
                              {" · "}
                              <Link href="/sources/rekomendacje" className="link">
                                partner
                              </Link>
                            </>
                          )}
                        </span>
                      </td>
                      <td className="whitespace-nowrap tabular-nums">{formatDate(r.receivedAt)}</td>
                      <td className="whitespace-nowrap">
                        {isOpen ? (
                          <>
                            <span className="tabular-nums">{formatDate(deadline)}</span>
                            <span className="block">
                              {daysLeft < 0 ? (
                                <Pill tone="crit">✕ {-daysLeft} dni po terminie</Pill>
                              ) : daysLeft <= 7 ? (
                                <Pill tone="warn">! zostało {daysLeft} dni</Pill>
                              ) : (
                                <Pill tone="outline">zostało {daysLeft} dni</Pill>
                              )}
                            </span>
                            {r.extendedUntil && <span className="block text-[11px] text-muted">przedłużony</span>}
                          </>
                        ) : (
                          <span className="text-ink-soft">zamknięte {formatDate(r.resolvedAt)}</span>
                        )}
                      </td>
                      <td>
                        {r.status === "ZREALIZOWANE" ? (
                          <Pill tone="good">✓ {labelOf(PRIVACY_REQUEST_STATUS_LABEL, r.status)}</Pill>
                        ) : r.status === "ODRZUCONE" ? (
                          <Pill tone="outline">{labelOf(PRIVACY_REQUEST_STATUS_LABEL, r.status)}</Pill>
                        ) : (
                          <Pill tone="neutral">{labelOf(PRIVACY_REQUEST_STATUS_LABEL, r.status)}</Pill>
                        )}
                        {r.handledBy && <span className="block text-[11px] text-muted">{r.handledBy.fullName}</span>}
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <span className="inline-flex gap-1">
                          {r.contact && (
                            <a href={`/api/contacts/${r.contact.id}/export`} download className="btn btn-ghost btn-sm">
                              Eksport
                            </a>
                          )}
                          {r.partner && (
                            <a href={`/api/partners/${r.partner.id}/export`} download className="btn btn-ghost btn-sm">
                              Eksport
                            </a>
                          )}
                          <FormDialog
                            title={`${labelOf(PRIVACY_REQUEST_KIND_LABEL, r.kind)} — ${r.requesterName}`}
                            trigger="Obsłuż"
                            triggerVariant="secondary"
                            triggerSize="sm"
                            description={PRIVACY_REQUEST_KIND_HINT[r.kind as PrivacyRequestKind]}
                            fields={privacyRequestEditFields()}
                            initial={{
                              status: r.status,
                              extendedUntil: toDateInput(r.extendedUntil),
                              resolution: r.resolution ?? "",
                              notes: r.notes ?? "",
                            }}
                            url={`/api/privacy/requests/${r.id}`}
                            method="PATCH"
                            successMessage="Zapisano"
                          />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card
          title="Obowiązek informacyjny"
          description={`Osoby dodane ponad ${RETENTION.informDays} dni temu, bez daty przekazania klauzuli (art. 14 ust. 3)`}
          padded={false}
        >
          <div id="klauzula" className="scroll-mt-6 border-b border-line px-5 py-4">
            <p className="eyebrow mb-2">Klauzula do pierwszej wiadomości</p>
            <CopyText text={shortInfoClause(baseUrl)} label="Kopiuj klauzulę" />
            <p className="mt-2 text-[11.5px] text-muted">
              Pełna treść:{" "}
              <Link href="/rodo" className="link">
                {baseUrl}/rodo
              </Link>{" "}
              — publiczna, bez logowania.
            </p>
          </div>
          <PersonList
            empty="✓ Wszyscy dostali informację o przetwarzaniu danych."
            rows={review.uninformed.map((c) => ({
              id: c.id,
              name: c.fullName,
              href: `/clients/${c.client.id}`,
              org: c.client.name,
              meta: `dodano ${formatDate(c.createdAt)}${c.dataSource ? ` · ${lcFirst(labelOf(DATA_SOURCE_LABEL, c.dataSource))}` : " · źródło nieznane"}`,
              action: (
                <ActionButton url={`/api/contacts/${c.id}`} body={{ informedAt: dayKey(now) }} success="Zapisano datę klauzuli">
                  Przekazano dziś
                </ActionButton>
              ),
            }))}
          />
        </Card>

        <Card
          title="Sprzeciwy"
          description="Osoby, które nie chcą kontaktu marketingowego — outreach i newsletter są dla nich zablokowane"
          padded={false}
        >
          <PersonList
            empty="Brak sprzeciwów."
            rows={review.objected.map((c) => ({
              id: c.id,
              name: c.fullName,
              href: `/clients/${c.client.id}`,
              org: c.client.name,
              meta: `sprzeciw ${formatDate(c.objectedAt)}`,
              action: canErase ? (
                <ActionButton
                  url={`/api/contacts/${c.id}/anonymize`}
                  method="POST"
                  variant="ghost"
                  confirm={`Usunąć dane osoby ${c.fullName}? Operacja nieodwracalna.`}
                  success="Dane usunięte"
                >
                  Usuń dane
                </ActionButton>
              ) : null,
            }))}
          />
        </Card>
      </div>

      <Card
        className="mt-6"
        title="Przegląd okresów przechowywania"
        description={`Osoby bez kontaktu: potencjalni klienci > ${RETENTION.prospectContactMonths} mies., klienci z umową > ${RETENTION.clientContactMonths / 12} lat, partnerzy > ${RETENTION.partnerMonths} mies. Bez otwartych szans.`}
        padded={false}
      >
        <div id="retencja" className="scroll-mt-6">
          <PersonList
            empty="✓ Nikt nie przekroczył okresu przechowywania."
            rows={[
              ...review.expiredContacts.map((c) => ({
                id: c.id,
                name: c.fullName,
                href: `/clients/${c.client.id}`,
                org: c.client.name,
                meta: `ostatni kontakt ${c.lastContactAt ? formatDate(c.lastContactAt) : "nigdy"} · dodano ${formatDate(c.createdAt)}`,
                action: (
                  <span className="inline-flex gap-1">
                    <a href={`/api/contacts/${c.id}/export`} download className="btn btn-ghost btn-sm">
                      Eksport
                    </a>
                    {canErase && (
                      <ActionButton
                        url={`/api/contacts/${c.id}/anonymize`}
                        method="POST"
                        variant="secondary"
                        confirm={`Usunąć dane osoby ${c.fullName} (${c.client.name})? Operacja nieodwracalna.`}
                        success="Dane usunięte"
                      >
                        Usuń dane
                      </ActionButton>
                    )}
                  </span>
                ),
              })),
              ...review.expiredPartners.map((p) => ({
                id: p.id,
                name: p.fullName,
                href: "/sources/rekomendacje",
                org: p.company ? `${p.company} · partner polecający` : "partner polecający",
                meta: `ostatni kontakt ${p.lastContactAt ? formatDate(p.lastContactAt) : "nigdy"}`,
                action: canErase ? (
                  <ActionButton
                    url={`/api/partners/${p.id}/anonymize`}
                    method="POST"
                    variant="secondary"
                    confirm={`Usunąć dane osoby ${p.fullName}? Operacja nieodwracalna.`}
                    success="Dane usunięte"
                  >
                    Usuń dane
                  </ActionButton>
                ) : null,
              })),
            ]}
          />
        </div>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Lista wykluczeń" description="Adresy osób po sprzeciwie albo usunięciu danych — CRM nie pozwoli dodać ich ponownie">
          <div id="wykluczenia" className="scroll-mt-6">
            <SuppressionCheck canRemove={canErase} />
            <p className="mt-3 text-[11.5px] text-muted">
              Przechowujemy wyłącznie skrót (SHA-256) adresu, nie sam adres — wystarczy do rozpoznania, nie pozwala odczytać listy.
            </p>
          </div>
        </Card>

        <Card
          title="Dane techniczne"
          description="Czyszczone automatycznie przy każdym starcie aplikacji"
          action={
            <ActionButton url="/api/privacy/cleanup" method="POST" success="Wyczyszczono">
              Wyczyść teraz
            </ActionButton>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Figure label="Próby logowania" value={`${RETENTION.loginAttemptDays} dni`} hint="E-mail i adres IP — ochrona przed zgadywaniem haseł" />
            <Figure label="Dziennik zmian" value={`${RETENTION.auditLogMonths} mies.`} hint="Kto, co i kiedy zmienił — bez treści danych" />
          </div>
          <p className="mt-4 text-[12px] leading-relaxed text-muted">
            Administrator danych: {COMPANY.legalName}, {COMPANY.address}. Kontakt w sprawach danych: {COMPANY.privacyEmail}.
          </p>
        </Card>
      </div>
    </>
  );
}

function Tile({
  label,
  value,
  tone,
  hint,
  href,
}: {
  label: string;
  value: number;
  tone: "good" | "warn" | "crit" | "neutral";
  hint: string;
  href?: string;
}) {
  const icon = tone === "good" ? "✓" : tone === "warn" ? "!" : tone === "crit" ? "✕" : "";
  const color = tone === "good" ? "text-good" : tone === "warn" ? "text-warn" : tone === "crit" ? "text-crit" : "text-ink";
  const body = (
    <>
      <p className="eyebrow">{label}</p>
      <p className="mt-2 flex items-baseline gap-2 text-[26px] font-semibold leading-none">
        {value}
        {icon && <span className={`text-[14px] font-bold ${color}`}>{icon}</span>}
      </p>
      <p className="mt-2 text-[11.5px] text-muted">{hint}</p>
    </>
  );
  const cls = "block rounded-[3px] border border-line bg-surface p-4";
  return href ? (
    <a href={href} className={`${cls} hover:border-ink`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function PersonList({
  rows,
  empty,
}: {
  rows: { id: string; name: string; href: string; org: string; meta: string; action: React.ReactNode }[];
  empty: string;
}) {
  if (rows.length === 0) return <p className="px-5 py-4 text-[13px] text-muted">{empty}</p>;
  return (
    <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
          <div className="min-w-0 flex-1">
            <Link href={r.href} className="text-[13.5px] font-semibold hover:underline">
              {r.name}
            </Link>
            <span className="block text-[12px] text-muted">
              {r.org} · {r.meta}
            </span>
          </div>
          <div className="shrink-0">{r.action}</div>
        </li>
      ))}
    </ul>
  );
}
