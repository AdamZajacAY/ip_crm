import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActivityList } from "@/components/activities/ActivityList";
import { ContactStrip, QuickAdd } from "@/components/activities/ContactStrip";
import { NoteComposer, NoteEntry } from "@/components/notes/Notes";
import { ActionButton } from "@/components/ui/ActionButton";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, Field, PageHeader, Pill, SegmentTag } from "@/components/ui/primitives";
import {
  CLIENT_STATUS_LABEL,
  DATA_SOURCE_LABEL,
  DECISION_ROLE_LABEL,
  LEAD_SOURCE_LABEL,
  NEWSLETTER_STATUS_LABEL,
  ORG_TYPE_LABEL,
  PATH_LABEL,
  REFERENCE_STATUS_LABEL,
  RETENTION,
  SEGMENT_DESC,
  SEGMENT_LABEL,
  SEGMENT_PRIORITY,
  STAGE_LABEL,
  TARGET_LIST_ROLES,
  isTerminalStage,
  labelOf,
  lcFirst,
  orgArea,
  type OrgArea,
  type Segment,
} from "@/lib/domain";
import { dayKey, formatDate, formatDateTime, formatMoney, toDateInput } from "@/lib/format";
import { canErasePersonalData, canRead } from "@/lib/rbac";
import { clientFields, contactFields, handoverFields, opportunityFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canSeeFinancials, canWriteSales } from "@/lib/rbac";
import { contactStats } from "@/server/activityStats";
import { activitySelect, toActivityItem } from "@/server/activityView";
import { formOptions } from "@/server/options";
import { requireModule } from "@/server/session";

const REF_TONE = { DO_PROSBY: "warn", POPROSZONO: "neutral", OTRZYMANO: "good", ODMOWA: "outline" } as const;

/**
 * Karta firmy — wspólna dla leadów i klientów. Lead to jeszcze nie klient: firma jest pod „Leady”,
 * dopóki wygranej szansy nie skonwertuje się na klienta. Zły adres przekierowuje do właściwej sekcji.
 */
export async function OrganizationView({ id, area }: { id: string; area: OrgArea }) {
  const user = await requireModule("clients");

  const [client, options] = await Promise.all([
    prisma.client.findUnique({
      where: { id },
      include: {
        owner: { select: { fullName: true } },
        contacts: { orderBy: [{ isActive: "desc" }, { isPrimary: "desc" }, { fullName: "asc" }] },
        opportunities: {
          orderBy: [{ closedAt: { sort: "desc", nulls: "first" } }, { updatedAt: "desc" }],
          select: { id: true, title: true, path: true, stage: true, source: true, value: true, leadDate: true, closedAt: true, convertedAt: true },
        },
        activities: {
          where: { archivedAt: null },
          orderBy: [{ completedAt: { sort: "asc", nulls: "first" } }, { dueAt: "desc" }],
          take: 40,
          select: activitySelect,
        },
        noteThread: {
          orderBy: { createdAt: "desc" },
          select: { id: true, body: true, createdAt: true, authorId: true, author: { select: { fullName: true } } },
        },
        handovers: { orderBy: { handoverDate: "desc" }, include: { projectManager: { select: { fullName: true } } } },
      },
    }),
    formOptions(),
  ]);
  if (!client) notFound();

  const won = client.opportunities.filter((o) => o.stage === "UMOWA").length;
  const home = orgArea(client.status, won > 0);
  if (home !== area) redirect(`/${home}/${client.id}`);
  const isClient = home === "clients";
  const toConvert = isClient ? undefined : client.opportunities.find((o) => o.stage === "UMOWA" && !o.convertedAt);

  // Podpowiedź tylko wtedy, gdy czegoś brakuje: firma z listy docelowej bez kluczowej osoby.
  const missingRoles = client.onTargetList
    ? TARGET_LIST_ROLES.filter((r) => !client.contacts.some((c) => c.isActive && c.decisionRole === r))
    : [];

  const salesWriter = canWriteSales(user.role);
  const privacyAccess = canRead(user.role, "privacy");
  const canErase = canErasePersonalData(user.role);
  const informDeadline = Date.now() - RETENTION.informDays * 86_400_000;
  const financial = canSeeFinancials(user.role);
  const segment = client.segment as Segment;
  const open = client.opportunities.filter((o) => !isTerminalStage(o.stage));
  const activities = client.activities.map((a) => toActivityItem(a, user));
  const stats = await contactStats({ clientId: client.id });
  const canNote = salesWriter || client.ownerId === user.id;
  const notes = client.noteThread.map((n) => ({
    id: n.id,
    body: n.body,
    author: n.author?.fullName ?? "—",
    at: formatDateTime(n.createdAt),
    canEdit: n.authorId === user.id || salesWriter,
  }));
  const clientInitial = {
    name: client.name,
    orgType: client.orgType,
    segment: client.segment,
    status: client.status,
    ownerId: client.ownerId ?? "",
    onTargetList: client.onTargetList,
    region: client.region ?? "",
    city: client.city ?? "",
    address: client.address ?? "",
    investmentsPerYear: client.investmentsPerYear === null ? "" : String(client.investmentsPerYear),
    nip: client.nip ?? "",
    website: client.website ?? "",
    notes: client.notes ?? "",
  };

  return (
    <>
      <PageHeader
        eyebrow={`${labelOf(ORG_TYPE_LABEL, client.orgType)} · ${labelOf(CLIENT_STATUS_LABEL, client.status)}`}
        title={client.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <SegmentTag segment={segment} title={SEGMENT_DESC[segment]} />
            <span>
              <strong>{SEGMENT_LABEL[segment]}</strong> <span className="text-muted">· {SEGMENT_PRIORITY[segment]}</span>
            </span>
          </span>
        }
        actions={
          <>
            {salesWriter && (
              <FormDialog
                title="Edycja firmy"
                trigger="Edytuj"
                triggerVariant="secondary"
                fields={clientFields(options)}
                initial={clientInitial}
                url={`/api/clients/${client.id}`}
                method="PATCH"
                successMessage="Zapisano"
              />
            )}
            <FormDialog
              title="Nowa szansa"
              trigger="+ Szansa"
              fields={[
                ...opportunityFields(options, { withClient: false, financial }),
                { name: "clientId", type: "hidden" },
                { name: "path", label: "Ścieżka", type: "select", options: Object.entries(PATH_LABEL).map(([value, label]) => ({ value, label })), required: true },
              ]}
              initial={{ clientId: client.id, path: segment === "A" ? "FORMALNA" : "RELACYJNA", ownerId: user.id }}
              url="/api/opportunities"
              redirectTo="/pipeline/{id}"
              successMessage="Szansa dodana"
            />
          </>
        }
      />

      <ContactStrip
        stats={stats}
        extra={{ label: "Szanse", value: open.length, hint: won ? `otwarte · ${won} wygrane` : "otwarte" }}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card
            title="Osoby kontaktowe"
            description={
              missingRoles.length ? (
                <span className="text-warn">
                  ! Brakuje: {missingRoles.map((r) => lcFirst(DECISION_ROLE_LABEL[r].split(" (")[0])).join(", ")}
                </span>
              ) : undefined
            }
            action={
              salesWriter && (
                <FormDialog
                  title="Nowa osoba"
                  trigger="+ Osoba"
                  triggerSize="sm"
                  fields={[...contactFields(), { name: "clientId", type: "hidden" }]}
                  initial={{ clientId: client.id, decisionRole: "DECYDENT", newsletter: "BRAK", legalBasis: "UZASADNIONY_INTERES" }}
                  url="/api/contacts"
                  successMessage="Dodano"
                />
              )
            }
            padded={false}
          >
            {client.contacts.length === 0 ? (
              <p className="px-5 py-4 text-[13px] text-muted">Brak osób kontaktowych.</p>
            ) : (
              <ul className="divide-y divide-line">
                {client.contacts.map((c) => (
                  <li key={c.id} className={`flex flex-wrap items-start justify-between gap-3 px-5 py-3 ${c.isActive ? "" : "opacity-55"}`}>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] font-semibold">
                        {c.fullName}
                        {c.isPrimary && <span className="rounded-[2px] bg-accent px-1 text-[10.5px] font-semibold">główny</span>}
                        {!c.isActive && !c.anonymizedAt && <span className="text-[11px] font-normal text-muted">nieaktywny</span>}
                        {c.objectedAt && (
                          <Pill tone="crit" title={`Sprzeciw od ${formatDate(c.objectedAt)} — nie kontaktujemy się marketingowo`}>
                            ✕ sprzeciw
                          </Pill>
                        )}
                        {!c.anonymizedAt && !c.informedAt && c.createdAt.getTime() < informDeadline && (
                          <Pill tone="warn" title="Ponad 30 dni bez klauzuli informacyjnej (art. 14 RODO)">
                            ! brak klauzuli
                          </Pill>
                        )}
                      </p>
                      <p className="text-[12px] text-ink-soft">
                        {[c.position, labelOf(DECISION_ROLE_LABEL, c.decisionRole)].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-0.5 flex flex-wrap gap-x-3 text-[12px] text-muted">
                        {c.email && <a href={`mailto:${c.email}`} className="hover:underline">{c.email}</a>}
                        {c.phone && <span>{c.phone}</span>}
                        {c.linkedinUrl && (
                          <a href={c.linkedinUrl} target="_blank" rel="noreferrer" className="hover:underline">
                            LinkedIn ↗
                          </a>
                        )}
                        {!c.anonymizedAt && <span>Newsletter: {labelOf(NEWSLETTER_STATUS_LABEL, c.newsletter)}</span>}
                        {c.lastContactAt && <span>kontakt {formatDate(c.lastContactAt)}</span>}
                        {c.anonymizedAt && <span>dane usunięte {formatDate(c.anonymizedAt)}</span>}
                      </p>
                      {!c.anonymizedAt && (c.dataSource || c.informedAt) && (
                        <p className="mt-0.5 text-[11.5px] text-muted">
                          RODO:{" "}
                          {[
                            c.dataSource && `źródło — ${lcFirst(labelOf(DATA_SOURCE_LABEL, c.dataSource))}`,
                            c.informedAt && `klauzula ${formatDate(c.informedAt)}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                    {salesWriter && !c.anonymizedAt && (
                      <div className="flex flex-wrap gap-1">
                        <FormDialog
                          title="Edycja osoby"
                          trigger="Edytuj"
                          triggerVariant="ghost"
                          triggerSize="sm"
                          fields={contactFields()}
                          initial={{
                            fullName: c.fullName,
                            position: c.position ?? "",
                            decisionRole: c.decisionRole,
                            email: c.email ?? "",
                            phone: c.phone ?? "",
                            linkedinUrl: c.linkedinUrl ?? "",
                            isPrimary: c.isPrimary,
                            newsletter: c.newsletter,
                            newsletterConsentSource: c.newsletterConsentSource ?? "",
                            notes: c.notes ?? "",
                            legalBasis: c.legalBasis,
                            dataSource: c.dataSource ?? "",
                            informedAt: toDateInput(c.informedAt),
                            objected: !!c.objectedAt,
                          }}
                          url={`/api/contacts/${c.id}`}
                          method="PATCH"
                          successMessage="Zapisano"
                        />
                        <ActionButton
                          url={`/api/contacts/${c.id}`}
                          body={{ isActive: !c.isActive }}
                          variant="ghost"
                          confirm={c.isActive ? "Dezaktywować osobę? Historia kontaktów zostaje." : undefined}
                          success={c.isActive ? "Dezaktywowano" : "Przywrócono"}
                        >
                          {c.isActive ? "Dezaktywuj" : "Przywróć"}
                        </ActionButton>
                        {privacyAccess && (
                          <a
                            href={`/api/contacts/${c.id}/export`}
                            download
                            className="btn btn-ghost btn-sm"
                            title="Kopia danych osoby (art. 15 i 20 RODO) — plik JSON"
                          >
                            Eksport
                          </a>
                        )}
                        {canErase && (
                          <ActionButton
                            url={`/api/contacts/${c.id}/anonymize`}
                            method="POST"
                            variant="ghost"
                            confirm={`Usunąć dane osoby ${c.fullName}? Imię, kontakt i notatki zostaną trwale zastąpione znacznikami, a adres e-mail trafi na listę wykluczeń. Tej operacji nie można cofnąć.`}
                            success="Dane osoby usunięte"
                            title="Usunięcie danych (art. 17 RODO) — anonimizacja"
                          >
                            Usuń dane
                          </ActionButton>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Szanse" description={`${open.length} otwartych · ${client.opportunities.length - open.length} zamkniętych`} padded={false}>
            {client.opportunities.length === 0 ? (
              <p className="px-5 py-4 text-[13px] text-muted">Brak szans.</p>
            ) : (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Szansa</th>
                    <th>Ścieżka</th>
                    <th>Etap</th>
                    <th>Źródło</th>
                    {financial && <th className="num">Honorarium</th>}
                  </tr>
                </thead>
                <tbody>
                  {client.opportunities.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link href={`/pipeline/${o.id}`} className="font-semibold hover:underline">
                          {o.title}
                        </Link>
                        <span className="block text-[11.5px] text-muted">lead {formatDate(o.leadDate)}</span>
                      </td>
                      <td className="text-ink-soft">{o.path === "FORMALNA" ? "formalna" : "relacyjna"}</td>
                      <td>
                        {o.stage === "UMOWA" ? (
                          <Pill tone="good">✓ Umowa</Pill>
                        ) : o.stage === "PRZEGRANA" ? (
                          <Pill tone="crit">✕ Przegrana</Pill>
                        ) : o.stage === "REZYGNACJA" ? (
                          <Pill tone="neutral">– Rezygnacja</Pill>
                        ) : (
                          labelOf(STAGE_LABEL, o.stage)
                        )}
                      </td>
                      <td className="text-ink-soft">{labelOf(LEAD_SOURCE_LABEL, o.source)}</td>
                      {financial && <td className="num">{formatMoney(o.value, true)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card
            title="Zadania, spotkania i telefony"
            description={
              stats.archived ? (
                <Link href="/activities?sekcja=archiwum" className="hover:underline">
                  {stats.archived} w archiwum
                </Link>
              ) : undefined
            }
            action={
              <QuickAdd
                options={options}
                salesWriter={salesWriter}
                fixed={{ clientId: client.id }}
                initial={{ clientId: client.id, ownerId: user.id, date: dayKey(new Date()) }}
              />
            }
          >
            <ActivityList items={activities} options={options} salesWriter={salesWriter} empty="Brak aktywności z tą firmą." />
          </Card>

          <Card title="Notatki" description={notes.length ? `${notes.length}` : undefined}>
            {canNote && (
              <NoteComposer
                target={{ clientId: client.id }}
                placeholder={isClient ? "Notatka o kliencie — ustalenia, preferencje, ryzyka…" : "Notatka o leadzie — potrzeby, kto decyduje, co dalej…"}
              />
            )}
            {notes.length > 0 ? (
              <div className={`space-y-3 ${canNote ? "mt-4 border-t border-line pt-4" : ""}`}>
                {notes.map((n) => (
                  <NoteEntry key={n.id} note={n} />
                ))}
              </div>
            ) : (
              !canNote && <p className="text-[13px] text-muted">Brak notatek.</p>
            )}
          </Card>
        </div>

        <aside className="space-y-6">
          {toConvert && (
            <Card title="Wygrana umowa">
              <p className="text-[13px]">„{toConvert.title}” ma podpisaną umowę. Firma przejdzie do klientów po konwersji.</p>
              <Link href={`/pipeline/${toConvert.id}`} className="link mt-3 inline-block text-[12.5px] font-semibold">
                Konwertuj na klienta →
              </Link>
            </Card>
          )}

          <Card title="Profil">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Field label="Opiekun">{client.owner?.fullName ?? "—"}</Field>
              <Field label="Ostatni kontakt">{formatDate(client.lastContactAt)}</Field>
              <Field label="Miasto">{client.city ?? "—"}</Field>
              <Field label="Region">{client.region ?? "—"}</Field>
              {client.address && (
                <div className="col-span-2">
                  <Field label="Adres">{client.address}</Field>
                </div>
              )}
              {client.investmentsPerYear !== null && <Field label="Inwestycji rocznie">{client.investmentsPerYear}</Field>}
              <Field label="Lista docelowa">{client.onTargetList ? "✓ tak" : "nie"}</Field>
              {client.nip && <Field label="NIP">{client.nip}</Field>}
              {client.website && (
                <Field label="Strona">
                  <a href={client.website.startsWith("http") ? client.website : `https://${client.website}`} target="_blank" rel="noreferrer" className="link break-all">
                    {client.website.replace(/^https?:\/\//, "")}
                  </a>
                </Field>
              )}
            </dl>
            {client.notes && <p className="mt-3 whitespace-pre-line text-[13px]">{client.notes}</p>}
          </Card>

          {(isClient || client.handovers.length > 0) && (
            <Card
              title="Odbiory i referencje"
              action={
                salesWriter && (
                  <FormDialog
                    title="Nowy odbiór"
                    trigger="+ Odbiór"
                    triggerSize="sm"
                    fields={handoverFields(options)}
                    initial={{ clientId: client.id, referenceStatus: "DO_PROSBY", handoverDate: toDateInput(new Date()) }}
                    url="/api/handovers"
                    successMessage="Dodano"
                  />
                )
              }
            >
              {client.handovers.length === 0 ? (
                <p className="text-[13px] text-muted">Brak odbiorów.</p>
              ) : (
                <ul className="space-y-3">
                  {client.handovers.map((h) => (
                    <li key={h.id} className="text-[13px]">
                      <p className="font-semibold">{h.projectName}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                        {formatDate(h.handoverDate)}
                        <Pill tone={REF_TONE[h.referenceStatus as keyof typeof REF_TONE] ?? "outline"}>
                          {labelOf(REFERENCE_STATUS_LABEL, h.referenceStatus)}
                        </Pill>
                        {h.projectManager && <span>{h.projectManager.fullName}</span>}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/sources/rekomendacje" className="link mt-4 inline-block text-[12.5px]">
                Wszystkie odbiory →
              </Link>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
