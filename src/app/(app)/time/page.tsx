import Link from "next/link";
import { WeekColumns } from "@/components/charts/charts";
import { ActionButton } from "@/components/ui/ActionButton";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, Figure, Meter, PageHeader } from "@/components/ui/primitives";
import { ROLE_LABEL, TIME_BUDGET, TIME_CATEGORIES, TIME_CATEGORY_HINT, TIME_CATEGORY_LABEL, labelOf, type Role } from "@/lib/domain";
import { addDays, dayKey, elapsedShare, formatDate, formatHours, inPeriod, lastWeeks, toDateInput, warsawMidnight, weekOf } from "@/lib/format";
import { timeFields } from "@/lib/forms";
import { KPI_BY_KEY, evaluateKpi } from "@/lib/kpi";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/server/session";

export const dynamic = "force-dynamic";

type Search = { tydzien?: string; osoba?: string };

const TOTAL_BUDGET = Object.values(TIME_BUDGET).reduce((s, h) => s + h, 0);

export default async function TimePage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireModule("time");
  const sp = await searchParams;
  const now = new Date();
  const anchor = sp.tydzien && /^\d{4}-\d{2}-\d{2}$/.test(sp.tydzien) ? addDays(warsawMidnight(sp.tydzien), 0.5) : now;
  const week = weekOf(anchor);
  const isCurrent = week.key === weekOf(now).key;

  const people = await prisma.user.findMany({
    where: { isActive: true, OR: [{ role: "PARTNER" }, { id: user.id }] },
    orderBy: { fullName: "asc" },
    select: { id: true, fullName: true, role: true },
  });
  const canViewOthers = user.role === "ADMIN" || user.role === "COO";
  const personId = canViewOthers && sp.osoba && people.some((p) => p.id === sp.osoba) ? sp.osoba : user.id;
  const person = people.find((p) => p.id === personId) ?? { id: user.id, fullName: user.fullName, role: user.role };
  const own = personId === user.id;

  const weeks = lastWeeks(8, week.end > now ? now : addDays(week.end, -0.5));
  const [entries, history] = await Promise.all([
    prisma.salesTimeEntry.findMany({
      where: { userId: personId, date: { gte: week.start, lt: week.end } },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    }),
    prisma.salesTimeEntry.findMany({
      where: { userId: personId, date: { gte: weeks[0].start, lt: weeks[weeks.length - 1].end } },
      select: { date: true, hours: true },
    }),
  ]);

  const byCategory = Object.fromEntries(
    TIME_CATEGORIES.map((c) => [c, entries.filter((e) => e.category === c).reduce((s, e) => s + e.hours, 0)]),
  ) as Record<string, number>;
  const total = entries.reduce((s, e) => s + e.hours, 0);
  const elapsed = isCurrent ? elapsedShare(week, now) : 1;
  const weekly = weeks.map((w) => history.filter((h) => inPeriod(h.date, w)).reduce((s, h) => s + h.hours, 0));

  const link = (patch: Partial<Search>) => {
    const next = { tydzien: isCurrent ? undefined : week.key, osoba: own ? undefined : personId, ...patch };
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/time?${s}` : "/time";
  };

  return (
    <>
      <PageHeader
        eyebrow="Budżet czasu"
        title="Czas sprzedaży"
        description="12 godzin tygodniowo, około 30% czasu wspólnika ds. komercji. Wpis zajmuje kilka sekund — bez niego nie wiemy, czy problemem jest czas, czy skuteczność."
        actions={
          own && (
            <FormDialog
              title="Wpis czasu"
              trigger="+ Wpisz czas"
              fields={timeFields()}
              initial={{ date: toDateInput(isCurrent ? now : week.start), category: "SPOTKANIA" }}
              url="/api/time"
              successMessage="Zapisano"
            />
          )
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={link({ tydzien: dayKey(addDays(week.start, -6)) })} className="btn btn-ghost btn-sm" aria-label="Poprzedni tydzień">
            ←
          </Link>
          <p className="text-[15px] font-semibold">{week.label}</p>
          {!isCurrent && (
            <Link href={link({ tydzien: dayKey(addDays(week.start, 8)) })} className="btn btn-ghost btn-sm" aria-label="Następny tydzień">
              →
            </Link>
          )}
          {!isCurrent && (
            <Link href={link({ tydzien: undefined })} className="link text-[12.5px]">
              bieżący tydzień
            </Link>
          )}
        </div>
        {canViewOthers && people.length > 1 && (
          <form action="/time" className="flex items-center gap-2">
            {!isCurrent && <input type="hidden" name="tydzien" value={week.key} />}
            <label htmlFor="osoba" className="eyebrow">
              Osoba
            </label>
            <select id="osoba" name="osoba" defaultValue={personId} className="field w-auto">
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} · {labelOf(ROLE_LABEL, p.role as Role)}
                </option>
              ))}
            </select>
            <button type="submit" className="btn btn-secondary btn-sm">
              Pokaż
            </button>
          </form>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card title={`Budżet tygodnia · ${person.fullName}`} description={`${formatHours(total)} z ${formatHours(TOTAL_BUDGET)}`}>
            <ul className="space-y-4">
              {TIME_CATEGORIES.map((c) => {
                const spent = byCategory[c] ?? 0;
                const budget = TIME_BUDGET[c];
                const def = { ...KPI_BY_KEY.hours_week, target: budget };
                const { status, expected } = evaluateKpi(def, spent, budget, elapsed);
                return (
                  <li key={c}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
                      <span>
                        <span className="font-semibold">{TIME_CATEGORY_LABEL[c]}</span>
                        <span className="ml-2 text-[12px] text-muted">{TIME_CATEGORY_HINT[c]}</span>
                      </span>
                      <span className="tabular-nums">
                        <span className="font-semibold">{formatHours(spent)}</span>
                        <span className="text-muted"> / {formatHours(budget)}</span>
                      </span>
                    </div>
                    <Meter value={spent} target={budget} expected={isCurrent ? expected : undefined} status={total === 0 ? "NONE" : status} label={TIME_CATEGORY_LABEL[c]} />
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card title="Wpisy w tym tygodniu" padded={false}>
            {entries.length === 0 ? (
              <p className="px-5 py-4 text-[13px] text-muted">Brak wpisów.</p>
            ) : (
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Dzień</th>
                    <th>Kategoria</th>
                    <th className="num">Godziny</th>
                    <th>Notatka</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap">{formatDate(e.date)}</td>
                      <td>{labelOf(TIME_CATEGORY_LABEL, e.category)}</td>
                      <td className="num">{formatHours(e.hours)}</td>
                      <td className="text-ink-soft">{e.note ?? ""}</td>
                      <td className="text-right">
                        {(own || user.role === "ADMIN") && (
                          <ActionButton url={`/api/time/${e.id}`} method="DELETE" variant="ghost" confirm="Usunąć wpis?" success="Usunięto" title="Usuń">
                            ✕
                          </ActionButton>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>

        <aside className="space-y-6">
          <Card title="Ostatnie 8 tygodni" description="Suma godzin na sprzedaż; przerywana linia = 12 h">
            <div className="pt-2">
              <WeekColumns values={weekly} target={TOTAL_BUDGET} labels={weeks.map((w) => w.label)} format={(v) => formatHours(v)} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4">
              <Figure label="Średnio" value={formatHours(weekly.reduce((s, h) => s + h, 0) / weekly.length)} hint="na tydzień" />
              <Figure label="Tygodnie ≥ 12 h" value={`${weekly.filter((h) => h >= TOTAL_BUDGET).length} z ${weekly.length}`} />
            </div>
          </Card>
          <Card title="Skąd 12 godzin">
            <p className="text-[12.5px] leading-relaxed text-ink-soft">
              Budżet z prezentacji: spotkania 4 h, outreach 3 h, publikacje 2,5 h, rekomendacje 1 h, konferencje 1 h, newsletter
              0,5 h. Wskaźnik „godziny na sprzedaż” w rytmie tygodniowym liczy wpisy osób z rolą wspólnika.
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
