import Link from "next/link";
import type { Prisma } from "../../../../generated/prisma/client";
import { FormDialog } from "@/components/ui/FormDialog";
import { EmptyState, PageHeader, Pill } from "@/components/ui/primitives";
import { DECISION_ROLES, DECISION_ROLE_LABEL, LEAD_STATUSES, RETENTION, labelOf, orgHref, type DecisionRole } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import { personCreateFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canWriteSales } from "@/lib/rbac";
import { plural } from "@/lib/text";
import { formOptions } from "@/server/options";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

type Search = { q?: string; firma?: string; rola?: string; nieaktywne?: string };

const TERMINAL = ["UMOWA", "PRZEGRANA", "REZYGNACJA"];
const insensitive = "insensitive" as const;

/**
 * Baza osób — wszystkie osoby kontaktowe w jednym miejscu. Osoba należy do firmy (leada albo klienta)
 * i może być powiązana z wieloma leadami.
 */
export default async function ContactsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireModule("clients");
  const sp = await searchParams;
  const q = sp.q?.trim() || undefined;
  const firma = sp.firma === "leady" || sp.firma === "klienci" ? sp.firma : undefined;
  const role = DECISION_ROLES.includes(sp.rola as DecisionRole) ? (sp.rola as DecisionRole) : undefined;
  const inactive = sp.nieaktywne === "1";

  const where: Prisma.ContactWhereInput = {
    anonymizedAt: null,
    ...(inactive ? {} : { isActive: true }),
    ...(role ? { decisionRole: role } : {}),
    ...(firma === "klienci" ? { client: { status: "KLIENT" } } : firma === "leady" ? { client: { status: { in: [...LEAD_STATUSES] } } } : {}),
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: insensitive } },
            { email: { contains: q, mode: insensitive } },
            { phone: { contains: q } },
            { position: { contains: q, mode: insensitive } },
            { client: { name: { contains: q, mode: insensitive } } },
          ],
        }
      : {}),
  };

  const [people, total, options] = await Promise.all([
    prisma.contact.findMany({
      where,
      orderBy: [{ lastContactAt: { sort: "desc", nulls: "last" } }, { fullName: "asc" }],
      take: 300,
      select: {
        id: true,
        fullName: true,
        position: true,
        decisionRole: true,
        email: true,
        phone: true,
        isActive: true,
        lastContactAt: true,
        objectedAt: true,
        informedAt: true,
        createdAt: true,
        client: { select: { id: true, name: true, status: true } },
        leadLinks: {
          where: { opportunity: { stage: { notIn: TERMINAL } } },
          select: { opportunity: { select: { id: true, title: true, contactId: true } } },
        },
      },
    }),
    prisma.contact.count({ where }),
    formOptions(),
  ]);

  const informDeadline = Date.now() - RETENTION.informDays * 86_400_000;
  const filtered = !!(q || firma || role || inactive);

  return (
    <>
      <PageHeader
        title="Osoby"
        description={`${total} ${plural(total, "osoba", "osoby", "osób")}${filtered ? " dla tych filtrów" : ""}`}
        actions={
          canWriteSales(user.role) && (
            <FormDialog
              title="Nowa osoba"
              trigger="+ Osoba"
              fields={personCreateFields({ companyNames: options.companyNames, leads: options.opportunities })}
              initial={{ decisionRole: "DECYDENT" }}
              url="/api/contacts"
              redirectTo="/contacts/{id}"
              submitLabel="Dodaj osobę"
              successMessage="Osoba dodana"
            />
          )
        }
      />

      <form action="/contacts" className="mb-4 flex flex-wrap items-end gap-2">
        <div className="w-full sm:w-72">
          <label htmlFor="q" className="eyebrow mb-1 block">
            Szukaj
          </label>
          <input id="q" name="q" defaultValue={q} placeholder="osoba, firma, e-mail, telefon" className="field" />
        </div>
        <div>
          <label htmlFor="firma" className="eyebrow mb-1 block">
            Firma
          </label>
          <select id="firma" name="firma" defaultValue={firma ?? ""} className="field">
            <option value="">Wszystkie</option>
            <option value="leady">Leady</option>
            <option value="klienci">Klienci</option>
          </select>
        </div>
        <div>
          <label htmlFor="rola" className="eyebrow mb-1 block">
            Rola w decyzji
          </label>
          <select id="rola" name="rola" defaultValue={role ?? ""} className="field">
            <option value="">Wszystkie</option>
            {DECISION_ROLES.map((r) => (
              <option key={r} value={r}>
                {DECISION_ROLE_LABEL[r].split(" (")[0]}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 pb-2 text-[13px]">
          <input type="checkbox" name="nieaktywne" value="1" defaultChecked={inactive} className="h-4 w-4 accent-black" />
          Także nieaktywne
        </label>
        <button type="submit" className="btn btn-secondary">
          Filtruj
        </button>
        {filtered && (
          <Link href="/contacts" className="btn btn-ghost">
            Wyczyść
          </Link>
        )}
      </form>

      {people.length === 0 ? (
        <EmptyState title={filtered ? "Brak osób dla tych filtrów" : "Brak osób"} />
      ) : (
        <div className="overflow-x-auto rounded-[3px] border border-line bg-surface">
          <table className="tbl">
            <thead>
              <tr>
                <th>Osoba</th>
                <th>Firma</th>
                <th>Leady</th>
                <th>Kontakt</th>
                <th>Ostatni kontakt</th>
              </tr>
            </thead>
            <tbody>
              {people.map((c) => {
                const leads = c.leadLinks.map((l) => l.opportunity);
                return (
                  <tr key={c.id} className={c.isActive ? "" : "opacity-55"}>
                    <td>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Link href={`/contacts/${c.id}`} className="font-semibold hover:underline">
                          {c.fullName}
                        </Link>
                        {c.objectedAt && <Pill tone="crit" title="Sprzeciw — nie kontaktujemy się marketingowo">✕ sprzeciw</Pill>}
                        {!c.informedAt && c.createdAt.getTime() < informDeadline && (
                          <Pill tone="warn" title="Ponad 30 dni bez klauzuli informacyjnej (art. 14 RODO)">
                            ! brak klauzuli
                          </Pill>
                        )}
                      </span>
                      <span className="block text-[11.5px] text-muted">
                        {[c.position, labelOf(DECISION_ROLE_LABEL, c.decisionRole).split(" (")[0]].filter(Boolean).join(" · ")}
                      </span>
                    </td>
                    <td>
                      <Link href={orgHref(c.client.id, c.client.status)} className="hover:underline">
                        {c.client.name}
                      </Link>
                      <span className="block text-[11.5px] text-muted">{c.client.status === "KLIENT" ? "klient" : "lead"}</span>
                    </td>
                    <td className="text-[12.5px]">
                      {leads.length === 0 ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <>
                          {leads.slice(0, 2).map((o) => (
                            <Link key={o.id} href={`/pipeline/${o.id}`} className="block hover:underline">
                              {o.title}
                              {o.contactId === c.id && <span className="ml-1 text-[11px] text-muted">· główna</span>}
                            </Link>
                          ))}
                          {leads.length > 2 && (
                            <Link href={`/contacts/${c.id}`} className="text-[11.5px] text-muted hover:underline">
                              + {leads.length - 2} {plural(leads.length - 2, "kolejny", "kolejne", "kolejnych")}
                            </Link>
                          )}
                        </>
                      )}
                    </td>
                    <td className="text-[12.5px] text-ink-soft">
                      {c.email && (
                        <a href={`mailto:${c.email}`} className="block hover:underline">
                          {c.email}
                        </a>
                      )}
                      {c.phone && <span className="block">{c.phone}</span>}
                      {!c.email && !c.phone && <span className="text-muted">—</span>}
                    </td>
                    <td className="text-ink-soft">{formatDate(c.lastContactAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {total > people.length && (
        <p className="mt-3 text-[12.5px] text-muted">
          Pokazano {people.length} z {total} — zawęź wyszukiwanie.
        </p>
      )}
    </>
  );
}
