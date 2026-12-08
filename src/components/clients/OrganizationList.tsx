import Link from "next/link";
import type { Prisma } from "../../../generated/prisma/client";
import { ClientImport } from "@/components/clients/ClientImport";
import { FormDialog } from "@/components/ui/FormDialog";
import { EmptyState, PageHeader, Pill, SegmentTag } from "@/components/ui/primitives";
import {
  CLIENT_STATUS_LABEL,
  LEAD_STATUSES,
  ORG_TYPE_LABEL,
  SEGMENTS,
  SEGMENT_LABEL,
  SEGMENT_PRIORITY,
  STAGE_LABEL,
  labelOf,
  type ClientStatus,
  type OrgArea,
  type Segment,
} from "@/lib/domain";
import { daysUntil, formatDate } from "@/lib/format";
import { INLINE_PERSON_INITIAL, companyCreateFields, leadCreateFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canWriteSales } from "@/lib/rbac";
import { plural } from "@/lib/text";
import { formOptions } from "@/server/options";
import { requireModule } from "@/server/session";

export type OrgSearch = { segment?: string; status?: string; lista?: string; q?: string };

const TERMINAL = ["UMOWA", "PRZEGRANA", "REZYGNACJA"];

const STATUS_TONE: Record<ClientStatus, "neutral" | "outline" | "dark" | "accent" | "good"> = {
  CEL: "outline",
  KONTAKT: "neutral",
  ROZMOWY: "accent",
  KLIENT: "dark",
  NIEAKTYWNY: "outline",
};

/**
 * Lista firm w jednej z dwóch sekcji. Lead to jeszcze nie klient:
 * „Leady” — firmy w pozyskaniu (lista docelowa, pierwszy kontakt, rozmowy),
 * „Klienci” — firmy po konwersji wygranej szansy (albo wpisane jako dotychczasowi klienci).
 * Nieaktywna firma z umową to były klient, bez umowy — porzucony lead.
 */
export async function OrganizationList({ area, sp }: { area: OrgArea; sp: OrgSearch }) {
  const user = await requireModule("clients");
  const leads = area === "leads";
  const base = `/${area}`;
  const statuses: readonly ClientStatus[] = leads ? [...LEAD_STATUSES, "NIEAKTYWNY"] : ["KLIENT", "NIEAKTYWNY"];
  const segment = SEGMENTS.includes(sp.segment as Segment) ? (sp.segment as Segment) : undefined;
  const status = statuses.includes(sp.status as ClientStatus) ? (sp.status as ClientStatus) : undefined;
  const targetList = leads && sp.lista === "1";
  const q = sp.q?.trim() || undefined;

  const contract = { some: { stage: "UMOWA" } };
  const active: Prisma.ClientWhereInput = leads ? { status: { in: [...LEAD_STATUSES] } } : { status: "KLIENT" };
  const statusWhere: Prisma.ClientWhereInput =
    status === "NIEAKTYWNY"
      ? { status, opportunities: leads ? { none: { stage: "UMOWA" } } : contract }
      : status
        ? { status }
        : active;

  const [orgs, counts, options] = await Promise.all([
    prisma.client.findMany({
      where: {
        ...statusWhere,
        ...(segment ? { segment } : {}),
        ...(targetList ? { onTargetList: true } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" as const } },
                { city: { contains: q, mode: "insensitive" as const } },
                { contacts: { some: { fullName: { contains: q, mode: "insensitive" as const } } } },
              ],
            }
          : {}),
      },
      orderBy: [{ lastContactAt: { sort: "desc", nulls: "last" } }, { name: "asc" }],
      take: 300,
      select: {
        id: true,
        name: true,
        segment: true,
        orgType: true,
        status: true,
        city: true,
        region: true,
        onTargetList: true,
        lastContactAt: true,
        owner: { select: { fullName: true } },
        opportunities: {
          where: { OR: [{ stage: { notIn: TERMINAL } }, { stage: "UMOWA" }] },
          orderBy: { updatedAt: "desc" },
          select: { id: true, title: true, stage: true, convertedAt: true },
        },
        _count: { select: { contacts: { where: { isActive: true } } } },
      },
    }),
    prisma.client.groupBy({ by: ["segment"], where: active, _count: { _all: true } }),
    formOptions(),
  ]);

  const segmentCount = (s: Segment) => {
    const n = counts.find((c) => c.segment === s)?._count._all ?? 0;
    return `${n} ${leads ? plural(n, "lead", "leady", "leadów") : plural(n, "klient", "klientów", "klientów")}`;
  };

  const qs = (patch: Partial<OrgSearch>) => {
    const next = { segment, status, lista: targetList ? "1" : undefined, q, ...patch };
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };

  return (
    <>
      <PageHeader
        title={leads ? "Leady" : "Klienci"}
        description={
          leads
            ? "Firmy w pozyskaniu. Klientem firma zostaje po konwersji wygranego leada."
            : "Firmy z umową — po konwersji wygranego leada albo wpisane jako dotychczasowi klienci."
        }
        actions={
          canWriteSales(user.role) && (
            <div className="flex flex-wrap gap-2">
              <ClientImport area={area} />
              {leads ? (
                <FormDialog
                  title="Nowy lead"
                  trigger="+ Nowy lead"
                  fields={leadCreateFields(options, { path: null })}
                  initial={{ path: "RELACYJNA", ...INLINE_PERSON_INITIAL }}
                  url="/api/opportunities"
                  submitLabel="Dodaj lead"
                  successMessage="Lead dodany — jest w Pipeline"
                />
              ) : (
                <FormDialog
                  title="Nowy klient"
                  trigger="+ Nowy klient"
                  fields={companyCreateFields({ withPerson: true })}
                  initial={{ status: "KLIENT", ...INLINE_PERSON_INITIAL }}
                  url="/api/clients"
                  redirectTo="/clients/{id}"
                  successMessage="Klient dodany"
                />
              )}
            </div>
          )
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {SEGMENTS.map((s) => (
          <Link
            key={s}
            href={qs({ segment: segment === s ? undefined : s })}
            className={`flex items-start gap-3 rounded-[3px] border p-3.5 ${
              segment === s ? "border-ink bg-accent" : "border-line bg-surface hover:border-ink"
            }`}
          >
            <SegmentTag segment={s} />
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold leading-snug">{SEGMENT_LABEL[s]}</span>
              <span className="block text-[11.5px] text-ink-soft">
                {SEGMENT_PRIORITY[s]} · {segmentCount(s)}
              </span>
            </span>
          </Link>
        ))}
      </div>

      <form action={base} className="mb-4 flex flex-wrap items-end gap-2">
        {segment && <input type="hidden" name="segment" value={segment} />}
        <div className="w-full sm:w-72">
          <label htmlFor="q" className="eyebrow mb-1 block">
            Szukaj
          </label>
          <input id="q" name="q" defaultValue={q} placeholder="nazwa, miasto, osoba" className="field" />
        </div>
        <div>
          <label htmlFor="status" className="eyebrow mb-1 block">
            Status
          </label>
          <select id="status" name="status" defaultValue={status ?? ""} className="field">
            <option value="">{leads ? "W pozyskaniu" : "Aktywni"}</option>
            {statuses
              .filter((s) => leads || s !== "KLIENT")
              .map((s) => (
                <option key={s} value={s}>
                  {s === "NIEAKTYWNY" ? (leads ? "Porzucone" : "Byli klienci") : CLIENT_STATUS_LABEL[s]}
                </option>
              ))}
          </select>
        </div>
        {leads && (
          <label className="flex items-center gap-2 pb-2 text-[13px]">
            <input type="checkbox" name="lista" value="1" defaultChecked={targetList} className="h-4 w-4 accent-black" />
            Tylko lista docelowa
          </label>
        )}
        <button type="submit" className="btn btn-secondary">
          Filtruj
        </button>
        {(segment || status || targetList || q) && (
          <Link href={base} className="btn btn-ghost">
            Wyczyść
          </Link>
        )}
      </form>

      {orgs.length === 0 ? (
        <EmptyState title={leads ? "Brak leadów dla tych filtrów" : "Brak klientów dla tych filtrów"} />
      ) : (
        <div className="overflow-x-auto rounded-[3px] border border-line bg-surface">
          <table className="tbl">
            <thead>
              <tr>
                <th>{leads ? "Firma" : "Klient"}</th>
                <th>Typ</th>
                {leads ? <th>Status</th> : <th>Miasto</th>}
                {leads ? <th>W pipeline</th> : <th className="num">Umowy</th>}
                {!leads && <th className="num">Otwarte leady</th>}
                <th className="num">Osoby</th>
                <th>Ostatni kontakt</th>
                <th>{leads ? "Prowadzi" : "Opiekun"}</th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((c) => {
                const ago = c.lastContactAt ? -(daysUntil(c.lastContactAt) ?? 0) : null;
                const open = c.opportunities.filter((o) => !TERMINAL.includes(o.stage));
                const won = c.opportunities.filter((o) => o.stage === "UMOWA");
                const toConvert = won.find((o) => !o.convertedAt);
                return (
                  <tr key={c.id}>
                    <td>
                      <span className="flex items-center gap-2">
                        <SegmentTag segment={c.segment} title={labelOf(SEGMENT_LABEL, c.segment)} />
                        <Link href={`${base}/${c.id}`} className="font-semibold hover:underline">
                          {c.name}
                        </Link>
                        {c.onTargetList && (
                          <span title="Lista docelowa outreachu" className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                            lista
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="text-ink-soft">{labelOf(ORG_TYPE_LABEL, c.orgType)}</td>
                    {leads ? (
                      <td>
                        <Pill tone={STATUS_TONE[c.status as ClientStatus] ?? "outline"}>{labelOf(CLIENT_STATUS_LABEL, c.status)}</Pill>
                      </td>
                    ) : (
                      <td className="text-ink-soft">{c.city ?? c.region ?? "—"}</td>
                    )}
                    {leads ? (
                      <td className="max-w-[300px]">
                        {toConvert ? (
                          <Link href={`/pipeline/${toConvert.id}`} className="text-[12.5px] font-semibold text-good hover:underline">
                            ✓ Umowa — konwertuj na klienta
                          </Link>
                        ) : open[0] ? (
                          <Link href={`/pipeline/${open[0].id}`} className="block text-[12.5px] hover:underline">
                            <span className="font-semibold">{labelOf(STAGE_LABEL, open[0].stage)}</span>
                            <span className="block truncate text-muted">
                              {open[0].title}
                              {open.length > 1 ? ` · +${open.length - 1}` : ""}
                            </span>
                          </Link>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    ) : (
                      <td className="num">{won.length || "—"}</td>
                    )}
                    {!leads && <td className="num">{open.length || "—"}</td>}
                    <td className="num">{c._count.contacts}</td>
                    <td className={ago !== null && ago > 90 ? "text-warn" : "text-ink-soft"}>
                      {c.lastContactAt ? (
                        <>
                          {formatDate(c.lastContactAt)}
                          {ago !== null && ago > 90 && <span className="ml-1 font-semibold">! {ago} dni</span>}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="text-ink-soft">{c.owner?.fullName ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-[12px] text-muted">
        {orgs.length} {orgs.length === 300 ? "(pokazano pierwsze 300)" : "pozycji"}
      </p>
    </>
  );
}
