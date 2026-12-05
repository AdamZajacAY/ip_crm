import Link from "next/link";
import type { ReactNode } from "react";
import { AutoSync } from "@/components/finance/DrivePanel";
import { PageHeader, Pill, Tabs } from "@/components/ui/primitives";
import type { Tone } from "@/lib/finance/insights";
import { BASE_SCENARIO, PRESET_SCENARIOS, sameScenario, scenarioToQuery, type PresetKey, type Scenario } from "@/lib/finance/model";
import { formatDateTime } from "@/lib/format";

export type FinanceTab = "przeglad" | "prognoza" | "budzety" | "projekty" | "koszty" | "kontrola" | "import";

const TABS: { key: FinanceTab; path: string; label: string; scenario: boolean }[] = [
  { key: "przeglad", path: "/finance", label: "Przegląd", scenario: true },
  { key: "prognoza", path: "/finance/prognoza", label: "Prognoza i scenariusze", scenario: true },
  { key: "budzety", path: "/finance/budzety", label: "Budżety", scenario: false },
  { key: "projekty", path: "/finance/projekty", label: "Projekty i pipeline", scenario: true },
  { key: "koszty", path: "/finance/koszty", label: "Koszty i zespół", scenario: false },
  { key: "kontrola", path: "/finance/kontrola", label: "Kontrola danych", scenario: false },
  { key: "import", path: "/finance/import", label: "Import i Dysk Google", scenario: false },
];

/** Adres w module z rokiem i scenariuszem (scenariusz tylko tam, gdzie zmienia liczby). */
export function financeHref(path: string, year: number | null, scenario: Scenario = BASE_SCENARIO): string {
  const q = new URLSearchParams();
  if (year) q.set("rok", String(year));
  if (TABS.find((t) => t.path === path)?.scenario !== false) {
    for (const [k, v] of Object.entries(scenarioToQuery(scenario))) q.set(k, v);
  }
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

export function FinanceShell({
  tab,
  years,
  year,
  scenario,
  preset,
  checksCount,
  source,
  autoSync,
  children,
}: {
  tab: FinanceTab;
  years: number[];
  year: number | null;
  scenario: Scenario;
  preset: PresetKey | null;
  checksCount?: number;
  source?: { kind: string | null; name: string | null; at: Date | null; by: string | null } | null;
  autoSync: boolean;
  children: ReactNode;
}) {
  const current = TABS.find((t) => t.key === tab)!;
  return (
    <>
      <PageHeader
        eyebrow="Budżet, gotówka, prognoza"
        title={year ? `Finanse ${year}` : "Finanse"}
        description={
          source?.at ? (
            <>
              Dane z pliku <strong>{source.name ?? "—"}</strong>
              {source.kind === "DYSK_GOOGLE" ? " (Dysk Google)" : ""}, wczytane {formatDateTime(source.at)}
              {source.by ? ` przez ${source.by}` : ""}. Wyniki CRM liczy sam z danych wejściowych — błąd formuły w arkuszu ich nie psuje.
            </>
          ) : (
            "Budżet roczny: wpływy z projektów, koszty, wynik i saldo gotówki miesiąc po miesiącu, z prognozą i kontrolą danych."
          )
        }
        actions={
          years.length > 1 ? (
            <nav className="flex gap-1" aria-label="Rok budżetu">
              {years.map((y) => (
                <Link key={y} href={financeHref(current.path, y, scenario)} className={`btn btn-sm ${y === year ? "btn-primary" : "btn-secondary"}`}>
                  {y}
                </Link>
              ))}
            </nav>
          ) : undefined
        }
      />
      {autoSync && year && <AutoSync year={year} />}
      <Tabs
        active={tab}
        items={TABS.map((t) => ({
          key: t.key,
          href: financeHref(t.path, year, scenario),
          label: t.key === "kontrola" && checksCount ? `${t.label} (${checksCount})` : t.label,
        }))}
      />
      {current.scenario && year && <ScenarioBar path={current.path} year={year} scenario={scenario} preset={preset} />}
      {children}
    </>
  );
}

/** Jeden wiersz filtrów nad wszystkim, co zmienia scenariusz. */
function ScenarioBar({ path, year, scenario, preset }: { path: string; year: number; scenario: Scenario; preset: PresetKey | null }) {
  const link = (next: Partial<Scenario>) => financeHref(path, year, { ...scenario, ...next });
  const chip = (active: boolean, href: string, label: string, title?: string) => (
    <Link
      key={href + label}
      href={href}
      title={title}
      scroll={false}
      className={`rounded-[2px] px-2 py-1 text-[12px] font-semibold ${active ? "bg-accent text-black" : "text-ink-soft hover:bg-surface-3 hover:text-ink"}`}
    >
      {label}
    </Link>
  );
  const nowe = scenario.newCertain ? "pewne" : String(Math.round(scenario.newFactor * 100));
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[3px] border border-line bg-surface px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-1">
        <span className="eyebrow mr-1">Scenariusz</span>
        {(Object.keys(PRESET_SCENARIOS) as PresetKey[]).map((k) =>
          chip(
            preset === k,
            financeHref(path, year, { ...PRESET_SCENARIOS[k].scenario, netOfVat: scenario.netOfVat }),
            PRESET_SCENARIOS[k].label,
            PRESET_SCENARIOS[k].hint,
          ),
        )}
        {!preset && !sameScenario(scenario, { ...BASE_SCENARIO, netOfVat: scenario.netOfVat }) && <Pill tone="outline">własny</Pill>}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="eyebrow mr-1">Opóźnienie płatności</span>
        {[0, 1, 2, 3].map((d) => chip(scenario.extraDelay === d, link({ extraDelay: d }), d === 0 ? "brak" : `+${d} mies.`))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="eyebrow mr-1">Nowe projekty</span>
        {chip(nowe === "0", link({ newFactor: 0, newCertain: false }), "pomiń")}
        {chip(nowe === "50", link({ newFactor: 0.5, newCertain: false }), "½ szansy")}
        {chip(nowe === "100", link({ newFactor: 1, newCertain: false }), "jak w budżecie")}
        {chip(nowe === "pewne", link({ newCertain: true }), "pewne")}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="eyebrow mr-1">Kwoty</span>
        {chip(!scenario.netOfVat, link({ netOfVat: false }), "jak w arkuszu")}
        {chip(scenario.netOfVat, link({ netOfVat: true }), "netto (÷1,23 przy VAT)")}
      </div>
    </div>
  );
}

const TONE_ICON: Record<Tone, string> = { crit: "✕", warn: "!", good: "✓", info: "i" };
const TONE_CLASS: Record<Tone, string> = {
  crit: "bg-crit-soft text-crit",
  warn: "bg-warn-soft text-warn",
  good: "bg-good-soft text-good",
  info: "bg-surface-2 text-ink",
};

export function ToneIcon({ tone }: { tone: Tone }) {
  return (
    <span
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] text-[11px] font-bold ${TONE_CLASS[tone]}`}
      aria-hidden="true"
    >
      {TONE_ICON[tone]}
    </span>
  );
}

/** Liczba z podpisem i stanem (ikona + kolor, nigdy sam kolor). */
export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) {
  return (
    <div className="flex h-full flex-col gap-2 rounded-[3px] border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12.5px] font-medium leading-snug text-ink-soft">{label}</p>
        {tone && <ToneIcon tone={tone} />}
      </div>
      <p className="text-[24px] font-semibold leading-none tracking-[-0.02em]">{value}</p>
      {hint && <p className="text-[11.5px] text-muted">{hint}</p>}
    </div>
  );
}
