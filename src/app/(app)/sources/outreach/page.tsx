import Link from "next/link";
import { SourcesNav } from "@/components/SourcesNav";
import { ActionButton } from "@/components/ui/ActionButton";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, KpiTile, PageHeader, SegmentTag } from "@/components/ui/primitives";
import {
  OUTREACH_OUTCOMES,
  OUTREACH_OUTCOME_LABEL,
  PROPOSAL_TYPE_LABEL,
  TARGET_LIST_ROLES,
  orgHref,
  type OutreachOutcome,
} from "@/lib/domain";
import { addDays, daysUntil, formatDate, formatDateShort, toDateInput } from "@/lib/format";
import { companyCreateFields, optionsOf } from "@/lib/forms";
import { OUTREACH_PHASES, OUTREACH_PHASE_LABEL, outreachNextStep, outreachPhase } from "@/lib/outreach";
import { prisma } from "@/lib/prisma";
import { canWriteSales } from "@/lib/rbac";
import { computeKpis } from "@/server/services/metrics";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function OutreachPage() {
  const user = await requireModule("sources");
  const now = new Date();
  const today = toDateInput(now);
  const salesWriter = canWriteSales(user.role);

  const [kpis, running, closed, targets] = await Promise.all([
    computeKpis(now),
    prisma.outreachSequence.findMany({
      where: { outcome: "W_TOKU" },
      orderBy: { invitedAt: "asc" },
      include: {
        contact: { select: { fullName: true, position: true, linkedinUrl: true, client: { select: { id: true, name: true, segment: true, status: true } } } },
      },
    }),
    prisma.outreachSequence.groupBy({
      by: ["outcome"],
      where: { outcome: { not: "W_TOKU" }, outcomeAt: { gte: addDays(now, -90) } },
      _count: { _all: true },
    }),
    prisma.client.findMany({
      where: { onTargetList: true, status: { not: "NIEAKTYWNY" } },
      orderBy: [{ segment: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        segment: true,
        city: true,
        status: true,
        contacts: {
          where: { isActive: true },
          select: {
            id: true,
            fullName: true,
            position: true,
            decisionRole: true,
            objectedAt: true,
            outreach: { orderBy: { invitedAt: "desc" }, take: 1, select: { outcome: true } },
          },
        },
      },
    }),
  ]);

  // Osoby z listy docelowej bez sekwencji w toku — kandydaci do zaproszenia.
  const inviteOptions = targets.flatMap((c) =>
    c.contacts
      // Bez osób ze sprzeciwem — marketing bezpośredni po sprzeciwie jest zakazany (art. 21 ust. 3).
      .filter((p) => p.outreach[0]?.outcome !== "W_TOKU" && !p.objectedAt)
      .map((p) => ({ value: p.id, label: `${p.fullName}${p.position ? ` — ${p.position}` : ""} · ${c.name}` })),
  );

  const closedCount = (o: OutreachOutcome) => closed.find((c) => c.outcome === o)?._count._all ?? 0;

  return (
    <>
      <PageHeader
        title="LinkedIn outreach"
        description="Sekwencja D0 → 3–5 → 10 → 20. Bez odpowiedzi po dniu 20 osoba trafia do kandydatów newslettera."
        actions={
          salesWriter && (
            <FormDialog
              title="Nowe zaproszenie (Dzień 0)"
              trigger="+ Zaproszenie"
              description={
                <>
                  Personalizowana notatka do decydenta: konkretna inwestycja, region, wspólny kontekst. Bez sprzedaży.
                  <span className="mt-2 block text-[12px] text-muted">
                    RODO: w pierwszej wiadomości z treścią (dzień 3–5) dołącz krótką klauzulę — tekst do skopiowania jest w panelu{" "}
                    <a href="/privacy#klauzula" className="link">
                      Ochrona danych
                    </a>
                    . Datę wpisz w karcie osoby.
                  </span>
                </>
              }
              fields={[
                { name: "contactId", label: "Osoba z listy docelowej", type: "select", options: inviteOptions, required: true },
                { name: "invitedAt", label: "Data zaproszenia", type: "date", required: true, half: true },
                { name: "notes", label: "Notatka do zaproszenia", type: "textarea" },
              ]}
              initial={{ invitedAt: today }}
              url="/api/outreach"
              successMessage="Sekwencja rozpoczęta"
            />
          )
        }
      />
      <SourcesNav active="outreach" />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile kpi={kpis.invites_week} />
        <KpiTile kpi={kpis.invites_accept} />
        <KpiTile kpi={kpis.target_list_c} compactLabel="Lista docelowa · deweloperzy (C)" />
        <KpiTile kpi={kpis.target_list_b} compactLabel="Lista docelowa · SIM/TBS (B)" />
      </div>

      <section className="mb-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow">Sekwencje w toku · {running.length}</p>
            <p className="mt-1 text-[12.5px] text-muted">
              Termin kroku liczony od dnia zaproszenia. W ostatnich 90 dniach: {closedCount("SPOTKANIE")} spotkań,{" "}
              {closedCount("NEWSLETTER")} do newslettera, {closedCount("BRAK_ODPOWIEDZI")} bez odpowiedzi, {closedCount("ODMOWA")} odmów.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto pb-2">
          <div className="grid min-w-[1080px] grid-cols-5 gap-3">
            {OUTREACH_PHASES.map((phase) => {
              const list = running.filter((s) => outreachPhase(s) === phase);
              return (
                <div key={phase} className="rounded-[3px] border border-line bg-surface-3/60">
                  <header className="border-b border-rule px-3 py-2.5">
                    <p className="flex justify-between text-[12px] font-semibold uppercase tracking-[0.04em]">
                      <span>{OUTREACH_PHASE_LABEL[phase]}</span>
                      <span className="tabular-nums">{list.length}</span>
                    </p>
                  </header>
                  <ul className="max-h-[720px] space-y-2 overflow-y-auto p-2">
                    {list.map((s) => {
                      const next = outreachNextStep(s)!;
                      const left = daysUntil(next.due, now) ?? 0;
                      const overdue = left < 0 && next.step !== "AKCEPTACJA";
                      return (
                        <li key={s.id} className="rounded-[2px] border border-line bg-surface p-2.5">
                          <div className="flex items-start gap-2">
                            <SegmentTag segment={s.contact.client.segment} />
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold leading-snug">
                                {s.contact.linkedinUrl ? (
                                  <a href={s.contact.linkedinUrl} target="_blank" rel="noreferrer" className="hover:underline">
                                    {s.contact.fullName}
                                  </a>
                                ) : (
                                  s.contact.fullName
                                )}
                              </p>
                              <Link href={orgHref(s.contact.client.id, s.contact.client.status)} className="block truncate text-[11.5px] text-ink-soft hover:underline">
                                {s.contact.client.name}
                              </Link>
                            </div>
                          </div>
                          <p className="mt-1.5 text-[11px] text-muted">D0 {formatDateShort(s.invitedAt)}</p>
                          <p className={`mt-1 text-[11.5px] leading-snug ${overdue ? "font-semibold text-crit" : "text-ink-soft"}`}>
                            {overdue && <span aria-hidden="true">✕ </span>}
                            {next.label} · {formatDateShort(next.due)}
                            {overdue ? ` (${-left} dni po terminie)` : left === 0 ? " (dziś)" : ""}
                          </p>
                          {salesWriter && (
                            <div className="mt-2 flex flex-wrap gap-1 border-t border-line pt-2">
                              {phase === "ZAPROSZONO" && (
                                <ActionButton url={`/api/outreach/${s.id}`} body={{ acceptedAt: today }} success="Zaproszenie przyjęte">
                                  Przyjęte
                                </ActionButton>
                              )}
                              {phase === "PRZYJETE" && (
                                <FormDialog
                                  title="Dzień 3–5 · wartość"
                                  trigger="Wysłano wartość"
                                  triggerVariant="secondary"
                                  triggerSize="sm"
                                  description="Case study z podobnej inwestycji albo krótki poradnik. Bez prośby o spotkanie."
                                  fields={[
                                    { name: "valueSentAt", label: "Data", type: "date", required: true, half: true },
                                    { name: "valueAsset", label: "Co wysłano", type: "text", half: true, placeholder: "np. case study Kuflewska" },
                                  ]}
                                  initial={{ valueSentAt: today }}
                                  url={`/api/outreach/${s.id}`}
                                  method="PATCH"
                                  successMessage="Zapisano"
                                />
                              )}
                              {phase === "WARTOSC" && (
                                <FormDialog
                                  title="Dzień 10 · propozycja"
                                  trigger="Wysłano propozycję"
                                  triggerVariant="secondary"
                                  triggerSize="sm"
                                  fields={[
                                    { name: "proposalSentAt", label: "Data", type: "date", required: true, half: true },
                                    { name: "proposalType", label: "Propozycja", type: "select", options: optionsOf(PROPOSAL_TYPE_LABEL), required: true },
                                  ]}
                                  initial={{ proposalSentAt: today, proposalType: "ANALIZA_CHLONNOSCI" }}
                                  url={`/api/outreach/${s.id}`}
                                  method="PATCH"
                                  successMessage="Zapisano"
                                />
                              )}
                              {phase === "PROPOZYCJA" && (
                                <ActionButton url={`/api/outreach/${s.id}`} body={{ finalFollowUpAt: today }} success="Zapisano">
                                  Follow-up wysłany
                                </ActionButton>
                              )}
                              {phase !== "ZAPROSZONO" && (
                                <ActionButton
                                  url={`/api/outreach/${s.id}`}
                                  body={{ outcome: "SPOTKANIE" }}
                                  variant="primary"
                                  success="Spotkanie — lead w pipeline"
                                  redirectTo="/pipeline/{opportunityId}"
                                >
                                  Spotkanie
                                </ActionButton>
                              )}
                              {(phase === "FOLLOW_UP" || phase === "PROPOZYCJA" || (phase === "ZAPROSZONO" && left < 0)) && (
                                <ActionButton
                                  url={`/api/outreach/${s.id}`}
                                  body={{ outcome: phase === "ZAPROSZONO" ? "BRAK_ODPOWIEDZI" : "NEWSLETTER" }}
                                  variant="ghost"
                                  success="Sekwencja zamknięta"
                                >
                                  {phase === "ZAPROSZONO" ? "Bez odpowiedzi" : "→ newsletter"}
                                </ActionButton>
                              )}
                              <ActionButton
                                url={`/api/outreach/${s.id}`}
                                body={{ outcome: "ODMOWA" }}
                                variant="ghost"
                                confirm="Zamknąć sekwencję jako odmowę?"
                                success="Zamknięto"
                                title="Odmowa"
                              >
                                ✕
                              </ActionButton>
                            </div>
                          )}
                        </li>
                      );
                    })}
                    {!list.length && <li className="px-1 py-3 text-center text-[12px] text-muted">—</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <Card
        title="Lista docelowa"
        description="W każdej firmie: decydent (właściciel, prezes, dyrektor ds. inwestycji) i osoba od przygotowania inwestycji"
        padded={false}
        action={
          <span className="flex items-center gap-3">
            <Link href="/leads?lista=1" className="link text-[12.5px]">
              W leadach →
            </Link>
            {salesWriter && (
              <FormDialog
                title="Firma na listę docelową"
                trigger="+ Firma"
                triggerSize="sm"
                fields={companyCreateFields()}
                initial={{ status: "CEL", onTargetList: true }}
                url="/api/clients"
                successMessage="Dodano do listy docelowej"
              />
            )}
          </span>
        }
      >
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Firma</th>
                <th>Miasto</th>
                <th>Decydent</th>
                <th>Przygotowanie inwestycji</th>
                <th>Outreach</th>
              </tr>
            </thead>
            <tbody>
              {targets.map((c) => {
                const role = (r: string) => c.contacts.find((p) => p.decisionRole === r);
                const lastOutcomes = c.contacts.map((p) => p.outreach[0]?.outcome).filter(Boolean) as OutreachOutcome[];
                return (
                  <tr key={c.id}>
                    <td>
                      <span className="flex items-center gap-2">
                        <SegmentTag segment={c.segment} />
                        <Link href={orgHref(c.id, c.status)} className="font-semibold hover:underline">
                          {c.name}
                        </Link>
                      </span>
                    </td>
                    <td className="text-ink-soft">{c.city ?? "—"}</td>
                    {TARGET_LIST_ROLES.slice(0, 2).map((r) => {
                      const p = role(r);
                      return (
                        <td key={r}>
                          {p ? (
                            <span>
                              <span className="mr-1 font-bold text-good">✓</span>
                              {p.fullName}
                            </span>
                          ) : (
                            <span className="font-semibold text-warn">! brak</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="text-ink-soft">
                      {lastOutcomes.length
                        ? OUTREACH_OUTCOMES.filter((o) => lastOutcomes.includes(o))
                            .map((o) => OUTREACH_OUTCOME_LABEL[o])
                            .join(", ")
                        : "nie rozpoczęto"}
                    </td>
                  </tr>
                );
              })}
              {targets.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-muted">
                    Lista jest pusta — zaznacz „Na liście docelowej” przy deweloperach (C) i SIM/TBS (B).
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="mt-3 text-[12px] text-muted">Stan na {formatDate(now)}.</p>
    </>
  );
}
