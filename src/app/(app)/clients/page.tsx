import Link from "next/link";
import { ClientImport } from "@/components/clients/ClientImport";
import { FormDialog } from "@/components/ui/FormDialog";
import { EmptyState, PageHeader, Pill, SegmentTag } from "@/components/ui/primitives";
import {
  CLIENT_STATUSES,
  CLIENT_STATUS_LABEL,
  ORG_TYPE_LABEL,
  SEGMENTS,
  SEGMENT_LABEL,
  SEGMENT_PRIORITY,
  labelOf,
  type ClientStatus,
  type Segment,
} from "@/lib/domain";
import { daysUntil, formatDate } from "@/lib/format";
import { clientFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canWriteSales } from "@/lib/rbac";
import { formOptions } from "@/server/options";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

type Search = { segment?: string; status?: string; lista?: string; q?: string };

const STATUS_TONE: Record<ClientStatus, "neutral" | "outline" | "dark" | "accent" | "good"> = {
  CEL: "outline",
  KONTAKT: "neutral",
  ROZMOWY: "accent",
  KLIENT: "dark",
  NIEAKTYWNY: "outline",
};

export default async function ClientsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireModule("clients");
  const sp = await searchParams;
  const segment = SEGMENTS.includes(sp.segment as Segment) ? (sp.segment as Segment) : undefined;
  const status = CLIENT_STATUSES.includes(sp.status as ClientStatus) ? (sp.status as ClientStatus) : undefined;
  const targetList = sp.lista === "1";
  const q = sp.q?.trim() || undefined;

  const [clients, counts, options] = await Promise.all([
    prisma.client.findMany({
      where: {
        ...(segment ? { segment } : {}),
        ...(status ? { status } : { status: { not: "NIEAKTYWNY" } }),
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
        _count: {
          select: {
            contacts: { where: { isActive: true } },
            opportunities: { where: { stage: { notIn: ["UMOWA", "PRZEGRANA", "REZYGNACJA"] } } },
          },
        },
      },
    }),
    prisma.client.groupBy({ by: ["segment"], where: { status: { not: "NIEAKTYWNY" } }, _count: { _all: true } }),
    formOptions(),
  ]);

  const qs = (patch: Partial<Search>) => {
    const next = { segment, status, lista: targetList ? "1" : undefined, q, ...patch };
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/clients?${s}` : "/clients";
  };

  return (
    <>
      <PageHeader
        eyebrow="Baza relacji"
        title="Klienci"
        description="Zamawiający i inwestorzy w czterech segmentach z prezentacji. B i C to priorytet 2027 — tam budujemy listę docelową outreachu."
        actions={
          canWriteSales(user.role) && (
            <div className="flex flex-wrap gap-2">
              <ClientImport />
              <FormDialog
                title="Nowy klient"
                trigger="+ Nowy klient"
                fields={clientFields(options)}
                initial={{ status: "CEL", ownerId: user.id }}
                url="/api/clients"
                redirectTo="/clients/{id}"
                successMessage="Klient dodany"
              />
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
                {SEGMENT_PRIORITY[s]} · {counts.find((c) => c.segment === s)?._count._all ?? 0} aktywnych
              </span>
            </span>
          </Link>
        ))}
      </div>

      <form action="/clients" className="mb-4 flex flex-wrap items-end gap-2">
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
            <option value="">Aktywni (bez nieaktywnych)</option>
            {CLIENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {CLIENT_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 pb-2 text-[13px]">
          <input type="checkbox" name="lista" value="1" defaultChecked={targetList} className="h-4 w-4 accent-black" />
          Tylko lista docelowa
        </label>
        <button type="submit" className="btn btn-secondary">
          Filtruj
        </button>
        {(segment || status || targetList || q) && (
          <Link href="/clients" className="btn btn-ghost">
            Wyczyść
          </Link>
        )}
      </form>

      {clients.length === 0 ? (
        <EmptyState title="Brak klientów dla tych filtrów" />
      ) : (
        <div className="overflow-x-auto rounded-[3px] border border-line bg-surface">
          <table className="tbl">
            <thead>
              <tr>
                <th>Klient</th>
                <th>Typ</th>
                <th>Status</th>
                <th>Miasto</th>
                <th className="num">Osoby</th>
                <th className="num">Otwarte szanse</th>
                <th>Ostatni kontakt</th>
                <th>Opiekun</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => {
                const ago = c.lastContactAt ? -(daysUntil(c.lastContactAt) ?? 0) : null;
                return (
                  <tr key={c.id}>
                    <td>
                      <span className="flex items-center gap-2">
                        <SegmentTag segment={c.segment} title={labelOf(SEGMENT_LABEL, c.segment)} />
                        <Link href={`/clients/${c.id}`} className="font-semibold hover:underline">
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
                    <td>
                      <Pill tone={STATUS_TONE[c.status as ClientStatus] ?? "outline"}>{labelOf(CLIENT_STATUS_LABEL, c.status)}</Pill>
                    </td>
                    <td className="text-ink-soft">{c.city ?? c.region ?? "—"}</td>
                    <td className="num">{c._count.contacts}</td>
                    <td className="num">{c._count.opportunities || "—"}</td>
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
        {clients.length} {clients.length === 300 ? "(pokazano pierwsze 300)" : "pozycji"}
      </p>
    </>
  );
}
