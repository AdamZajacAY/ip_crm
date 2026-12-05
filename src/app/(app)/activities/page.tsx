import Link from "next/link";
import { ActivityList } from "@/components/activities/ActivityList";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, PageHeader, Tabs } from "@/components/ui/primitives";
import { ACTIVITY_KINDS, ACTIVITY_KIND_LABEL, type ActivityKind } from "@/lib/domain";
import { addDays, dayKey, warsawMidnight } from "@/lib/format";
import { activityFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canWriteSales } from "@/lib/rbac";
import { activityScopeWhere } from "@/server/access";
import { activitySelect, toActivityItem } from "@/server/activityView";
import { formOptions } from "@/server/options";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

type Search = { widok?: string; kto?: string; rodzaj?: string };

export default async function ActivitiesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireModule("activities");
  const sp = await searchParams;
  const view = sp.widok === "zrobione" ? "zrobione" : "otwarte";
  const salesWriter = canWriteSales(user.role);
  const all = salesWriter && sp.kto === "wszyscy";
  const kind = ACTIVITY_KINDS.includes(sp.rodzaj as ActivityKind) ? (sp.rodzaj as ActivityKind) : undefined;
  const now = new Date();
  const todayStart = warsawMidnight(dayKey(now));
  const tomorrow = warsawMidnight(dayKey(addDays(todayStart, 1.5)));
  const weekAhead = addDays(todayStart, 8);

  const scope = all ? activityScopeWhere(user) : { ownerId: user.id };
  const where = { ...scope, ...(kind ? { kind } : {}) };

  const [rows, options] = await Promise.all([
    view === "otwarte"
      ? prisma.activity.findMany({
          where: { ...where, completedAt: null },
          orderBy: [{ dueAt: { sort: "asc", nulls: "last" } }],
          take: 200,
          select: activitySelect,
        })
      : prisma.activity.findMany({
          where: { ...where, completedAt: { gte: addDays(now, -30) } },
          orderBy: { completedAt: "desc" },
          take: 200,
          select: activitySelect,
        }),
    formOptions(),
  ]);

  const items = rows.map((a) => ({ row: a, item: toActivityItem(a, user, now) }));
  const groups =
    view === "otwarte"
      ? [
          { key: "overdue", title: "Po terminie", items: items.filter((x) => x.item.overdue) },
          {
            key: "today",
            title: "Dziś",
            items: items.filter((x) => !x.item.overdue && x.row.dueAt && x.row.dueAt < tomorrow),
          },
          {
            key: "week",
            title: "Najbliższy tydzień",
            items: items.filter((x) => x.row.dueAt && x.row.dueAt >= tomorrow && x.row.dueAt < weekAhead),
          },
          { key: "later", title: "Później", items: items.filter((x) => x.row.dueAt && x.row.dueAt >= weekAhead) },
          { key: "nodate", title: "Bez terminu", items: items.filter((x) => !x.row.dueAt) },
        ]
      : [{ key: "done", title: "Zrobione w ostatnich 30 dniach", items }];

  const qs = (patch: Partial<Search>) => {
    const next = { widok: view === "zrobione" ? "zrobione" : undefined, kto: all ? "wszyscy" : undefined, rodzaj: kind, ...patch };
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/activities?${s}` : "/activities";
  };

  return (
    <>
      <PageHeader
        eyebrow="Następne kroki"
        title="Aktywności"
        description="Spotkania, rozmowy, follow-upy i zadania. Odhaczona rozmowa lub spotkanie przesuwa datę ostatniego kontaktu klienta i osoby."
        actions={
          <FormDialog
            title="Nowa aktywność"
            trigger="+ Nowa aktywność"
            fields={activityFields(options, { fixed: {}, salesWriter })}
            initial={{ kind: "FOLLOW_UP", ownerId: user.id }}
            url="/api/activities"
            successMessage="Dodano"
          />
        }
      />

      <Tabs
        active={view}
        items={[
          { key: "otwarte", label: "Do zrobienia", href: qs({ widok: undefined }) },
          { key: "zrobione", label: "Zrobione", href: qs({ widok: "zrobione" }) },
        ]}
      />

      <div className="mb-5 flex flex-wrap items-center gap-1.5 text-[12.5px]">
        {salesWriter && (
          <>
            <span className="eyebrow mr-1">Kto</span>
            <Chip href={qs({ kto: undefined })} active={!all}>
              Moje
            </Chip>
            <Chip href={qs({ kto: "wszyscy" })} active={all}>
              Cały zespół
            </Chip>
          </>
        )}
        <span className="eyebrow ml-3 mr-1">Rodzaj</span>
        <Chip href={qs({ rodzaj: undefined })} active={!kind}>
          Wszystkie
        </Chip>
        {ACTIVITY_KINDS.map((k) => (
          <Chip key={k} href={qs({ rodzaj: k })} active={kind === k}>
            {ACTIVITY_KIND_LABEL[k]}
          </Chip>
        ))}
      </div>

      <div className="space-y-6">
        {groups
          .filter((g) => g.items.length > 0 || g.key === "today" || g.key === "done")
          .map((g) => (
            <Card key={g.key} title={g.title} description={`${g.items.length}`}>
              <ActivityList
                items={g.items.map((x) => x.item)}
                options={options}
                salesWriter={salesWriter}
                empty={g.key === "today" ? "Na dziś nic nie zaplanowano." : "Brak."}
              />
            </Card>
          ))}
      </div>
    </>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-[2px] border px-2 py-1 font-semibold ${active ? "border-ink bg-ink text-white" : "border-line hover:border-ink"}`}
    >
      {children}
    </Link>
  );
}
