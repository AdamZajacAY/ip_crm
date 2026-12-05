import Link from "next/link";
import { SourcesNav } from "@/components/SourcesNav";
import { ActionButton } from "@/components/ui/ActionButton";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, KpiTile, PageHeader, Pill } from "@/components/ui/primitives";
import { PARTNER_TYPE_LABEL, REFERENCE_STATUS_LABEL, STAGE_LABEL, isTerminalStage, labelOf } from "@/lib/domain";
import { addDays, formatDate, quarterOf, toDateInput } from "@/lib/format";
import { activityFields, handoverFields, partnerFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canErasePersonalData, canRead, canWriteSales } from "@/lib/rbac";
import { canEditHandover } from "@/server/access";
import { formOptions } from "@/server/options";
import { computeKpis } from "@/server/services/metrics";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

const REF_TONE = { DO_PROSBY: "warn", POPROSZONO: "neutral", OTRZYMANO: "good", ODMOWA: "outline" } as const;

export default async function ReferralsPage() {
  const user = await requireModule("sources");
  const now = new Date();
  const quarter = quarterOf(now);
  const salesWriter = canWriteSales(user.role);
  const privacyAccess = canRead(user.role, "privacy");
  const canErase = canErasePersonalData(user.role);

  const [kpis, partners, handovers, referrals, options] = await Promise.all([
    computeKpis(now),
    prisma.referralPartner.findMany({
      orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
      include: {
        owner: { select: { fullName: true } },
        _count: { select: { referrals: true } },
        activities: {
          where: { completedAt: { not: null }, dueAt: { gte: quarter.start, lt: quarter.end } },
          select: { id: true },
          take: 1,
        },
      },
    }),
    prisma.handover.findMany({
      orderBy: { handoverDate: "desc" },
      take: 60,
      include: { client: { select: { id: true, name: true } }, projectManager: { select: { fullName: true } } },
    }),
    prisma.opportunity.findMany({
      where: { source: "REKOMENDACJE", leadDate: { gte: addDays(now, -365) } },
      orderBy: { leadDate: "desc" },
      select: {
        id: true,
        title: true,
        stage: true,
        leadDate: true,
        referralThankedAt: true,
        referralFeedbackAt: true,
        client: { select: { name: true } },
        referralPartner: { select: { fullName: true } },
      },
    }),
    formOptions(),
  ]);

  const activePartners = partners.filter((p) => p.isActive);
  const noContact = activePartners.filter((p) => p.activities.length === 0).length;

  return (
    <>
      <PageHeader
        eyebrow="Źródło 1 · najwyższa konwersja"
        title="Rekomendacje"
        description="Program poleceń: prośba o referencję przy każdym odbiorze, 20 partnerów polecających z kontaktem co kwartał i podziękowanie polecającemu niezależnie od wyniku."
        actions={
          salesWriter && (
            <>
              <FormDialog
                title="Nowy odbiór projektu"
                trigger="+ Odbiór"
                triggerVariant="secondary"
                fields={handoverFields(options)}
                initial={{ referenceStatus: "DO_PROSBY", handoverDate: toDateInput(now) }}
                url="/api/handovers"
                successMessage="Dodano"
              />
              <FormDialog
                title="Nowy partner polecający"
                trigger="+ Partner"
                fields={partnerFields(options)}
                initial={{ type: "BRANZYSTA", ownerId: user.id }}
                url="/api/partners"
                successMessage="Dodano"
              />
            </>
          )
        }
      />
      <SourcesNav active="rekomendacje" />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile kpi={kpis.reference_requests} />
        <KpiTile kpi={kpis.active_partners} />
        <KpiTile kpi={kpis.partner_contact_q} />
        <KpiTile kpi={kpis.referrals_month} />
      </div>

      <Card
        title="Partnerzy polecający"
        description={`${activePartners.length} aktywnych · ${noContact} bez kontaktu w ${quarter.label} (cel: 4 razy w roku)`}
        padded={false}
      >
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Partner</th>
                <th>Typ</th>
                <th>Opiekun</th>
                <th>Ostatni kontakt</th>
                <th>Kwartał</th>
                <th className="num">Polecenia</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {partners.map((p) => {
                const contacted = p.activities.length > 0;
                return (
                  <tr key={p.id} className={p.isActive ? "" : "opacity-55"}>
                    <td>
                      <span className="font-semibold">{p.fullName}</span>
                      {p.company && <span className="block text-[11.5px] text-muted">{p.company}</span>}
                      {!p.anonymizedAt && !p.informedAt && p.isActive && (
                        <span className="block text-[11px] font-semibold text-warn" title="Brak klauzuli informacyjnej (art. 14 RODO)">
                          ! brak klauzuli RODO
                        </span>
                      )}
                    </td>
                    <td className="text-ink-soft">{labelOf(PARTNER_TYPE_LABEL, p.type)}</td>
                    <td className="text-ink-soft">{p.owner?.fullName ?? "—"}</td>
                    <td className="text-ink-soft">{formatDate(p.lastContactAt)}</td>
                    <td>
                      {!p.isActive ? (
                        <span className="text-muted">nieaktywny</span>
                      ) : contacted ? (
                        <span className="font-semibold text-good">✓ był kontakt</span>
                      ) : (
                        <span className="font-semibold text-warn">! do kontaktu</span>
                      )}
                    </td>
                    <td className="num">{p._count.referrals || "—"}</td>
                    <td className="whitespace-nowrap text-right">
                      {salesWriter && !p.anonymizedAt && (
                        <span className="inline-flex gap-1">
                          {p.isActive && (
                            <FormDialog
                              title={`Kontakt: ${p.fullName}`}
                              trigger="+ Kontakt"
                              triggerVariant="secondary"
                              triggerSize="sm"
                              fields={activityFields(options, { fixed: { partnerId: p.id }, salesWriter })}
                              initial={{
                                partnerId: p.id,
                                kind: "ROZMOWA",
                                ownerId: user.id,
                                title: `Kontakt kwartalny — ${p.fullName}`,
                                date: toDateInput(now),
                                completed: true,
                              }}
                              url="/api/activities"
                              successMessage="Kontakt zapisany"
                            />
                          )}
                          <FormDialog
                            title="Edycja partnera"
                            trigger="Edytuj"
                            triggerVariant="ghost"
                            triggerSize="sm"
                            fields={partnerFields(options)}
                            initial={{
                              fullName: p.fullName,
                              company: p.company ?? "",
                              type: p.type,
                              email: p.email ?? "",
                              phone: p.phone ?? "",
                              ownerId: p.ownerId ?? "",
                              notes: p.notes ?? "",
                              dataSource: p.dataSource ?? "",
                              informedAt: toDateInput(p.informedAt),
                            }}
                            url={`/api/partners/${p.id}`}
                            method="PATCH"
                            successMessage="Zapisano"
                          />
                          <ActionButton
                            url={`/api/partners/${p.id}`}
                            body={{ isActive: !p.isActive }}
                            variant="ghost"
                            success={p.isActive ? "Dezaktywowano" : "Przywrócono"}
                          >
                            {p.isActive ? "Dezaktywuj" : "Przywróć"}
                          </ActionButton>
                          {privacyAccess && (
                            <a href={`/api/partners/${p.id}/export`} download className="btn btn-ghost btn-sm" title="Kopia danych (art. 15 i 20 RODO)">
                              Eksport
                            </a>
                          )}
                          {canErase && (
                            <ActionButton
                              url={`/api/partners/${p.id}/anonymize`}
                              method="POST"
                              variant="ghost"
                              confirm={`Usunąć dane osoby ${p.fullName}? Imię, kontakt i notatki zostaną trwale zastąpione znacznikami. Tej operacji nie można cofnąć.`}
                              success="Dane usunięte"
                            >
                              Usuń dane
                            </ActionButton>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {partners.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-muted">
                    Brak partnerów — architekci krajobrazu, konstruktorzy, prawnicy i doradcy inwestorów to pierwsi kandydaci.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card
          title="Odbiory i prośby o referencje"
          description="Kierownik projektu prosi o referencję przy każdym odbiorze; referencje trafiają do katalogu"
          padded={false}
        >
          <ul className="divide-y divide-line">
            {handovers.map((h) => {
              const editable = canEditHandover(user, h);
              return (
                <li key={h.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold">{h.projectName}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                      {formatDate(h.handoverDate)}
                      {h.client && (
                        <Link href={`/clients/${h.client.id}`} className="hover:underline">
                          {h.client.name}
                        </Link>
                      )}
                      {h.projectManager && <span>KP: {h.projectManager.fullName}</span>}
                      <Pill tone={REF_TONE[h.referenceStatus as keyof typeof REF_TONE] ?? "outline"}>
                        {labelOf(REFERENCE_STATUS_LABEL, h.referenceStatus)}
                      </Pill>
                      {h.publicationConsent && <span>zgoda na publikację</span>}
                      {h.documentUrl && (
                        <a href={h.documentUrl} target="_blank" rel="noreferrer" className="link">
                          katalog ↗
                        </a>
                      )}
                    </p>
                  </div>
                  {editable && (
                    <span className="flex gap-1">
                      {h.referenceStatus === "DO_PROSBY" && (
                        <ActionButton url={`/api/handovers/${h.id}`} body={{ referenceStatus: "POPROSZONO" }} success="Zapisano">
                          Poproszono
                        </ActionButton>
                      )}
                      {h.referenceStatus === "POPROSZONO" && (
                        <ActionButton url={`/api/handovers/${h.id}`} body={{ referenceStatus: "OTRZYMANO" }} success="Zapisano">
                          Otrzymano
                        </ActionButton>
                      )}
                      <FormDialog
                        title="Edycja odbioru"
                        trigger="Edytuj"
                        triggerVariant="ghost"
                        triggerSize="sm"
                        fields={handoverFields(options)}
                        initial={{
                          projectName: h.projectName,
                          clientId: h.clientId ?? "",
                          projectType: h.projectType ?? "",
                          handoverDate: toDateInput(h.handoverDate),
                          projectManagerId: h.projectManagerId ?? "",
                          referenceStatus: h.referenceStatus,
                          publicationConsent: h.publicationConsent,
                          documentUrl: h.documentUrl ?? "",
                          notes: h.notes ?? "",
                        }}
                        url={`/api/handovers/${h.id}`}
                        method="PATCH"
                        successMessage="Zapisano"
                      />
                    </span>
                  )}
                </li>
              );
            })}
            {handovers.length === 0 && <li className="px-5 py-4 text-[13px] text-muted">Brak odbiorów.</li>}
          </ul>
        </Card>

        <Card title="Polecenia z ostatnich 12 miesięcy" description="Każde polecenie: podziękowanie i informacja o wyniku" padded={false}>
          <ul className="divide-y divide-line">
            {referrals.map((o) => {
              const closed = isTerminalStage(o.stage);
              return (
                <li key={o.id} className="px-5 py-3">
                  <Link href={`/pipeline/${o.id}`} className="text-[13.5px] font-semibold hover:underline">
                    {o.title}
                  </Link>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-[12px] text-muted">
                    <span>{o.client.name}</span>
                    <span>polecił: {o.referralPartner?.fullName ?? "—"}</span>
                    <span>{labelOf(STAGE_LABEL, o.stage)}</span>
                    <span>{formatDate(o.leadDate)}</span>
                  </p>
                  <p className="mt-1 flex gap-4 text-[12px]">
                    <span className={o.referralThankedAt ? "text-good" : "font-semibold text-warn"}>
                      {o.referralThankedAt ? "✓ podziękowano" : "! podziękować"}
                    </span>
                    <span className={o.referralFeedbackAt ? "text-good" : closed ? "font-semibold text-warn" : "text-muted"}>
                      {o.referralFeedbackAt ? "✓ wynik przekazany" : closed ? "! przekazać wynik" : "– wynik po zamknięciu"}
                    </span>
                  </p>
                </li>
              );
            })}
            {referrals.length === 0 && <li className="px-5 py-4 text-[13px] text-muted">Brak poleceń w ostatnich 12 miesiącach.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
