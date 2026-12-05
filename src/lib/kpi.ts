/**
 * Katalog wskaźników IP CRM. Wartości są liczone z danych przy każdym odczycie
 * (zasada „liczone, nie wpisywane"); w bazie zapisujemy wyłącznie cele, które
 * zarząd zmienił względem prezentacji.
 */

export type KpiUnit = "COUNT" | "PERCENT" | "HOURS" | "DAYS";
export type KpiCadence = "WEEK" | "MONTH" | "QUARTER" | "YEAR" | "NOW";
/**
 * CUMULATIVE — narasta w okresie, oceniany po tempie (połowa tygodnia = połowa celu).
 * BUILDUP — stan budowany przez rok (np. lista subskrybentów), też po tempie roku.
 * RATE — odsetek albo średnia, porównywany wprost z celem.
 * LEVEL — stan na dziś, porównywany wprost z celem.
 */
export type KpiKind = "CUMULATIVE" | "BUILDUP" | "RATE" | "LEVEL";
export type KpiGroup = "WEEKLY" | "FUNNEL" | "SOURCES";

export type KpiDef = {
  key: string;
  label: string;
  unit: KpiUnit;
  cadence: KpiCadence;
  kind: KpiKind;
  direction: "UP" | "DOWN";
  target: number;
  group: KpiGroup;
  source: string;
  owner: string;
  note?: string;
};

export const KPI_DEFS: readonly KpiDef[] = [
  // ── Tygodniowy rytm sprzedaży (slajd 12) ──
  {
    key: "invites_week",
    label: "Zaproszenia LinkedIn",
    unit: "COUNT",
    cadence: "WEEK",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 20,
    group: "WEEKLY",
    source: "Outreach",
    owner: "Wspólnik ds. komercji",
  },
  {
    key: "invites_accept",
    label: "Przyjęte zaproszenia",
    unit: "PERCENT",
    cadence: "WEEK",
    kind: "RATE",
    direction: "UP",
    target: 40,
    group: "WEEKLY",
    source: "Outreach",
    owner: "Wspólnik ds. komercji",
    note: "Z zaproszeń wysłanych w ostatnich 4 tygodniach. Założenie startowe do korekty po 8 tygodniach.",
  },
  {
    key: "talks_new_week",
    label: "Rozmowy z nowymi kontaktami",
    unit: "COUNT",
    cadence: "WEEK",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 3,
    group: "WEEKLY",
    source: "Wszystkie",
    owner: "Wspólnik ds. komercji",
  },
  {
    key: "meetings_week",
    label: "Spotkania",
    unit: "COUNT",
    cadence: "WEEK",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 1,
    group: "WEEKLY",
    source: "Wszystkie",
    owner: "Wspólnik ds. komercji",
  },
  {
    key: "followups_week",
    label: "Follow-upy w terminie",
    unit: "PERCENT",
    cadence: "WEEK",
    kind: "RATE",
    direction: "UP",
    target: 100,
    group: "WEEKLY",
    source: "Wszystkie",
    owner: "Wspólnik ds. komercji",
    note: "Follow-upy z listy aktywności i kroki sekwencji outreach z terminem w tym tygodniu.",
  },
  {
    key: "posts_week",
    label: "Posty na LinkedIn",
    unit: "COUNT",
    cadence: "WEEK",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 2,
    group: "WEEKLY",
    source: "Publikacje",
    owner: "Wspólnik ds. komercji",
  },
  {
    key: "hours_week",
    label: "Godziny wspólnika na sprzedaż i marketing",
    unit: "HOURS",
    cadence: "WEEK",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 12,
    group: "WEEKLY",
    source: "Wszystkie",
    owner: "Wspólnik ds. komercji",
  },
  {
    key: "gate_3d",
    label: "Nowe ogłoszenia z kartą go/no-go w 3 dni",
    unit: "PERCENT",
    cadence: "WEEK",
    kind: "RATE",
    direction: "UP",
    target: 100,
    group: "WEEKLY",
    source: "Przetargi, konkursy",
    owner: "COO",
  },
  {
    key: "referrals_month",
    label: "Polecenia zanotowane w CRM",
    unit: "COUNT",
    cadence: "MONTH",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 1,
    group: "WEEKLY",
    source: "Rekomendacje",
    owner: "COO + kierownicy projektów",
  },

  // ── Lejek relacyjnej ścieżki w segmentach B i C (slajd 11) ──
  {
    key: "meetings_year",
    label: "Spotkania z zamawiającymi B i C",
    unit: "COUNT",
    cadence: "YEAR",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 48,
    group: "FUNNEL",
    source: "Wszystkie",
    owner: "Wspólnik ds. komercji · 4 miesięcznie",
  },
  {
    key: "analyses_year",
    label: "Analizy chłonności",
    unit: "COUNT",
    cadence: "YEAR",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 20,
    group: "FUNNEL",
    source: "Ścieżka relacyjna",
    owner: "Szefowie zespołów · 2 miesięcznie",
  },
  {
    key: "contracts_year",
    label: "Umowy z relacyjnej ścieżki",
    unit: "COUNT",
    cadence: "YEAR",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 6,
    group: "FUNNEL",
    source: "Ścieżka relacyjna",
    owner: "Wspólnik ds. komercji · 1 na 2 miesiące",
  },
  {
    key: "conv_meeting_analysis",
    label: "Spotkania kończące się analizą chłonności",
    unit: "PERCENT",
    cadence: "YEAR",
    kind: "RATE",
    direction: "UP",
    target: 42,
    group: "FUNNEL",
    source: "Ścieżka relacyjna",
    owner: "Wspólnik ds. komercji",
    note: "Konwersje wynikają z celów OKR na 2027 i są założeniem do weryfikacji.",
  },
  {
    key: "conv_analysis_contract",
    label: "Analizy zamienione w umowę",
    unit: "PERCENT",
    cadence: "YEAR",
    kind: "RATE",
    direction: "UP",
    target: 30,
    group: "FUNNEL",
    source: "Ścieżka relacyjna",
    owner: "Wspólnik ds. komercji",
  },
  {
    key: "cycle_days",
    label: "Cykl od leada do umowy",
    unit: "DAYS",
    cadence: "YEAR",
    kind: "RATE",
    direction: "DOWN",
    target: 120,
    group: "FUNNEL",
    source: "Ścieżka relacyjna",
    owner: "Wspólnik ds. komercji",
    note: "Typowy cykl u dewelopera to 1–4 miesiące. Średnia z umów z ostatnich 12 miesięcy.",
  },

  // ── Cele źródeł leadów (slajdy 5–8) ──
  {
    key: "reference_requests",
    label: "Oddane projekty z prośbą o referencję",
    unit: "PERCENT",
    cadence: "YEAR",
    kind: "RATE",
    direction: "UP",
    target: 100,
    group: "SOURCES",
    source: "Rekomendacje",
    owner: "COO + kierownicy projektów",
  },
  {
    key: "active_partners",
    label: "Aktywni partnerzy polecający",
    unit: "COUNT",
    cadence: "NOW",
    kind: "LEVEL",
    direction: "UP",
    target: 20,
    group: "SOURCES",
    source: "Rekomendacje",
    owner: "Wspólnik ds. komercji",
  },
  {
    key: "partner_contact_q",
    label: "Partnerzy z kontaktem w tym kwartale",
    unit: "PERCENT",
    cadence: "QUARTER",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 100,
    group: "SOURCES",
    source: "Rekomendacje",
    owner: "Wspólnik ds. komercji",
    note: "4× w roku kontakt z każdym partnerem — jedno pytanie: kto szuka teraz projektanta?",
  },
  {
    key: "target_list_c",
    label: "Deweloperzy na liście docelowej",
    unit: "COUNT",
    cadence: "NOW",
    kind: "LEVEL",
    direction: "UP",
    target: 30,
    group: "SOURCES",
    source: "LinkedIn outreach",
    owner: "COO",
  },
  {
    key: "target_list_b",
    label: "SIM i TBS na liście docelowej",
    unit: "COUNT",
    cadence: "NOW",
    kind: "LEVEL",
    direction: "UP",
    target: 15,
    group: "SOURCES",
    source: "LinkedIn outreach",
    owner: "COO",
  },
  {
    key: "case_studies_q",
    label: "Case studies w kwartale",
    unit: "COUNT",
    cadence: "QUARTER",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 3,
    group: "SOURCES",
    source: "LinkedIn publikacje",
    owner: "Wspólnik ds. komercji",
  },
  {
    key: "subscribers",
    label: "Subskrybenci newslettera z grupy docelowej",
    unit: "COUNT",
    cadence: "YEAR",
    kind: "BUILDUP",
    direction: "UP",
    target: 150,
    group: "SOURCES",
    source: "Newsletter",
    owner: "Wspólnik ds. komercji",
    note: "Tylko kontakty zapisane ze zgodą. Cel na koniec roku.",
  },
  {
    key: "newsletter_issues",
    label: "Wydania newslettera",
    unit: "COUNT",
    cadence: "YEAR",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 4,
    group: "SOURCES",
    source: "Newsletter",
    owner: "COO",
  },
  {
    key: "talks_year",
    label: "Wystąpienia na konferencjach",
    unit: "COUNT",
    cadence: "YEAR",
    kind: "CUMULATIVE",
    direction: "UP",
    target: 4,
    group: "SOURCES",
    source: "Konferencje",
    owner: "Wspólnik ds. komercji",
  },
  {
    key: "meetings_per_event",
    label: "Spotkania z jednego wydarzenia",
    unit: "COUNT",
    cadence: "YEAR",
    kind: "RATE",
    direction: "UP",
    target: 3,
    group: "SOURCES",
    source: "Konferencje",
    owner: "Wspólnik ds. komercji",
    note: "Średnia z wydarzeń odbytych w tym roku.",
  },
];

export const KPI_BY_KEY: Record<string, KpiDef> = Object.fromEntries(KPI_DEFS.map((d) => [d.key, d]));

export const KPI_GROUP_LABEL: Record<KpiGroup, string> = {
  WEEKLY: "Tygodniowy rytm sprzedaży",
  FUNNEL: "Lejek ścieżki relacyjnej (B i C)",
  SOURCES: "Cele źródeł leadów",
};

export const CADENCE_LABEL: Record<KpiCadence, string> = {
  WEEK: "tydzień",
  MONTH: "miesiąc",
  QUARTER: "kwartał",
  YEAR: "rok",
  NOW: "stan",
};

export type KpiStatus = "GOOD" | "WARN" | "CRIT" | "NONE";

export const KPI_STATUS_LABEL: Record<KpiStatus, string> = {
  GOOD: "Na celu",
  WARN: "Blisko celu",
  CRIT: "Poniżej celu",
  NONE: "Brak danych",
};

/**
 * Ocena wskaźnika. Narastające oceniamy po tempie — w połowie tygodnia każdy
 * cel sprzedażowy świeciłby się na czerwono (zasada ELEVATE OS).
 * `null` = brak danych, nigdy zero.
 */
export function evaluateKpi(
  def: KpiDef,
  value: number | null,
  target: number,
  elapsed: number,
): { status: KpiStatus; expected: number } {
  if (value === null || !Number.isFinite(value)) return { status: "NONE", expected: target };

  if (def.kind === "CUMULATIVE" || def.kind === "BUILDUP") {
    const expected = target * Math.min(Math.max(elapsed, 0), 1);
    if (expected <= 0 || value >= expected - 1e-9) return { status: "GOOD", expected };
    return { status: value >= expected * 0.7 ? "WARN" : "CRIT", expected };
  }

  if (def.direction === "DOWN") {
    if (value <= target) return { status: "GOOD", expected: target };
    return { status: value <= target * 1.25 ? "WARN" : "CRIT", expected: target };
  }
  if (value >= target - 1e-9) return { status: "GOOD", expected: target };
  return { status: value >= target * 0.8 ? "WARN" : "CRIT", expected: target };
}

export function formatKpiValue(unit: KpiUnit, value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const n = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 1 });
  switch (unit) {
    case "PERCENT":
      return `${Math.round(value)}%`;
    case "HOURS":
      return `${n.format(value)} h`;
    case "DAYS":
      return `${Math.round(value)} dni`;
    default:
      return n.format(value);
  }
}

export function formatKpiTarget(def: KpiDef, target: number): string {
  const prefix = def.direction === "DOWN" ? "≤ " : def.unit === "PERCENT" && target === 100 ? "" : "≥ ";
  const per = def.cadence === "MONTH" ? " / mies." : def.cadence === "QUARTER" ? " / kw." : "";
  return `${prefix}${formatKpiValue(def.unit, target)}${per}`;
}
