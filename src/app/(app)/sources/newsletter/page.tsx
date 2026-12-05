import Link from "next/link";
import { SourcesNav } from "@/components/SourcesNav";
import { ActionButton } from "@/components/ui/ActionButton";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, Figure, KpiTile, PageHeader, Pill } from "@/components/ui/primitives";
import { CONSENT_SOURCE_LABEL, NEWSLETTER_ISSUE_STATUS_LABEL, labelOf } from "@/lib/domain";
import { formatDate, formatPercent } from "@/lib/format";
import { newsletterFields, optionsOf } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canWriteSales } from "@/lib/rbac";
import { computeKpis } from "@/server/services/metrics";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

function nextQuarterKey(now: Date) {
  const y = now.getUTCFullYear();
  const q = Math.floor(now.getUTCMonth() / 3) + 1;
  return q === 4 ? `${y + 1}-Q1` : `${y}-Q${q + 1}`;
}

export default async function NewsletterPage() {
  const user = await requireModule("sources");
  const now = new Date();
  const salesWriter = canWriteSales(user.role);

  const [kpis, byStatus, bySource, candidates, issues] = await Promise.all([
    computeKpis(now),
    prisma.contact.groupBy({ by: ["newsletter"], where: { isActive: true }, _count: { _all: true } }),
    prisma.contact.groupBy({
      by: ["newsletterConsentSource"],
      where: { isActive: true, newsletter: "ZAPISANY" },
      _count: { _all: true },
    }),
    prisma.contact.findMany({
      where: { isActive: true, newsletter: "KANDYDAT" },
      orderBy: { updatedAt: "desc" },
      take: 50,
      select: { id: true, fullName: true, position: true, client: { select: { id: true, name: true } } },
    }),
    prisma.newsletterIssue.findMany({ orderBy: [{ quarter: "desc" }, { createdAt: "desc" }] }),
  ]);

  const count = (s: string) => byStatus.find((b) => b.newsletter === s)?._count._all ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Źródło 5 · rozważanie i powrót po czasie"
        title="Newsletter kwartalny"
        description="Cztery wydania w roku, 150 subskrybentów na koniec 2027. Lista budowana wyłącznie ze zgodą: konferencje, pobrania poradników, outreach, obecni klienci. Bez kupionych baz."
        actions={
          salesWriter && (
            <FormDialog
              title="Nowe wydanie"
              trigger="+ Wydanie"
              description="Szablon: jedna realizacja, jeden temat regulacyjny, jeden komentarz wspólnika i wezwanie do działania."
              fields={newsletterFields()}
              initial={{ status: "PLAN", quarter: nextQuarterKey(now), cta: "Bezpłatna analiza chłonności lub konsultacja programu" }}
              url="/api/newsletter"
              successMessage="Dodano"
            />
          )
        }
      />
      <SourcesNav active="newsletter" />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile kpi={kpis.subscribers} compactLabel="Subskrybenci ze zgodą" />
        <KpiTile kpi={kpis.newsletter_issues} compactLabel="Wydania w tym roku" />
        <div className="rounded-[3px] border border-line bg-surface p-4">
          <Figure label="Kandydaci" value={count("KANDYDAT")} hint="bez zgody — nie liczą się do 150" />
        </div>
        <div className="rounded-[3px] border border-line bg-surface p-4">
          <Figure label="Wypisani" value={count("WYPISANY")} hint="nie wysyłamy" />
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Wydania" padded={false}>
          {issues.length === 0 ? (
            <p className="px-5 py-4 text-[13px] text-muted">Brak wydań.</p>
          ) : (
            <ul className="divide-y divide-line">
              {issues.map((i) => {
                const sent = i.status === "WYSLANY";
                return (
                  <li key={i.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted">{i.quarter}</span>
                          <Pill tone={sent ? "dark" : i.status === "W_PRZYGOTOWANIU" ? "accent" : "outline"}>
                            {labelOf(NEWSLETTER_ISSUE_STATUS_LABEL, i.status)}
                          </Pill>
                        </p>
                        <p className="mt-1 text-[14px] font-semibold">{i.title}</p>
                        <ul className="mt-1.5 space-y-0.5 text-[12.5px] text-ink-soft">
                          <li>
                            <span className="text-muted">Realizacja:</span> {i.topicProject ?? "—"}
                          </li>
                          <li>
                            <span className="text-muted">Regulacje:</span> {i.topicRegulation ?? "—"}
                          </li>
                          <li>
                            <span className="text-muted">Komentarz wspólnika:</span> {i.topicComment ?? "—"}
                          </li>
                          <li>
                            <span className="text-muted">CTA:</span> {i.cta ?? "—"}
                          </li>
                        </ul>
                      </div>
                      {salesWriter && (
                        <span className="flex gap-1">
                          {!sent && (
                            <ActionButton
                              url={`/api/newsletter/${i.id}`}
                              body={{ send: true }}
                              confirm="Oznaczyć wydanie jako wysłane? Liczba odbiorców zostanie zapisana na stałe."
                              success="Wysłano"
                            >
                              Oznacz jako wysłany
                            </ActionButton>
                          )}
                          <FormDialog
                            title="Edycja wydania"
                            trigger="Edytuj"
                            triggerVariant="ghost"
                            triggerSize="sm"
                            fields={
                              sent
                                ? newsletterFields().filter((f) => f.name !== "status")
                                : newsletterFields()
                            }
                            initial={{
                              title: i.title,
                              quarter: i.quarter,
                              status: i.status,
                              topicProject: i.topicProject ?? "",
                              topicRegulation: i.topicRegulation ?? "",
                              topicComment: i.topicComment ?? "",
                              cta: i.cta ?? "",
                              opens: i.opens === null ? "" : String(i.opens),
                              replies: i.replies === null ? "" : String(i.replies),
                            }}
                            url={`/api/newsletter/${i.id}`}
                            method="PATCH"
                            successMessage="Zapisano"
                          />
                        </span>
                      )}
                    </div>
                    {sent && (
                      <div className="mt-3 grid grid-cols-2 gap-4 border-t border-line pt-3 sm:grid-cols-4">
                        <Figure label="Wysłano" value={<span className="text-[15px]">{formatDate(i.sentAt)}</span>} />
                        <Figure label="Odbiorcy" value={i.recipients ?? "—"} />
                        <Figure
                          label="Otwarcia"
                          value={i.opens ?? "—"}
                          hint={i.opens !== null && i.recipients ? formatPercent((i.opens / i.recipients) * 100) : undefined}
                        />
                        <Figure label="Odpowiedzi" value={i.replies ?? "—"} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <aside className="space-y-6">
          <Card title="Skąd zgody" description={`${count("ZAPISANY")} subskrybentów`}>
            <ul className="space-y-1.5 text-[13px]">
              {bySource
                .sort((a, b) => b._count._all - a._count._all)
                .map((s) => (
                  <li key={s.newsletterConsentSource ?? "brak"} className="flex justify-between">
                    <span>{s.newsletterConsentSource ? labelOf(CONSENT_SOURCE_LABEL, s.newsletterConsentSource) : "Nie wskazano"}</span>
                    <span className="font-semibold tabular-nums">{s._count._all}</span>
                  </li>
                ))}
              {bySource.length === 0 && <li className="text-muted">Brak subskrybentów.</li>}
            </ul>
          </Card>

          <Card title="Kandydaci" description="Np. z outreachu bez odpowiedzi — zapisujemy dopiero po zgodzie">
            <ul className="divide-y divide-line">
              {candidates.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-2 py-2">
                  <span className="min-w-0 text-[13px]">
                    <span className="font-semibold">{c.fullName}</span>
                    <Link href={`/clients/${c.client.id}`} className="block truncate text-[11.5px] text-muted hover:underline">
                      {c.client.name}
                    </Link>
                  </span>
                  {salesWriter && (
                    <FormDialog
                      title={`Zgoda: ${c.fullName}`}
                      trigger="Zgoda"
                      triggerVariant="secondary"
                      triggerSize="sm"
                      description="Zapisz tylko, jeśli osoba wyraziła zgodę na newsletter. Data zgody zapisze się automatycznie."
                      fields={[
                        { name: "newsletter", type: "hidden" },
                        {
                          name: "newsletterConsentSource",
                          label: "Skąd zgoda",
                          type: "select",
                          options: optionsOf(CONSENT_SOURCE_LABEL),
                          required: true,
                        },
                      ]}
                      initial={{ newsletter: "ZAPISANY", newsletterConsentSource: "OUTREACH" }}
                      url={`/api/contacts/${c.id}`}
                      method="PATCH"
                      submitLabel="Zapisz subskrypcję"
                      successMessage="Zapisano do newslettera"
                    />
                  )}
                </li>
              ))}
              {candidates.length === 0 && <li className="py-2 text-[13px] text-muted">Brak kandydatów.</li>}
            </ul>
          </Card>
        </aside>
      </div>
    </>
  );
}
