import Link from "next/link";
import { ActivityList } from "@/components/activities/ActivityList";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, PageHeader, Tabs } from "@/components/ui/primitives";
import { ACTIVITY_SECTION, ACTIVITY_SECTIONS, type ActivitySection } from "@/lib/domain";
import { addDays, dayKey, warsawMidnight } from "@/lib/format";
import { activityFields } from "@/lib/forms";
import { prisma } from "@/lib/prisma";
import { canWriteSales } from "@/lib/rbac";
import { activityScopeWhere } from "@/server/access";
import { activitySelect, toActivityItem } from "@/server/activityView";
import { formOptions } from "@/server/options";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

type Search = { sekcja?: string; widok?: string; kto?: string };

export default async function ActivitiesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireModule("activities");
  const sp = await searchParams;
  const section: ActivitySection = ACTIVITY_SECTIONS.includes(sp.sekcja as ActivitySection) ? (sp.sekcja as ActivitySection) : "wszystkie";
  const def = ACTIVITY_SECTION[section];
  const hasDoneView = section !== "cykliczne" && section !== "archiwum";
  const view = hasDoneView && sp.widok === "zrobione" ? "zrobione" : "otwarte";
  const salesWriter = canWriteSales(user.role);
  const all = salesWriter && sp.kto === "wszyscy";
  const now = new Date();
  const todayStart = warsawMidnight(dayKey(now));
  const tomorrow = warsawMidnight(dayKey(addDays(todayStart, 1.5)));
  const weekAhead = addDays(todayStart, 8);

  const scope = all ? activityScopeWhere(user) : { ownerId: user.id };
  const sectionWhere =
    section === "archiwum"
      ? { archivedAt: { not: null } }
      : section === "cykliczne"
        ? { archivedAt: null, recurrence: { not: null } }
        : { archivedAt: null, ...(def.kinds ? { kind: { in: [...def.kinds] } } : {}) };
  const where = { ...scope, ...sectionWhere };
  const openWhere = { ...scope, completedAt: null, archivedAt: null };

  const [rows, byKind, recurring, archived, options] = await Promise.all([
    section === "archiwum"
      ? prisma.activity.findMany({ where, orderBy: { archivedAt: "desc" }, take: 200, select: activitySelect })
      : view === "otwarte"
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
    prisma.activity.groupBy({ by: ["kind"], where: openWhere, _count: { _all: true } }),
    prisma.activity.count({ where: { ...openWhere, recurrence: { not: null } } }),
    prisma.activity.count({ where: { ...scope, archivedAt: { not: null } } }),
    formOptions(),
  ]);

  const openCount = (s: ActivitySection) => {
    if (s === "cykliczne") return recurring;
    if (s === "archiwum") return archived;
    const kinds = ACTIVITY_SECTION[s].kinds;
    return byKind.filter((k) => !kinds || kinds.includes(k.kind as never)).reduce((sum, k) => sum + k._count._all, 0);
  };

  const items = rows.map((a) => ({ row: a, item: toActivityItem(a, user, now) }));
  const groups =
    section === "archiwum"
      ? [{ key: "archive", title: "W archiwum", items }]
      : section === "cykliczne"
        ? [{ key: "series", title: "Aktywne serie — najbliższe wystąpienie", items }]
        : view === "otwarte"
          ? [
              { key: "overdue", title: section === "spotkania" ? "Nieodhaczone po terminie" : "Po terminie", items: items.filter((x) => x.item.overdue) },
              { key: "today", title: "Dziś", items: items.filter((x) => !x.item.overdue && x.row.dueAt && x.row.dueAt < tomorrow) },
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
    const next = {
      sekcja: section === "wszystkie" ? undefined : section,
      widok: view === "zrobione" ? "zrobione" : undefined,
      kto: all ? "wszyscy" : undefined,
      ...patch,
    };
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/activities?${s}` : "/activities";
  };

  const emptyText: Record<string, string> = {
    today: "Na dziś nic nie zaplanowano.",
    done: "Nic nie odhaczono w ostatnich 30 dniach.",
    series: "Brak zadań cyklicznych — dodaj np. cotygodniowy przegląd lejka.",
    archive: "Archiwum jest puste.",
  };

  return (
    <>
      <PageHeader
        title="Aktywności"
        actions={
          section !== "archiwum" && (
            <FormDialog
              title={def.newLabel.replace("+ ", "")}
              trigger={def.newLabel}
              fields={activityFields(options, { fixed: {}, salesWriter })}
              initial={{ kind: def.newKind, ownerId: user.id, ...(section === "cykliczne" ? { recurrence: "TYGODNIOWO", date: dayKey(now) } : {}) }}
              url="/api/activities"
              successMessage="Dodano"
            />
          )
        }
      />

      <Tabs
        active={section}
        items={ACTIVITY_SECTIONS.map((s) => {
          const n = openCount(s);
          return {
            key: s,
            label: n ? `${ACTIVITY_SECTION[s].label} (${n})` : ACTIVITY_SECTION[s].label,
            href: qs({ sekcja: s === "wszystkie" ? undefined : s, widok: undefined }),
          };
        })}
      />

      <div className="mb-5 flex flex-wrap items-center gap-1.5 text-[12.5px]">
        {hasDoneView && (
          <>
            <Chip href={qs({ widok: undefined })} active={view === "otwarte"}>
              Do zrobienia
            </Chip>
            <Chip href={qs({ widok: "zrobione" })} active={view === "zrobione"}>
              Zrobione
            </Chip>
          </>
        )}
        {salesWriter && (
          <>
            <span className={`eyebrow mr-1 ${hasDoneView ? "ml-3" : ""}`}>Kto</span>
            <Chip href={qs({ kto: undefined })} active={!all}>
              Moje
            </Chip>
            <Chip href={qs({ kto: "wszyscy" })} active={all}>
              Cały zespół
            </Chip>
          </>
        )}
      </div>

      <div className="space-y-6">
        {groups
          .filter((g) => g.items.length > 0 || ["today", "done", "series", "archive"].includes(g.key))
          .map((g) => (
            <Card key={g.key} title={g.title} description={`${g.items.length}`}>
              <ActivityList
                items={g.items.map((x) => x.item)}
                options={options}
                salesWriter={salesWriter}
                empty={emptyText[g.key] ?? "Brak."}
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
