import Link from "next/link";
import { notFound } from "next/navigation";
import { ActivityList } from "@/components/activities/ActivityList";
import { ContactStrip, QuickAdd } from "@/components/activities/ContactStrip";
import { NoteComposer, NoteEntry } from "@/components/notes/Notes";
import { CloseDialog } from "@/components/pipeline/CloseDialog";
import { GateCard } from "@/components/pipeline/GateCard";
import { ActionButton } from "@/components/ui/ActionButton";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, Field, PageHeader, Pill, SegmentTag } from "@/components/ui/primitives";
import {
  ANNOUNCEMENT_SOURCE_LABEL,
  CLIENT_STATUS_LABEL,
  DECISION_ROLE_LABEL,
  LEAD_SOURCE_LABEL,
  LOSS_FACTOR_LABEL,
  PATH_LABEL,
  PROCEDURE_LABEL,
  PROJECT_TYPE_LABEL,
  SEGMENT_LABEL,
  STAGE_HINT,
  STAGE_LABEL,
  WIN_FACTOR_LABEL,
  gateDecision,
  isTerminalStage,
  labelOf,
  orgHref,
  stageProbability,
  stagesForPath,
  type SalesPath,
  type Stage,
} from "@/lib/domain";
import { dayKey, daysUntil, formatDate, formatDateTime, formatMoney, formatNumber, toDateInput } from "@/lib/format";
import { opportunityFields, personCreateFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canDecideBoard, canSeeFinancials, canWriteSales } from "@/lib/rbac";
import { canEditOpportunity } from "@/server/access";
import { contactStats } from "@/server/activityStats";
import { activitySelect, toActivityItem } from "@/server/activityView";
import { formOptions } from "@/server/options";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

const RESULT = {
  UMOWA: { tone: "good", icon: "✓", label: "Umowa" },
  PRZEGRANA: { tone: "crit", icon: "✕", label: "Przegrana" },
  REZYGNACJA: { tone: "neutral", icon: "–", label: "Rezygnacja" },
} as const;

export default async function OpportunityPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule("pipeline");
  const { id } = await params;
  const now = new Date();

  const [opp, options] = await Promise.all([
    prisma.opportunity.findUnique({
      where: { id },
      include: {
        client: { select: { id: true, name: true, segment: true, status: true } },
        people: {
          orderBy: { createdAt: "asc" },
          select: {
            contact: {
              select: {
                id: true,
                fullName: true,
                position: true,
                decisionRole: true,
                email: true,
                phone: true,
                isActive: true,
                anonymizedAt: true,
                clientId: true,
                client: { select: { name: true } },
              },
            },
          },
        },
        owner: { select: { fullName: true } },
        teamLead: { select: { fullName: true } },
        referralPartner: { select: { fullName: true, company: true } },
        event: { select: { name: true } },
        gate: {
          include: { assessedBy: { select: { fullName: true } }, boardDecidedBy: { select: { fullName: true } } },
        },
        stageChanges: { orderBy: { changedAt: "desc" }, include: { changedBy: { select: { fullName: true } } } },
        activities: {
          where: { archivedAt: null },
          orderBy: [{ completedAt: { sort: "asc", nulls: "first" } }, { dueAt: "asc" }],
          select: activitySelect,
        },
        outreach: { select: { id: true, invitedAt: true } },
        convertedBy: { select: { fullName: true } },
        noteThread: {
          orderBy: { createdAt: "desc" },
          select: { id: true, body: true, createdAt: true, authorId: true, author: { select: { fullName: true } } },
        },
      },
    }),
    formOptions(),
  ]);
  if (!opp) notFound();
  // Do powiązania: aktywne osoby — najpierw z firmy leada, potem z innych firm (np. doradca inwestora).
  const linkedIds = new Set(opp.people.map((p) => p.contact.id));
  const linkable = (
    await prisma.contact.findMany({
      where: { isActive: true, anonymizedAt: null, id: { notIn: [...linkedIds] } },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, clientId: true, client: { select: { name: true } } },
    })
  )
    .sort((a, b) => Number(b.clientId === opp.clientId) - Number(a.clientId === opp.clientId))
    .map((c) => ({ value: c.id, label: `${c.fullName} · ${c.client.name}` }));
  const people = opp.people
    .map((p) => p.contact)
    .sort((a, b) => Number(b.id === opp.contactId) - Number(a.id === opp.contactId));

  const path = opp.path as SalesPath;
  const financial = canSeeFinancials(user.role);
  const canEdit = canEditOpportunity(user, opp);
  const salesWriter = canWriteSales(user.role);
  const closed = isTerminalStage(opp.stage);
  const stages = stagesForPath(path) as readonly string[];
  const idx = stages.indexOf(opp.stage);
  const prev = idx > 0 ? stages[idx - 1] : null;
  const next = idx >= 0 && idx < stages.length - 1 ? stages[idx + 1] : null;
  const decision = gateDecision(opp.gate);
  const deadline = daysUntil(opp.submissionDeadline, now);

  const editInitial = {
    title: opp.title,
    source: opp.source,
    leadDate: toDateInput(opp.leadDate),
    referralPartnerId: opp.referralPartnerId ?? "",
    eventId: opp.eventId ?? "",
    sourceDetail: opp.sourceDetail ?? "",
    ownerId: opp.ownerId ?? "",
    teamLeadId: opp.teamLeadId ?? "",
    projectType: opp.projectType ?? "",
    location: opp.location ?? "",
    plotArea: opp.plotArea === null ? "" : String(opp.plotArea),
    expectedCloseDate: toDateInput(opp.expectedCloseDate),
    ...(financial
      ? {
          value: opp.value === null ? "" : String(opp.value),
          investorBudget: opp.investorBudget === null ? "" : String(opp.investorBudget),
        }
      : {}),
    needs: opp.needs ?? "",
    procedure: opp.procedure ?? "",
    announcementSource: opp.announcementSource ?? "",
    submissionDeadline: toDateInput(opp.submissionDeadline),
    announcementUrl: opp.announcementUrl ?? "",
    conditions: opp.conditions ?? "",
    notes: opp.notes ?? "",
  };

  const activities = opp.activities.map((a) => toActivityItem(a, user, now));
  const stats = await contactStats({ opportunityId: opp.id }, now);
  const inStageSince = opp.stageChanges[0]?.changedAt ?? opp.createdAt;
  const inStageDays = Math.max(0, -(daysUntil(inStageSince, now) ?? 0));
  const notes = opp.noteThread.map((n) => ({
    id: n.id,
    body: n.body,
    author: n.author?.fullName ?? "—",
    at: formatDateTime(n.createdAt),
    canEdit: n.authorId === user.id || salesWriter,
  }));
  const clientContacts = options.contacts.filter((c) => c.parent === opp.clientId);
  // Lead to jeszcze nie klient: firma jest klientem dopiero po konwersji (albo z wcześniejszej umowy).
  const alreadyClient = opp.client.status === "KLIENT";

  return (
    <>
      <PageHeader
        eyebrow={`${PATH_LABEL[path]} · ${labelOf(LEAD_SOURCE_LABEL, opp.source)}`}
        title={opp.title}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <SegmentTag segment={opp.client.segment} title={labelOf(SEGMENT_LABEL, opp.client.segment)} />
            <Link href={orgHref(opp.client.id, opp.client.status)} className="link font-semibold">
              {opp.client.name}
            </Link>
            <span className="text-muted">
              · {alreadyClient ? "klient" : `lead · ${labelOf(CLIENT_STATUS_LABEL, opp.client.status).toLowerCase()}`}
            </span>
          </span>
        }
        actions={
          canEdit && (
            <>
              <FormDialog
                title="Edycja leada"
                trigger="Edytuj"
                triggerVariant="secondary"
                fields={opportunityFields(options, { financial, path })}
                initial={editInitial}
                url={`/api/opportunities/${opp.id}`}
                method="PATCH"
                successMessage="Zapisano"
              />
              {!closed && (
                <CloseDialog
                  opportunityId={opp.id}
                  financial={financial}
                  gateGo={decision === "GO"}
                  suggested={decision === "NO_GO" ? "REZYGNACJA" : undefined}
                  value={financial ? opp.value : null}
                />
              )}
            </>
          )
        }
      />

      {/* Etapy ścieżki */}
      <section className="mb-6 rounded-[3px] border border-line bg-surface p-4">
        <ol className="grid gap-2 sm:grid-flow-col sm:auto-cols-fr">
          {stages.map((s, i) => {
            const current = s === opp.stage;
            const past = closed || (idx >= 0 && i < idx);
            return (
              <li
                key={s}
                title={STAGE_HINT[s as Stage]}
                className={`rounded-[2px] border px-3 py-2 ${
                  current ? "border-ink bg-ink text-white" : past ? "border-ink bg-surface" : "border-line bg-surface-3 text-muted"
                }`}
              >
                <p className={`text-[10.5px] font-semibold uppercase tracking-[0.08em] ${current ? "text-accent" : ""}`}>
                  {i + 1}
                  {s === "GO_NO_GO" ? " · bramka" : ""}
                </p>
                <p className="text-[13px] font-semibold leading-tight">{STAGE_LABEL[s as Stage]}</p>
              </li>
            );
          })}
        </ol>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          {closed ? (
            <p className="flex flex-wrap items-center gap-2 text-[13px]">
              <Pill tone={RESULT[opp.stage as keyof typeof RESULT].tone}>
                <span aria-hidden="true">{RESULT[opp.stage as keyof typeof RESULT].icon}</span>
                {RESULT[opp.stage as keyof typeof RESULT].label}
              </Pill>
              zamknięta {formatDate(opp.closedAt)}
            </p>
          ) : (
            // Na etapie bramki progi pokazuje karta go/no-go obok — tu bez powtórki.
            <p className="text-[12.5px] text-ink-soft">{opp.stage === "GO_NO_GO" ? null : STAGE_HINT[opp.stage as Stage]}</p>
          )}
          {canEdit && !closed && (
            <div className="flex gap-2">
              {prev && (
                <ActionButton url={`/api/opportunities/${opp.id}/stage`} method="POST" body={{ stage: prev }} variant="ghost">
                  ← {STAGE_LABEL[prev as Stage]}
                </ActionButton>
              )}
              {next && (
                <ActionButton url={`/api/opportunities/${opp.id}/stage`} method="POST" body={{ stage: next }} success="Etap zmieniony">
                  {STAGE_LABEL[next as Stage]} →
                </ActionButton>
              )}
            </div>
          )}
        </div>
      </section>

      <ContactStrip
        stats={stats}
        extra={
          closed
            ? { label: "Zamknięta", value: formatDate(opp.closedAt), hint: labelOf(STAGE_LABEL, opp.stage) }
            : { label: "W etapie", value: `${inStageDays} dni`, hint: STAGE_LABEL[opp.stage as Stage] }
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-6">
          {closed && (opp.winFactors.length > 0 || opp.lossFactors.length > 0 || opp.decisionNote) && (
            <Card title={opp.stage === "UMOWA" ? "Dlaczego wygraliśmy" : "Wnioski z zamknięcia"}>
              {(opp.winFactors.length > 0 || opp.lossFactors.length > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {opp.winFactors.map((f) => (
                    <Pill key={f} tone="good">
                      ✓ {labelOf(WIN_FACTOR_LABEL, f)}
                    </Pill>
                  ))}
                  {opp.lossFactors.map((f) => (
                    <Pill key={f} tone="crit">
                      ✕ {labelOf(LOSS_FACTOR_LABEL, f)}
                    </Pill>
                  ))}
                </div>
              )}
              {opp.decisionNote && <p className="mt-3 whitespace-pre-line text-[13.5px]">{opp.decisionNote}</p>}
              {opp.stage === "UMOWA" && (
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
                  {(
                    [
                      ["hasAdvance", "Zaliczka"],
                      ["hasStagedPayments", "Płatności etapowe"],
                      ["projectCardDone", "Karta Projektu"],
                    ] as const
                  ).map(([k, label]) => (
                    <li key={k} className="flex items-center gap-2">
                      <span className={`font-bold ${opp[k] ? "text-good" : "text-crit"}`}>{opp[k] ? "✓" : "✕"}</span>
                      {label}
                      {canEdit && !opp[k] && (
                        <ActionButton url={`/api/opportunities/${opp.id}`} body={{ [k]: true }} variant="ghost" success="Zapisano">
                          oznacz
                        </ActionButton>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card title="Szczegóły">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* Tylko wypełnione pola — puste uzupełnia się przyciskiem „Edytuj”. */}
              <Field label="Prowadzi">{opp.owner?.fullName ?? "—"}</Field>
              {opp.teamLead && <Field label="Szef zespołu">{opp.teamLead.fullName}</Field>}
              <Field label="Data leada">{formatDate(opp.leadDate)}</Field>
              {opp.projectType && <Field label="Typologia">{labelOf(PROJECT_TYPE_LABEL, opp.projectType)}</Field>}
              {(opp.location || opp.plotArea) && (
                <Field label="Lokalizacja">
                  {opp.location ?? "—"}
                  {opp.plotArea ? <span className="block text-[12px] text-muted">{formatNumber(opp.plotArea)} m² działki</span> : null}
                </Field>
              )}
              {financial && opp.value !== null && (
                <Field label="Honorarium netto">
                  {formatMoney(opp.value)}
                  {!closed && (
                    <span className="block text-[12px] text-muted">
                      ważone etapem {formatMoney(opp.value * stageProbability(opp.stage), true)} · {Math.round(stageProbability(opp.stage) * 100)}%
                    </span>
                  )}
                </Field>
              )}
              {financial && opp.investorBudget !== null && <Field label="Budżet inwestycji">{formatMoney(opp.investorBudget)}</Field>}
              {opp.expectedCloseDate && <Field label="Spodziewana decyzja">{formatDate(opp.expectedCloseDate)}</Field>}
              {opp.sourceDetail && <Field label="Szczegóły źródła">{opp.sourceDetail}</Field>}
              {opp.event && <Field label="Wydarzenie">{opp.event.name}</Field>}
              {opp.outreach && (
                <Field label="Outreach">
                  <Link href="/sources/outreach" className="link">
                    Sekwencja od {formatDate(opp.outreach.invitedAt)}
                  </Link>
                </Field>
              )}
            </dl>
            {opp.needs && (
              <div className="mt-5 border-t border-line pt-4">
                <p className="eyebrow">Potrzeby, program, terminy</p>
                <p className="mt-1.5 whitespace-pre-line text-[13.5px]">{opp.needs}</p>
              </div>
            )}
            {path === "FORMALNA" && (
              <div className="mt-5 border-t border-line pt-4">
                <p className="eyebrow mb-3">Konkurs / przetarg</p>
                <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
                  <Field label="Tryb">{labelOf(PROCEDURE_LABEL, opp.procedure)}</Field>
                  <Field label="Ogłoszenie">
                    {opp.announcementUrl ? (
                      <a href={opp.announcementUrl} target="_blank" rel="noreferrer" className="link">
                        {labelOf(ANNOUNCEMENT_SOURCE_LABEL, opp.announcementSource)} ↗
                      </a>
                    ) : (
                      labelOf(ANNOUNCEMENT_SOURCE_LABEL, opp.announcementSource)
                    )}
                  </Field>
                  <Field label="Termin złożenia">
                    {formatDate(opp.submissionDeadline)}
                    {deadline !== null && !closed && (
                      <span className={`block text-[12px] ${deadline <= 7 ? "font-semibold text-crit" : "text-muted"}`}>
                        {deadline >= 0 ? `za ${deadline} dni` : "termin minął"}
                      </span>
                    )}
                  </Field>
                </dl>
                {opp.conditions && <p className="mt-3 whitespace-pre-line text-[13.5px]">{opp.conditions}</p>}
              </div>
            )}
            {opp.notes && (
              <div className="mt-5 border-t border-line pt-4">
                <p className="eyebrow">Notatki</p>
                <p className="mt-1.5 whitespace-pre-line text-[13.5px]">{opp.notes}</p>
              </div>
            )}
          </Card>

          <Card
            title="Osoby"
            action={
              canEdit && (
                <div className="flex flex-wrap gap-2">
                  <FormDialog
                    title="Powiąż osobę z leadem"
                    trigger="Powiąż osobę"
                    triggerVariant="secondary"
                    triggerSize="sm"
                    fields={[{ name: "contactId", label: "Osoba", type: "select", options: linkable, required: true }]}
                    initial={{}}
                    url={`/api/opportunities/${opp.id}/people`}
                    submitLabel="Powiąż"
                    successMessage="Powiązano"
                  />
                  {salesWriter && (
                    <FormDialog
                      title={`Nowa osoba · ${opp.client.name}`}
                      trigger="+ Nowa osoba"
                      triggerSize="sm"
                      fields={[...personCreateFields({ companyFixed: true }), { name: "opportunityId", type: "hidden" }]}
                      initial={{ opportunityId: opp.id, decisionRole: "DECYDENT" }}
                      url="/api/contacts"
                      submitLabel="Dodaj osobę"
                      successMessage="Osoba dodana i powiązana z leadem"
                    />
                  )}
                </div>
              )
            }
            padded={false}
          >
            {people.length === 0 ? (
              <p className="px-5 py-4 text-[13px] text-muted">Brak osób.</p>
            ) : (
              <ul className="divide-y divide-line">
                {people.map((c) => {
                  const primary = c.id === opp.contactId;
                  const otherCompany = c.clientId !== opp.clientId;
                  return (
                    <li key={c.id} className={`flex flex-wrap items-start justify-between gap-3 px-5 py-3 ${c.isActive ? "" : "opacity-55"}`}>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-x-2 text-[13.5px] font-semibold">
                          <Link href={`/contacts/${c.id}`} className="hover:underline">
                            {c.fullName}
                          </Link>
                          {primary && <span className="rounded-[2px] bg-accent px-1 text-[10.5px] font-semibold">główna</span>}
                        </p>
                        <p className="text-[12px] text-ink-soft">
                          {[c.position, labelOf(DECISION_ROLE_LABEL, c.decisionRole).split(" (")[0], otherCompany && c.client.name].filter(Boolean).join(" · ")}
                        </p>
                        {(c.email || c.phone) && (
                          <p className="mt-0.5 flex flex-wrap gap-x-3 text-[12px] text-muted">
                            {c.email && <a href={`mailto:${c.email}`} className="hover:underline">{c.email}</a>}
                            {c.phone && <span>{c.phone}</span>}
                          </p>
                        )}
                      </div>
                      {canEdit && (
                        <div className="flex flex-wrap gap-1">
                          {!primary && !otherCompany && !c.anonymizedAt && (
                            <ActionButton
                              url={`/api/opportunities/${opp.id}/people`}
                              method="POST"
                              body={{ contactId: c.id, primary: true }}
                              variant="ghost"
                              success="Ustawiono osobę główną"
                            >
                              Ustaw jako główną
                            </ActionButton>
                          )}
                          <ActionButton
                            url={`/api/opportunities/${opp.id}/people/${c.id}`}
                            method="DELETE"
                            variant="ghost"
                            confirm={`Odłączyć ${c.fullName} od tego leada? Osoba zostaje w bazie.`}
                            success="Odłączono"
                          >
                            Odłącz
                          </ActionButton>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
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
              canEdit && (
                <QuickAdd
                  options={options}
                  salesWriter={salesWriter}
                  fixed={{ opportunityId: opp.id, clientId: opp.clientId }}
                  initial={{ opportunityId: opp.id, clientId: opp.clientId, ownerId: user.id, contactId: opp.contactId ?? "", date: dayKey(now) }}
                />
              )
            }
          >
            <ActivityList items={activities} options={options} salesWriter={salesWriter} showContext={false} empty="Brak aktywności — zaplanuj następny krok." />
          </Card>

          <Card title="Notatki" description={notes.length ? `${notes.length}` : undefined}>
            {canEdit && <NoteComposer target={{ opportunityId: opp.id }} placeholder="Notatka do leada — ustalenia, ryzyka, co dalej…" />}
            {notes.length > 0 ? (
              <div className={`space-y-3 ${canEdit ? "mt-4 border-t border-line pt-4" : ""}`}>
                {notes.map((n) => (
                  <NoteEntry key={n.id} note={n} />
                ))}
              </div>
            ) : (
              !canEdit && <p className="text-[13px] text-muted">Brak notatek.</p>
            )}
          </Card>

          <Card title="Historia etapów">
            <ol className="space-y-2 text-[13px]">
              {opp.stageChanges.map((c) => (
                <li key={c.id} className="flex flex-wrap gap-x-2">
                  <span className="w-[150px] shrink-0 tabular-nums text-muted">{formatDateTime(c.changedAt)}</span>
                  <span>
                    {c.fromStage ? `${labelOf(STAGE_LABEL, c.fromStage)} → ` : "Utworzona: "}
                    <strong>{labelOf(STAGE_LABEL, c.toStage)}</strong>
                    {c.changedBy && <span className="text-muted"> · {c.changedBy.fullName}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <aside className="space-y-6">
          {opp.stage === "UMOWA" && (
            <Card title={alreadyClient && !opp.convertedAt ? "Przekazanie do realizacji" : "Konwersja na klienta"}>
              {opp.convertedAt ? (
                <p className="flex items-start gap-2 text-[13px]">
                  <span className="font-bold text-good" aria-hidden="true">
                    ✓
                  </span>
                  <span>
                    Klient od {formatDate(opp.convertedAt)}
                    {opp.convertedBy ? ` · ${opp.convertedBy.fullName}` : ""}.{" "}
                    <Link href={orgHref(opp.client.id, opp.client.status)} className="link font-semibold">
                      Karta klienta →
                    </Link>
                  </span>
                </p>
              ) : (
                <>
                  <p className="text-[13px] text-ink-soft">
                    {alreadyClient
                      ? "Firma jest już klientem — nowa umowa. Opiekun, osoba główna i zadania startowe: spotkanie startowe"
                      : "Lead staje się klientem dopiero teraz: status „Klient”, opiekun, osoba główna i zadania startowe: spotkanie startowe"}
                    {opp.hasAdvance ? ", faktura zaliczkowa" : ""}
                    {opp.projectCardDone ? "" : ", Karta Projektu"} i harmonogram płatności do budżetu.
                  </p>
                  {canEdit && (
                    <div className="mt-3">
                      <FormDialog
                        title={alreadyClient ? "Przekazanie do realizacji" : "Konwersja na klienta"}
                        trigger={alreadyClient ? "Przekaż do realizacji" : "Konwertuj na klienta"}
                        fields={[
                          { name: "ownerId", label: "Opiekun klienta", type: "select", options: options.users, required: true },
                          { name: "contactId", label: "Osoba główna", type: "select", options: clientContacts, emptyLabel: "— bez zmian —" },
                          { name: "startDate", label: "Start współpracy", type: "date", half: true },
                          { name: "starterTasks", label: "Utwórz zadania startowe", type: "checkbox", half: true },
                        ]}
                        initial={{
                          ownerId: opp.ownerId ?? user.id,
                          contactId: opp.contactId ?? "",
                          startDate: dayKey(now),
                          starterTasks: true,
                        }}
                        url={`/api/opportunities/${opp.id}/convert`}
                        redirectTo="/clients/{id}"
                        submitLabel={alreadyClient ? "Przekaż" : "Konwertuj"}
                        successMessage={alreadyClient ? "Przekazano do realizacji" : "Lead jest klientem"}
                      />
                    </div>
                  )}
                </>
              )}
            </Card>
          )}

          <Card
            title="Karta go/no-go"
            description="Konkurs: w 3 dni od ogłoszenia · zapytanie: po rozmowie wstępnej"
          >
            <GateCard
              opportunityId={opp.id}
              canEdit={canEdit}
              canBoard={canDecideBoard(user.role)}
              closed={closed}
              card={
                opp.gate
                  ? {
                      scores: (opp.gate.scores ?? {}) as Record<string, number>,
                      notes: opp.gate.notes,
                      assessedAt: opp.gate.assessedAt.toISOString(),
                      assessedBy: opp.gate.assessedBy?.fullName ?? null,
                      boardDecision: opp.gate.boardDecision,
                      boardNote: opp.gate.boardNote,
                      boardDecidedBy: opp.gate.boardDecidedBy?.fullName ?? null,
                      boardDecidedAt: opp.gate.boardDecidedAt?.toISOString() ?? null,
                    }
                  : null
              }
              dateLabel={{
                assessed: opp.gate ? formatDateTime(opp.gate.assessedAt) : null,
                board: opp.gate?.boardDecidedAt ? formatDate(opp.gate.boardDecidedAt) : null,
              }}
            />
          </Card>

          {opp.source === "REKOMENDACJE" && (
            <Card title="Polecenie" description="Podziękowanie i informacja zwrotna dla polecającego niezależnie od wyniku">
              <p className="text-[13.5px]">
                {opp.referralPartner ? (
                  <>
                    <strong>{opp.referralPartner.fullName}</strong>
                    {opp.referralPartner.company && <span className="text-muted"> · {opp.referralPartner.company}</span>}
                  </>
                ) : (
                  <span className="text-muted">Nie wskazano partnera polecającego</span>
                )}
              </p>
              <ul className="mt-3 space-y-2 text-[13px]">
                <li className="flex items-center justify-between gap-2">
                  <span>
                    <span className={`mr-1.5 font-bold ${opp.referralThankedAt ? "text-good" : "text-warn"}`}>
                      {opp.referralThankedAt ? "✓" : "!"}
                    </span>
                    Podziękowanie {opp.referralThankedAt ? formatDate(opp.referralThankedAt) : "— do zrobienia"}
                  </span>
                  {canEdit && !opp.referralThankedAt && (
                    <ActionButton url={`/api/opportunities/${opp.id}`} body={{ referralThanked: true }} success="Zapisano">
                      Podziękowano
                    </ActionButton>
                  )}
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span>
                    <span className={`mr-1.5 font-bold ${opp.referralFeedbackAt ? "text-good" : closed ? "text-warn" : "text-muted"}`}>
                      {opp.referralFeedbackAt ? "✓" : closed ? "!" : "–"}
                    </span>
                    Informacja o wyniku {opp.referralFeedbackAt ? formatDate(opp.referralFeedbackAt) : closed ? "— do zrobienia" : "— po zamknięciu"}
                  </span>
                  {canEdit && closed && !opp.referralFeedbackAt && (
                    <ActionButton url={`/api/opportunities/${opp.id}`} body={{ referralFeedback: true }} success="Zapisano">
                      Przekazano
                    </ActionButton>
                  )}
                </li>
              </ul>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
