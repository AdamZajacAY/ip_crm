import Link from "next/link";
import { notFound } from "next/navigation";
import { ActivityList } from "@/components/activities/ActivityList";
import { QuickAdd } from "@/components/activities/ContactStrip";
import { PersonActions } from "@/components/people/PersonActions";
import { ActionButton } from "@/components/ui/ActionButton";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, Field, PageHeader, Pill } from "@/components/ui/primitives";
import {
  CONSENT_SOURCE_LABEL,
  DATA_SOURCE_LABEL,
  DECISION_ROLE_LABEL,
  LEGAL_BASIS_LABEL,
  NEWSLETTER_STATUS_LABEL,
  STAGE_LABEL,
  isTerminalStage,
  labelOf,
  orgHref,
} from "@/lib/domain";
import { dayKey, formatDate } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { canErasePersonalData, canRead, canWriteSales } from "@/lib/rbac";
import { canEditOpportunity } from "@/server/access";
import { activitySelect, toActivityItem } from "@/server/activityView";
import { formOptions } from "@/server/options";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

/** Karta osoby: firma, leady, w które jest zaangażowana, kontakty z nią i dane (RODO). */
export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule("clients");
  const { id } = await params;
  const now = new Date();

  const [c, options] = await Promise.all([
    prisma.contact.findUnique({
      where: { id },
      include: {
        client: { select: { id: true, name: true, status: true } },
        leadLinks: {
          orderBy: { createdAt: "desc" },
          select: {
            opportunity: {
              select: {
                id: true,
                title: true,
                stage: true,
                clientId: true,
                contactId: true,
                ownerId: true,
                teamLeadId: true,
                client: { select: { name: true } },
              },
            },
          },
        },
        activities: {
          where: { archivedAt: null },
          orderBy: [{ completedAt: { sort: "asc", nulls: "first" } }, { dueAt: "desc" }],
          take: 40,
          select: activitySelect,
        },
      },
    }),
    formOptions(),
  ]);
  if (!c) notFound();

  const salesWriter = canWriteSales(user.role);
  const anonymized = !!c.anonymizedAt;
  const leads = c.leadLinks
    .map((l) => l.opportunity)
    .sort((a, b) => Number(isTerminalStage(a.stage)) - Number(isTerminalStage(b.stage)));
  const linked = new Set(leads.map((o) => o.id));
  // Do powiązania: otwarte leady, które użytkownik może zmieniać — najpierw z firmy tej osoby.
  const linkable = anonymized
    ? []
    : (
        await prisma.opportunity.findMany({
          where: { stage: { notIn: ["UMOWA", "PRZEGRANA", "REZYGNACJA"] }, id: { notIn: [...linked] } },
          orderBy: { title: "asc" },
          select: { id: true, title: true, clientId: true, ownerId: true, teamLeadId: true, client: { select: { name: true } } },
        })
      )
        .filter((o) => canEditOpportunity(user, o))
        .sort((a, b) => Number(b.clientId === c.clientId) - Number(a.clientId === c.clientId))
        .map((o) => ({ value: o.id, label: `${o.title} · ${o.client.name}` }));
  const activities = c.activities.map((a) => toActivityItem(a, user, now));
  const role = labelOf(DECISION_ROLE_LABEL, c.decisionRole).split(" (")[0];

  return (
    <>
      <PageHeader
        eyebrow={anonymized ? "Osoba · dane usunięte" : `Osoba · ${role}`}
        title={c.fullName}
        description={
          <span className="inline-flex flex-wrap items-center gap-x-2">
            {c.position && <span>{c.position} ·</span>}
            <Link href={orgHref(c.client.id, c.client.status)} className="link font-semibold">
              {c.client.name}
            </Link>
            <span className="text-muted">· {c.client.status === "KLIENT" ? "klient" : "lead"}</span>
            {!c.isActive && !anonymized && <span className="text-muted">· nieaktywna</span>}
          </span>
        }
        actions={
          salesWriter &&
          !anonymized && (
            <PersonActions
              person={c}
              privacyAccess={canRead(user.role, "privacy")}
              canErase={canErasePersonalData(user.role)}
              companies={options.clients}
              variant="secondary"
            />
          )
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Card
            title="Leady"
            action={
              linkable.length > 0 && (
                <FormDialog
                  title={`Powiąż z leadem · ${c.fullName}`}
                  trigger="Powiąż z leadem"
                  triggerVariant="secondary"
                  triggerSize="sm"
                  fields={[{ name: "opportunityId", label: "Lead", type: "select", options: linkable, required: true }]}
                  initial={{}}
                  url={`/api/contacts/${c.id}/leads`}
                  submitLabel="Powiąż"
                  successMessage="Powiązano"
                />
              )
            }
            padded={false}
          >
            {leads.length === 0 ? (
              <p className="px-5 py-4 text-[13px] text-muted">Brak leadów.</p>
            ) : (
              <ul className="divide-y divide-line">
                {leads.map((o) => {
                  const primary = o.contactId === c.id;
                  const sameCompany = o.clientId === c.clientId;
                  const canEdit = canEditOpportunity(user, o);
                  return (
                    <li key={o.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-x-2 text-[13.5px] font-semibold">
                          <Link href={`/pipeline/${o.id}`} className="hover:underline">
                            {o.title}
                          </Link>
                          {primary && <span className="rounded-[2px] bg-accent px-1 text-[10.5px] font-semibold">osoba główna</span>}
                        </p>
                        <p className="text-[12px] text-ink-soft">
                          {[labelOf(STAGE_LABEL, o.stage), !sameCompany && o.client.name].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      {canEdit && !anonymized && (
                        <div className="flex flex-wrap gap-1">
                          {!primary && sameCompany && !isTerminalStage(o.stage) && (
                            <ActionButton
                              url={`/api/opportunities/${o.id}/people`}
                              method="POST"
                              body={{ contactId: c.id, primary: true }}
                              variant="ghost"
                              success="Ustawiono osobę główną"
                            >
                              Ustaw jako główną
                            </ActionButton>
                          )}
                          <ActionButton
                            url={`/api/opportunities/${o.id}/people/${c.id}`}
                            method="DELETE"
                            variant="ghost"
                            confirm={`Odłączyć tę osobę od leada „${o.title}”?`}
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
            action={
              !anonymized && (
                <QuickAdd
                  options={options}
                  salesWriter={salesWriter}
                  fixed={{ clientId: c.clientId, contactId: c.id }}
                  initial={{ clientId: c.clientId, contactId: c.id, ownerId: user.id, date: dayKey(now) }}
                />
              )
            }
          >
            <ActivityList items={activities} options={options} salesWriter={salesWriter} empty="Brak aktywności z tą osobą." />
          </Card>
        </div>

        <aside className="space-y-6">
          <Card title="Kontakt">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div className="col-span-2">
                <Field label="E-mail">
                  {c.email ? (
                    <a href={`mailto:${c.email}`} className="link break-all">
                      {c.email}
                    </a>
                  ) : (
                    "—"
                  )}
                </Field>
              </div>
              <Field label="Telefon">{c.phone ?? "—"}</Field>
              <Field label="Ostatni kontakt">{formatDate(c.lastContactAt)}</Field>
              {c.linkedinUrl && (
                <Field label="LinkedIn">
                  <a href={c.linkedinUrl} target="_blank" rel="noreferrer" className="link">
                    Profil ↗
                  </a>
                </Field>
              )}
              <Field label="Newsletter">
                {labelOf(NEWSLETTER_STATUS_LABEL, c.newsletter)}
                {c.newsletterConsentSource && (
                  <span className="block text-[12px] text-muted">{labelOf(CONSENT_SOURCE_LABEL, c.newsletterConsentSource)}</span>
                )}
              </Field>
            </dl>
            {c.notes && <p className="mt-4 whitespace-pre-line border-t border-line pt-3 text-[13px]">{c.notes}</p>}
          </Card>

          <Card title="Ochrona danych">
            {anonymized ? (
              <p className="text-[13px] text-muted">Dane usunięte {formatDate(c.anonymizedAt)} (art. 17 RODO).</p>
            ) : (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
                <Field label="Skąd mamy dane">{labelOf(DATA_SOURCE_LABEL, c.dataSource)}</Field>
                <Field label="Klauzula">{c.informedAt ? formatDate(c.informedAt) : <Pill tone="warn">! brak</Pill>}</Field>
                <Field label="Podstawa">{labelOf(LEGAL_BASIS_LABEL, c.legalBasis)}</Field>
                {c.objectedAt && (
                  <Field label="Sprzeciw">
                    <Pill tone="crit">✕ od {formatDate(c.objectedAt)}</Pill>
                  </Field>
                )}
              </dl>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}
