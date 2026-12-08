/**
 * Słowniki domenowe IP CRM — jedno źródło prawdy dla wartości trzymanych w bazie
 * jako String i dla etykiet w interfejsie (konwencja ELEVATE OS: słowniki w kodzie,
 * nie enumy bazy — łatwiej je zmienić bez migracji).
 *
 * Treść pochodzi z materiału dla zarządu „Skąd mają przychodzić nowi klienci"
 * (Etap Engineer, grudzień 2026).
 */

/** Etykieta w środku zdania: pierwsza litera mała, skróty (KRS, LinkedIn) bez zmian. */
export function lcFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export function labelOf<T extends string>(map: Record<T, string>, value: string | null | undefined): string {
  if (!value) return "—";
  return (map as Record<string, string>)[value] ?? value;
}

// ── Role ─────────────────────────────────────────────────────────────────────
export const ROLES = ["ADMIN", "PARTNER", "COO", "ARCHITEKT"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrator",
  PARTNER: "Wspólnik / zarząd",
  COO: "COO / koordynacja sprzedaży",
  ARCHITEKT: "Architekt / kierownik projektu",
};

// ── Segmenty klientów ────────────────────────────────────────────────────────
export const SEGMENTS = ["A", "B", "C", "D"] as const;
export type Segment = (typeof SEGMENTS)[number];

export const SEGMENT_LABEL: Record<Segment, string> = {
  A: "Zamawiający publiczni",
  B: "Mieszkalnictwo publiczne",
  C: "Deweloperzy średni",
  D: "Korporacyjni i instytucje",
};

export const SEGMENT_PRIORITY: Record<Segment, string> = {
  A: "Rdzeń · dziś działa",
  B: "Priorytet sprzedaży",
  C: "Priorytet sprzedaży",
  D: "Oportunistycznie",
};

export const SEGMENT_DESC: Record<Segment, string> = {
  A: "Miasta, gminy, instytucje kultury, szkoły. Decyduje naczelnik wydziału inwestycji i architekt miasta.",
  B: "SIM, TBS, miejskie spółki mieszkaniowe. Decyduje prezes spółki i wiceprezydent ds. inwestycji.",
  C: "1–5 inwestycji rocznie, działki śródmiejskie i zabytkowe. Decyduje właściciel lub dyrektor ds. przygotowania inwestycji.",
  D: "Siedziby firm, uczelnie, adaptacje zabytków. Decyduje zarząd lub kanclerz.",
};

/** Segmenty, w których firma nie ma dziś relacji — tam idzie najwięcej nowej pracy. */
export const PRIORITY_SEGMENTS: readonly Segment[] = ["B", "C"];

export const ORG_TYPES = [
  "MIASTO",
  "GMINA",
  "INSTYTUCJA_KULTURY",
  "SZKOLA",
  "SIM",
  "TBS",
  "SPOLKA_MIESZKANIOWA",
  "DEWELOPER",
  "FIRMA",
  "UCZELNIA",
  "INSTYTUCJA",
  "INNY",
] as const;
export type OrgType = (typeof ORG_TYPES)[number];

export const ORG_TYPE_LABEL: Record<OrgType, string> = {
  MIASTO: "Miasto",
  GMINA: "Gmina",
  INSTYTUCJA_KULTURY: "Instytucja kultury",
  SZKOLA: "Szkoła",
  SIM: "SIM",
  TBS: "TBS",
  SPOLKA_MIESZKANIOWA: "Miejska spółka mieszkaniowa",
  DEWELOPER: "Deweloper",
  FIRMA: "Firma (siedziba)",
  UCZELNIA: "Uczelnia",
  INSTYTUCJA: "Instytucja",
  INNY: "Inny",
};

/** Typ organizacji podpowiada segment przy zakładaniu klienta. */
export const ORG_TYPE_SEGMENT: Record<OrgType, Segment> = {
  MIASTO: "A",
  GMINA: "A",
  INSTYTUCJA_KULTURY: "A",
  SZKOLA: "A",
  SIM: "B",
  TBS: "B",
  SPOLKA_MIESZKANIOWA: "B",
  DEWELOPER: "C",
  FIRMA: "D",
  UCZELNIA: "D",
  INSTYTUCJA: "D",
  INNY: "D",
};

export const CLIENT_STATUSES = ["CEL", "KONTAKT", "ROZMOWY", "KLIENT", "NIEAKTYWNY"] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

export const CLIENT_STATUS_LABEL: Record<ClientStatus, string> = {
  CEL: "Na liście docelowej",
  KONTAKT: "Pierwszy kontakt",
  ROZMOWY: "W rozmowach",
  KLIENT: "Klient",
  NIEAKTYWNY: "Nieaktywny",
};

/**
 * Lead to jeszcze nie klient. Firma jest leadem (menu „Leady”), dopóki wygranej szansy
 * nie skonwertuje się na klienta — wtedy przechodzi do „Klientów”.
 */
export const LEAD_STATUSES = ["CEL", "KONTAKT", "ROZMOWY"] as const satisfies readonly ClientStatus[];
export type OrgArea = "leads" | "clients";
/** Nieaktywna firma zostaje u klientów, jeśli kiedyś podpisała umowę (byli klienci). */
export function orgArea(status: string, hasContract = false): OrgArea {
  return status === "KLIENT" || (status === "NIEAKTYWNY" && hasContract) ? "clients" : "leads";
}
/** Link do karty firmy; strona sama przekieruje, gdy status się zmienił. */
export function orgHref(id: string, status?: string | null): string {
  return `/${status ? orgArea(status) : "leads"}/${id}`;
}

export const DECISION_ROLES = [
  "DECYDENT",
  "PRZYGOTOWANIE_INWESTYCJI",
  "ARCHITEKT_PROWADZACY",
  "WPLYWOWY",
  "INNY",
] as const;
export type DecisionRole = (typeof DECISION_ROLES)[number];

export const DECISION_ROLE_LABEL: Record<DecisionRole, string> = {
  DECYDENT: "Decydent (prezes, właściciel, naczelnik)",
  PRZYGOTOWANIE_INWESTYCJI: "Dyrektor ds. przygotowania inwestycji",
  ARCHITEKT_PROWADZACY: "Architekt prowadzący / architekt miasta",
  WPLYWOWY: "Wpływowy",
  INNY: "Inny",
};

/** Trzy osoby, które powinny być na liście dla każdej organizacji docelowej. */
export const TARGET_LIST_ROLES: readonly DecisionRole[] = [
  "DECYDENT",
  "PRZYGOTOWANIE_INWESTYCJI",
  "ARCHITEKT_PROWADZACY",
];

export const NEWSLETTER_STATUSES = ["BRAK", "KANDYDAT", "ZAPISANY", "WYPISANY"] as const;
export type NewsletterStatus = (typeof NEWSLETTER_STATUSES)[number];

export const NEWSLETTER_STATUS_LABEL: Record<NewsletterStatus, string> = {
  BRAK: "Nie zapisany",
  KANDYDAT: "Kandydat (bez zgody)",
  ZAPISANY: "Zapisany ze zgodą",
  WYPISANY: "Wypisany",
};

export const CONSENT_SOURCES = ["KONFERENCJA", "PORADNIK", "OUTREACH", "KLIENT", "INNE"] as const;
export type ConsentSource = (typeof CONSENT_SOURCES)[number];

export const CONSENT_SOURCE_LABEL: Record<ConsentSource, string> = {
  KONFERENCJA: "Kontakt z konferencji",
  PORADNIK: "Pobranie poradnika",
  OUTREACH: "Outreach bez odpowiedzi",
  KLIENT: "Dotychczasowy klient",
  INNE: "Inne",
};

// ── Typologia projektów (kategorie z portfolio IP) ───────────────────────────
export const PROJECT_TYPES = [
  "MIESZKANIOWY",
  "UZYTECZNOSC_PUBLICZNA",
  "URBANISTYKA",
  "REWITALIZACJA",
  "BIUROWY_KOMERCYJNY",
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

export const PROJECT_TYPE_LABEL: Record<ProjectType, string> = {
  MIESZKANIOWY: "Budynek mieszkaniowy",
  UZYTECZNOSC_PUBLICZNA: "Użyteczność publiczna",
  URBANISTYKA: "Urbanistyka",
  REWITALIZACJA: "Rewitalizacja",
  BIUROWY_KOMERCYJNY: "Biurowy / komercyjny",
};

// ── Źródła leadów ────────────────────────────────────────────────────────────

/**
 * Pięć nowych źródeł leadów i dotychczasowe konkursy z przetargami.
 * Kolejność = kolejność wierszy w matrycy ze slajdu 4.
 */
export const LEAD_SOURCES = [
  "REKOMENDACJE",
  "LINKEDIN_OUTREACH",
  "KONFERENCJE",
  "LINKEDIN_PUBLIKACJE",
  "NEWSLETTER",
  "KONKURSY_PRZETARGI",
  "INNE",
] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  REKOMENDACJE: "Rekomendacje",
  LINKEDIN_OUTREACH: "LinkedIn outreach",
  KONFERENCJE: "Konferencje branżowe",
  LINKEDIN_PUBLIKACJE: "LinkedIn publikacje",
  NEWSLETTER: "Newsletter",
  KONKURSY_PRZETARGI: "Konkursy i przetargi",
  INNE: "Inne / spontaniczne",
};

/** Nowe źródła — zasilają ścieżkę relacyjną. */
export const NEW_LEAD_SOURCES: readonly LeadSource[] = [
  "REKOMENDACJE",
  "LINKEDIN_OUTREACH",
  "KONFERENCJE",
  "LINKEDIN_PUBLIKACJE",
  "NEWSLETTER",
];

export type SourceProfile = {
  /** Siła źródła w segmencie: 3 = główne źródło, 0 = nie działa */
  strength: Record<Segment, 0 | 1 | 2 | 3>;
  funnelRole: string;
  leads: string;
  cooSupport: string;
  /** Ścieżka do przestrzeni roboczej źródła */
  href: string | null;
};

/**
 * Profil źródła ze slajdu 4. Ocena siły to ocena AdviseYou na podstawie profilu
 * segmentów — do weryfikacji po dwóch kwartałach (porównaj z danymi w module KPI).
 */
export const SOURCE_PROFILE: Record<LeadSource, SourceProfile> = {
  REKOMENDACJE: {
    strength: { A: 2, B: 2, C: 3, D: 3 },
    funnelRole: "Gotowa rozmowa, najwyższa konwersja",
    leads: "Wspólnik ds. komercji",
    cooSupport: "Prośba o referencję przy każdym odbiorze",
    href: "/sources/rekomendacje",
  },
  LINKEDIN_OUTREACH: {
    strength: { A: 1, B: 3, C: 3, D: 1 },
    funnelRole: "Pierwszy kontakt i spotkanie",
    leads: "Wspólnik ds. komercji",
    cooSupport: "CRM i przypomnienia o follow-upach",
    href: "/sources/outreach",
  },
  KONFERENCJE: {
    strength: { A: 3, B: 3, C: 2, D: 1 },
    funnelRole: "Spotkania na żywo, wiarygodność",
    leads: "Wspólnik ds. komercji",
    cooSupport: "Kalendarz wydarzeń, umawianie spotkań",
    href: "/sources/konferencje",
  },
  LINKEDIN_PUBLIKACJE: {
    strength: { A: 1, B: 2, C: 2, D: 2 },
    funnelRole: "Świadomość, wsparcie outreachu",
    leads: "Wspólnik ds. komercji",
    cooSupport: "Materiały z projektów do postów",
    href: "/sources/publikacje",
  },
  NEWSLETTER: {
    strength: { A: 2, B: 2, C: 2, D: 1 },
    funnelRole: "Rozważanie, powrót po czasie",
    leads: "Wspólnik ds. komercji",
    cooSupport: "Złożenie i wysyłka wydania",
    href: "/sources/newsletter",
  },
  KONKURSY_PRZETARGI: {
    strength: { A: 3, B: 1, C: 0, D: 2 },
    funnelRole: "Bez zmian, przez kartę go/no-go",
    leads: "COO",
    cooSupport: "Monitoring i karta go/no-go",
    href: "/pipeline?path=FORMALNA",
  },
  INNE: {
    strength: { A: 0, B: 0, C: 0, D: 0 },
    funnelRole: "Spontaniczne zapytania",
    leads: "Wspólnik ds. komercji",
    cooSupport: "Wpis do CRM",
    href: null,
  },
};

// ── Ścieżki sprzedaży i etapy ────────────────────────────────────────────────
export const PATHS = ["RELACYJNA", "FORMALNA"] as const;
export type SalesPath = (typeof PATHS)[number];

export const PATH_LABEL: Record<SalesPath, string> = {
  RELACYJNA: "Ścieżka relacyjna",
  FORMALNA: "Ścieżka formalna",
};

export const RELATIONAL_STAGES = [
  "LEAD",
  "ROZMOWA",
  "GO_NO_GO",
  "ANALIZA_CHLONNOSCI",
  "OFERTA_NEGOCJACJE",
] as const;

export const FORMAL_STAGES = [
  "MONITORING",
  "ANALIZA_WARUNKOW",
  "GO_NO_GO",
  "OFERTA_KONKURS",
  "WYNIK",
] as const;

export const TERMINAL_STAGES = ["UMOWA", "PRZEGRANA", "REZYGNACJA"] as const;
export type TerminalStage = (typeof TERMINAL_STAGES)[number];

export type OpenStage = (typeof RELATIONAL_STAGES)[number] | (typeof FORMAL_STAGES)[number];
export type Stage = OpenStage | TerminalStage;

export const STAGE_LABEL: Record<Stage, string> = {
  LEAD: "Lead z 5 źródeł",
  ROZMOWA: "Rozmowa wstępna",
  GO_NO_GO: "Karta go/no-go",
  ANALIZA_CHLONNOSCI: "Analiza chłonności",
  OFERTA_NEGOCJACJE: "Oferta i negocjacje",
  MONITORING: "Monitoring ogłoszeń",
  ANALIZA_WARUNKOW: "Analiza warunków",
  OFERTA_KONKURS: "Oferta lub praca konkursowa",
  WYNIK: "Wynik postępowania",
  UMOWA: "Umowa",
  PRZEGRANA: "Przegrana",
  REZYGNACJA: "Rezygnacja",
};

export const STAGE_HINT: Record<Stage, string> = {
  LEAD: "Polecenie, outreach, konferencja, LinkedIn, newsletter",
  ROZMOWA: "Potrzeby, działka, budżet, terminy",
  GO_NO_GO: "≥ 12 pkt: GO · 8–11: zarząd · < 8: rezygnacja",
  ANALIZA_CHLONNOSCI: "Bezpłatna, wstępna",
  OFERTA_NEGOCJACJE: "Honorarium, płatności etapowe",
  MONITORING: "BZP, SARP, TED",
  ANALIZA_WARUNKOW: "Regulamin, kryteria, budżet",
  OFERTA_KONKURS: "Szefowie zespołów, koordynuje COO",
  WYNIK: "Wygrana albo wnioski",
  UMOWA: "Zaliczka, płatności etapowe, Karta Projektu",
  PRZEGRANA: "Z wnioskami na przyszłość",
  REZYGNACJA: "Z powodem w CRM",
};

/**
 * Prawdopodobieństwo wygranej na etapie — podstawa pipeline'u ważonego.
 * Liczone z etapu, nie wpisywane ręcznie (zasada „liczone, nie wpisywane").
 * Etap analizy chłonności ≈ 30% konwersji na umowę (slajd 11).
 */
export const STAGE_PROBABILITY: Record<OpenStage, number> = {
  LEAD: 0.05,
  ROZMOWA: 0.1,
  GO_NO_GO: 0.15,
  ANALIZA_CHLONNOSCI: 0.3,
  OFERTA_NEGOCJACJE: 0.5,
  MONITORING: 0.03,
  ANALIZA_WARUNKOW: 0.05,
  OFERTA_KONKURS: 0.15,
  WYNIK: 0.25,
};

export function stagesForPath(path: SalesPath): readonly OpenStage[] {
  return path === "FORMALNA" ? FORMAL_STAGES : RELATIONAL_STAGES;
}

export function isTerminalStage(stage: string): stage is TerminalStage {
  return (TERMINAL_STAGES as readonly string[]).includes(stage);
}

export function isStageOfPath(path: SalesPath, stage: string): boolean {
  return (stagesForPath(path) as readonly string[]).includes(stage) || isTerminalStage(stage);
}

/** Czy etap leży za bramką go/no-go (wymaga decyzji GO). */
export function isPastGate(path: SalesPath, stage: string): boolean {
  const stages = stagesForPath(path) as readonly string[];
  const gate = stages.indexOf("GO_NO_GO");
  const idx = stages.indexOf(stage);
  return idx > gate;
}

export function stageProbability(stage: string): number {
  if (stage === "UMOWA") return 1;
  if (isTerminalStage(stage)) return 0;
  return STAGE_PROBABILITY[stage as OpenStage] ?? 0;
}

export const PROCEDURES = ["KONKURS", "PRZETARG", "ZAPYTANIE"] as const;
export const PROCEDURE_LABEL: Record<(typeof PROCEDURES)[number], string> = {
  KONKURS: "Konkurs architektoniczny",
  PRZETARG: "Przetarg",
  ZAPYTANIE: "Zapytanie ofertowe",
};

export const ANNOUNCEMENT_SOURCES = ["BZP", "SARP", "TED", "INNE"] as const;
export const ANNOUNCEMENT_SOURCE_LABEL: Record<(typeof ANNOUNCEMENT_SOURCES)[number], string> = {
  BZP: "BZP",
  SARP: "SARP",
  TED: "TED",
  INNE: "Inne",
};

// ── Karta go/no-go ───────────────────────────────────────────────────────────

/**
 * Kryteria karty. Prezentacja ustala progi (≥ 12 GO, 8–11 zarząd, < 8 rezygnacja),
 * nie ustala kryteriów — poniższe sześć (0–3 pkt, maks. 18) to propozycja
 * do zatwierdzenia przez zarząd. Zmiana listy nie wymaga migracji bazy.
 */
export const GATE_CRITERIA = [
  {
    key: "dopasowanie",
    label: "Dopasowanie do segmentu i specjalizacji",
    hint: "Typologia, skala i kontekst zgodne z tym, w czym jesteśmy najlepsi",
  },
  {
    key: "honorarium",
    label: "Honorarium wobec nakładu pracy",
    hint: "Budżet zamawiającego i realne honorarium pokrywają zakres",
  },
  {
    key: "szansa",
    label: "Szansa wygranej",
    hint: "Kryteria oceny (jakość vs cena), konkurencja, nasza relacja z zamawiającym",
  },
  {
    key: "zespol",
    label: "Dostępność zespołu w terminie",
    hint: "Szef zespołu i architekci wolni na czas oferty i realizacji",
  },
  {
    key: "referencje",
    label: "Wartość referencyjna",
    hint: "Projekt wzmocni portfolio i otworzy segment B lub C",
  },
  {
    key: "ryzyko",
    label: "Niskie ryzyko formalne i umowne",
    hint: "Warunki umowy, terminy, płatności etapowe, wiarygodność zamawiającego",
  },
] as const;
export type GateCriterionKey = (typeof GATE_CRITERIA)[number]["key"];

export const GATE_SCORE_LABEL: Record<number, string> = {
  0: "0 — nie",
  1: "1 — słabo",
  2: "2 — dobrze",
  3: "3 — bardzo dobrze",
};

export const GATE_GO_THRESHOLD = 12;
export const GATE_BOARD_THRESHOLD = 8;
export const GATE_MAX = GATE_CRITERIA.length * 3;

export type GateDecision = "GO" | "ZARZAD" | "NO_GO";

export const GATE_DECISION_LABEL: Record<GateDecision, string> = {
  GO: "GO",
  ZARZAD: "Decyzja zarządu",
  NO_GO: "Rezygnacja",
};

/** Suma punktów karty — liczona przy każdym odczycie. */
export function gateTotal(scores: unknown): number {
  if (!scores || typeof scores !== "object") return 0;
  let total = 0;
  for (const c of GATE_CRITERIA) {
    const v = (scores as Record<string, unknown>)[c.key];
    if (typeof v === "number" && Number.isFinite(v)) total += Math.max(0, Math.min(3, Math.round(v)));
  }
  return total;
}

/** Pasmo wyniku według progów z prezentacji. */
export function gateBand(total: number): GateDecision {
  if (total >= GATE_GO_THRESHOLD) return "GO";
  if (total >= GATE_BOARD_THRESHOLD) return "ZARZAD";
  return "NO_GO";
}

/**
 * Decyzja bramki: w paśmie 8–11 rozstrzyga zarząd; bez jego decyzji bramka
 * jest otwarta („ZARZAD"). Brak karty = brak decyzji (null).
 */
export function gateDecision(
  card: { scores: unknown; boardDecision: string | null } | null | undefined,
): GateDecision | null {
  if (!card) return null;
  const band = gateBand(gateTotal(card.scores));
  if (band !== "ZARZAD") return band;
  if (card.boardDecision === "GO") return "GO";
  if (card.boardDecision === "NO_GO") return "NO_GO";
  return "ZARZAD";
}

// ── Zamknięcie szansy ────────────────────────────────────────────────────────
export const WIN_FACTORS = [
  "REKOMENDACJA",
  "PORTFOLIO_REFERENCJE",
  "ANALIZA_CHLONNOSCI",
  "JAKOSC_KONCEPCJI",
  "RELACJA_ZE_WSPOLNIKIEM",
  "HONORARIUM",
  "TERMIN",
  "ZNAJOMOSC_KONTEKSTU",
  "KONSERWATOR_UZGODNIENIA",
] as const;
export const WIN_FACTOR_LABEL: Record<(typeof WIN_FACTORS)[number], string> = {
  REKOMENDACJA: "Polecenie / rekomendacja",
  PORTFOLIO_REFERENCJE: "Portfolio i referencje",
  ANALIZA_CHLONNOSCI: "Analiza chłonności przekonała inwestora",
  JAKOSC_KONCEPCJI: "Jakość koncepcji / pracy konkursowej",
  RELACJA_ZE_WSPOLNIKIEM: "Relacja ze wspólnikiem",
  HONORARIUM: "Honorarium",
  TERMIN: "Termin realizacji",
  ZNAJOMOSC_KONTEKSTU: "Znajomość kontekstu miejsca",
  KONSERWATOR_UZGODNIENIA: "Doświadczenie w uzgodnieniach z konserwatorem",
};

export const LOSS_FACTORS = [
  "CENA",
  "KONKURENCJA",
  "INWESTYCJA_WSTRZYMANA",
  "BRAK_FINANSOWANIA",
  "KRYTERIA_CENOWE",
  "OCENA_JURY",
  "TERMIN",
  "BRAK_DECYZJI",
  "BRAK_KONTAKTU",
] as const;
export const LOSS_FACTOR_LABEL: Record<(typeof LOSS_FACTORS)[number], string> = {
  CENA: "Honorarium za wysokie",
  KONKURENCJA: "Wybrano inne biuro",
  INWESTYCJA_WSTRZYMANA: "Inwestycja wstrzymana",
  BRAK_FINANSOWANIA: "Brak finansowania (np. BGK)",
  KRYTERIA_CENOWE: "Przetarg rozstrzygnięty ceną",
  OCENA_JURY: "Ocena jury w konkursie",
  TERMIN: "Nie zmieściliśmy się w terminie",
  BRAK_DECYZJI: "Brak decyzji po stronie inwestora",
  BRAK_KONTAKTU: "Inwestor przestał odpowiadać",
};

// ── Aktywności ───────────────────────────────────────────────────────────────
export const ACTIVITY_KINDS = ["SPOTKANIE", "ROZMOWA", "FOLLOW_UP", "ZADANIE"] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** ROZMOWA w bazie to telefon (albo rozmowa wideo) — kod zostaje, bo liczą go wskaźniki. */
export const ACTIVITY_KIND_LABEL: Record<ActivityKind, string> = {
  SPOTKANIE: "Spotkanie",
  ROZMOWA: "Telefon",
  FOLLOW_UP: "Follow-up",
  ZADANIE: "Zadanie",
};

/** Spotkanie i telefon mają datę, kogoś po drugiej stronie i przesuwają „ostatni kontakt" po odbyciu. */
export function isContactKind(kind: string): boolean {
  return kind === "SPOTKANIE" || kind === "ROZMOWA";
}

/** Sekcje listy aktywności. Zadania to też follow-upy (wskaźnik „follow-upy w terminie”). */
export const ACTIVITY_SECTIONS = ["wszystkie", "zadania", "spotkania", "telefony", "cykliczne", "archiwum"] as const;
export type ActivitySection = (typeof ACTIVITY_SECTIONS)[number];
export const ACTIVITY_SECTION: Record<
  ActivitySection,
  { label: string; kinds: readonly ActivityKind[] | null; newLabel: string; newKind: ActivityKind }
> = {
  wszystkie: { label: "Wszystkie", kinds: null, newLabel: "+ Nowa aktywność", newKind: "FOLLOW_UP" },
  zadania: { label: "Zadania", kinds: ["ZADANIE", "FOLLOW_UP"], newLabel: "+ Nowe zadanie", newKind: "ZADANIE" },
  spotkania: { label: "Spotkania", kinds: ["SPOTKANIE"], newLabel: "+ Nowe spotkanie", newKind: "SPOTKANIE" },
  telefony: { label: "Telefony", kinds: ["ROZMOWA"], newLabel: "+ Nowy telefon", newKind: "ROZMOWA" },
  cykliczne: { label: "Cykliczne", kinds: null, newLabel: "+ Zadanie cykliczne", newKind: "ZADANIE" },
  archiwum: { label: "Archiwum", kinds: null, newLabel: "+ Nowa aktywność", newKind: "FOLLOW_UP" },
};

// ── Powtarzanie ──────────────────────────────────────────────────────────────
export const RECURRENCES = ["DZIENNIE", "TYGODNIOWO", "CO_2_TYGODNIE", "MIESIECZNIE", "KWARTALNIE"] as const;
export type Recurrence = (typeof RECURRENCES)[number];
export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  DZIENNIE: "Codziennie (dni robocze)",
  TYGODNIOWO: "Co tydzień",
  CO_2_TYGODNIE: "Co 2 tygodnie",
  MIESIECZNIE: "Co miesiąc",
  KWARTALNIE: "Co kwartał",
};
/** Krótko, do znacznika na liście: „↻ co tydzień”. */
export const RECURRENCE_SHORT: Record<Recurrence, string> = {
  DZIENNIE: "codziennie",
  TYGODNIOWO: "co tydzień",
  CO_2_TYGODNIE: "co 2 tyg.",
  MIESIECZNIE: "co miesiąc",
  KWARTALNIE: "co kwartał",
};

/**
 * Następny dzień serii po dniu `key` ("YYYY-MM-DD"). Miesiąc i kwartał trzymają dzień
 * miesiąca (31 → ostatni dzień krótszego miesiąca); codziennie pomija sobotę i niedzielę.
 */
export function nextRecurrenceDay(key: string, rule: Recurrence, anchorDay?: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const iso = (t: Date) => t.toISOString().slice(0, 10);
  switch (rule) {
    case "DZIENNIE": {
      const t = new Date(Date.UTC(y, m - 1, d + 1));
      while (t.getUTCDay() === 0 || t.getUTCDay() === 6) t.setUTCDate(t.getUTCDate() + 1);
      return iso(t);
    }
    case "TYGODNIOWO":
      return iso(new Date(Date.UTC(y, m - 1, d + 7)));
    case "CO_2_TYGODNIE":
      return iso(new Date(Date.UTC(y, m - 1, d + 14)));
    case "MIESIECZNIE":
    case "KWARTALNIE": {
      const months = rule === "MIESIECZNIE" ? 1 : 3;
      const day = anchorDay ?? d;
      const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
      return iso(new Date(Date.UTC(y, m - 1 + months, Math.min(day, lastDay))));
    }
  }
}

// ── Rekomendacje ─────────────────────────────────────────────────────────────
export const PARTNER_TYPES = [
  "BRANZYSTA",
  "KANCELARIA",
  "RZECZOZNAWCA",
  "GENERALNY_WYKONAWCA",
  "INNY",
] as const;
export const PARTNER_TYPE_LABEL: Record<(typeof PARTNER_TYPES)[number], string> = {
  BRANZYSTA: "Branżysta",
  KANCELARIA: "Kancelaria nieruchomości",
  RZECZOZNAWCA: "Rzeczoznawca",
  GENERALNY_WYKONAWCA: "Generalny wykonawca",
  INNY: "Inny",
};

export const REFERENCE_STATUSES = ["DO_PROSBY", "POPROSZONO", "OTRZYMANO", "ODMOWA"] as const;
export type ReferenceStatus = (typeof REFERENCE_STATUSES)[number];
export const REFERENCE_STATUS_LABEL: Record<ReferenceStatus, string> = {
  DO_PROSBY: "Prośba nie padła",
  POPROSZONO: "Poproszono",
  OTRZYMANO: "Referencja w katalogu",
  ODMOWA: "Inwestor odmówił",
};

// ── LinkedIn outreach ────────────────────────────────────────────────────────
export const OUTREACH_OUTCOMES = ["W_TOKU", "SPOTKANIE", "NEWSLETTER", "BRAK_ODPOWIEDZI", "ODMOWA"] as const;
export type OutreachOutcome = (typeof OUTREACH_OUTCOMES)[number];
export const OUTREACH_OUTCOME_LABEL: Record<OutreachOutcome, string> = {
  W_TOKU: "W toku",
  SPOTKANIE: "Spotkanie umówione",
  NEWSLETTER: "Przeniesiony do newslettera",
  BRAK_ODPOWIEDZI: "Brak odpowiedzi",
  ODMOWA: "Odmowa",
};

export const OUTREACH_STEPS = ["ZAPROSZENIE", "WARTOSC", "PROPOZYCJA", "FOLLOW_UP"] as const;
export type OutreachStep = (typeof OUTREACH_STEPS)[number];
export const OUTREACH_STEP_LABEL: Record<OutreachStep, string> = {
  ZAPROSZENIE: "Dzień 0 · Zaproszenie bez sprzedaży",
  WARTOSC: "Dzień 3–5 · Wartość: case study lub poradnik",
  PROPOZYCJA: "Dzień 10 · Propozycja: analiza chłonności lub 30 min",
  FOLLOW_UP: "Dzień 20 · Ostatni follow-up",
};
/** Dzień sekwencji, do którego krok powinien paść (liczony od zaproszenia). */
export const OUTREACH_STEP_DUE_DAY: Record<Exclude<OutreachStep, "ZAPROSZENIE">, number> = {
  WARTOSC: 5,
  PROPOZYCJA: 10,
  FOLLOW_UP: 20,
};

export const PROPOSAL_TYPES = ["ANALIZA_CHLONNOSCI", "ROZMOWA_30"] as const;
export const PROPOSAL_TYPE_LABEL: Record<(typeof PROPOSAL_TYPES)[number], string> = {
  ANALIZA_CHLONNOSCI: "Bezpłatna wstępna analiza chłonności działki",
  ROZMOWA_30: "30 minut rozmowy o programie inwestycji",
};

// ── Publikacje ───────────────────────────────────────────────────────────────
export const PUBLICATION_PILLARS = ["REALIZACJE", "KOMENTARZ", "KULISY_KONKURSOW", "PORADY"] as const;
export type PublicationPillar = (typeof PUBLICATION_PILLARS)[number];
export const PUBLICATION_PILLAR_LABEL: Record<PublicationPillar, string> = {
  REALIZACJE: "Realizacje",
  KOMENTARZ: "Komentarz o mieście",
  KULISY_KONKURSOW: "Kulisy konkursów",
  PORADY: "Praktyczne porady",
};
export const PUBLICATION_PILLAR_DESC: Record<PublicationPillar, string> = {
  REALIZACJE: "Zdjęcia i jedno zdanie o kontekście i rozwiązaniu: Gdynia po oddaniu, Kuflewska, Nowa Praga.",
  KOMENTARZ: "Głos wspólników o mieszkalnictwie czynszowym, plombach, rewitalizacji i nowych planach miejscowych.",
  KULISY_KONKURSOW: "Jak powstała koncepcja, co oceniło jury, czego się nauczyliśmy. Najlepszy dowód jakości.",
  PORADY: "Fragmenty poradników: chłonność działki, uzgodnienia z konserwatorem, finansowanie przez BGK.",
};

export const PUBLICATION_CHANNELS = ["PROFIL_WSPOLNIKA", "STRONA_FIRMY"] as const;
export const PUBLICATION_CHANNEL_LABEL: Record<(typeof PUBLICATION_CHANNELS)[number], string> = {
  PROFIL_WSPOLNIKA: "Profil wspólnika",
  STRONA_FIRMY: "Strona firmy",
};

export const PUBLICATION_FORMATS = ["POST", "CASE_STUDY", "PORADNIK"] as const;
export const PUBLICATION_FORMAT_LABEL: Record<(typeof PUBLICATION_FORMATS)[number], string> = {
  POST: "Post",
  CASE_STUDY: "Case study",
  PORADNIK: "Poradnik",
};

export const PUBLICATION_STATUSES = ["POMYSL", "W_PRZYGOTOWANIU", "ZAPLANOWANA", "OPUBLIKOWANA"] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];
export const PUBLICATION_STATUS_LABEL: Record<PublicationStatus, string> = {
  POMYSL: "Pomysł",
  W_PRZYGOTOWANIU: "W przygotowaniu",
  ZAPLANOWANA: "Zaplanowana",
  OPUBLIKOWANA: "Opublikowana",
};

// ── Newsletter ───────────────────────────────────────────────────────────────
export const NEWSLETTER_ISSUE_STATUSES = ["PLAN", "W_PRZYGOTOWANIU", "WYSLANY"] as const;
export const NEWSLETTER_ISSUE_STATUS_LABEL: Record<(typeof NEWSLETTER_ISSUE_STATUSES)[number], string> = {
  PLAN: "Plan",
  W_PRZYGOTOWANIU: "W przygotowaniu",
  WYSLANY: "Wysłany",
};

// ── Konferencje ──────────────────────────────────────────────────────────────
export const EVENT_STATUSES = ["PLANOWANE", "POTWIERDZONE", "ODBYTE", "ODRZUCONE"] as const;
export const EVENT_STATUS_LABEL: Record<(typeof EVENT_STATUSES)[number], string> = {
  PLANOWANE: "Planowane",
  POTWIERDZONE: "Potwierdzone",
  ODBYTE: "Odbyte",
  ODRZUCONE: "Odrzucone",
};

// ── Budżet czasu wspólnika ds. komercji (slajd 9) ────────────────────────────
export const TIME_CATEGORIES = [
  "SPOTKANIA",
  "OUTREACH",
  "PUBLIKACJE",
  "REKOMENDACJE",
  "KONFERENCJE",
  "NEWSLETTER",
] as const;
export type TimeCategory = (typeof TIME_CATEGORIES)[number];

export const TIME_CATEGORY_LABEL: Record<TimeCategory, string> = {
  SPOTKANIA: "Spotkania i rozmowy",
  OUTREACH: "Outreach i follow-upy",
  PUBLIKACJE: "Publikacje LinkedIn",
  REKOMENDACJE: "Rekomendacje",
  KONFERENCJE: "Konferencje",
  NEWSLETTER: "Newsletter",
};

export const TIME_CATEGORY_HINT: Record<TimeCategory, string> = {
  SPOTKANIA: "z leadów ze wszystkich źródeł",
  OUTREACH: "20 zaproszeń, odpowiedzi",
  PUBLIKACJE: "2 posty + komentarze",
  REKOMENDACJE: "partnerzy, referencje",
  KONFERENCJE: "średnio w tygodniu",
  NEWSLETTER: "średnio w tygodniu",
};

/** Godziny tygodniowo — razem 12 h, czyli ok. 30% czasu wspólnika. */
export const TIME_BUDGET: Record<TimeCategory, number> = {
  SPOTKANIA: 4,
  OUTREACH: 3,
  PUBLIKACJE: 2.5,
  REKOMENDACJE: 1,
  KONFERENCJE: 1,
  NEWSLETTER: 0.5,
};

// ═══════════════════════════════════════════════════════════════════════════
//  OCHRONA DANYCH (RODO)
// ═══════════════════════════════════════════════════════════════════════════

/** Podstawa przetwarzania danych osoby kontaktowej (art. 6 ust. 1 RODO). */
export const LEGAL_BASES = ["UZASADNIONY_INTERES", "ZGODA", "UMOWA"] as const;
export type LegalBasis = (typeof LEGAL_BASES)[number];
export const LEGAL_BASIS_LABEL: Record<LegalBasis, string> = {
  UZASADNIONY_INTERES: "Uzasadniony interes — kontakt biznesowy (lit. f)",
  ZGODA: "Zgoda osoby (lit. a)",
  UMOWA: "Umowa / działania przed jej zawarciem (lit. b)",
};

/** Skąd mamy dane — art. 14 ust. 2 lit. f wymaga podania źródła osobie, której dotyczą. */
export const DATA_SOURCES = [
  "OD_OSOBY",
  "STRONA_WWW",
  "LINKEDIN",
  "REJESTR_PUBLICZNY",
  "REKOMENDACJA",
  "KONFERENCJA",
  "INNE",
] as const;
export type DataSource = (typeof DATA_SOURCES)[number];
export const DATA_SOURCE_LABEL: Record<DataSource, string> = {
  OD_OSOBY: "Bezpośrednio od osoby",
  STRONA_WWW: "Strona internetowa organizacji",
  LINKEDIN: "Profil LinkedIn",
  REJESTR_PUBLICZNY: "Rejestr publiczny (KRS, BIP)",
  REKOMENDACJA: "Polecenie",
  KONFERENCJA: "Konferencja / wydarzenie",
  INNE: "Inne",
};

export const PRIVACY_REQUEST_KINDS = [
  "DOSTEP",
  "SPROSTOWANIE",
  "USUNIECIE",
  "OGRANICZENIE",
  "SPRZECIW",
  "PRZENOSZENIE",
  "COFNIECIE_ZGODY",
] as const;
export type PrivacyRequestKind = (typeof PRIVACY_REQUEST_KINDS)[number];
export const PRIVACY_REQUEST_KIND_LABEL: Record<PrivacyRequestKind, string> = {
  DOSTEP: "Dostęp do danych (art. 15)",
  SPROSTOWANIE: "Sprostowanie (art. 16)",
  USUNIECIE: "Usunięcie (art. 17)",
  OGRANICZENIE: "Ograniczenie przetwarzania (art. 18)",
  SPRZECIW: "Sprzeciw (art. 21)",
  PRZENOSZENIE: "Przeniesienie danych (art. 20)",
  COFNIECIE_ZGODY: "Cofnięcie zgody (art. 7 ust. 3)",
};
/** Co zrobić w CRM przy danym żądaniu — podpowiedź w rejestrze. */
export const PRIVACY_REQUEST_KIND_HINT: Record<PrivacyRequestKind, string> = {
  DOSTEP: "Pobierz eksport danych osoby i wyślij go razem z informacją z art. 15.",
  SPROSTOWANIE: "Popraw dane w karcie osoby.",
  USUNIECIE: "Zanonimizuj osobę. Adres trafi na listę wykluczeń.",
  OGRANICZENIE: "Dezaktywuj osobę i nie kontaktuj się z nią do czasu wyjaśnienia.",
  SPRZECIW: "Zaznacz sprzeciw w karcie osoby — zablokuje outreach i newsletter.",
  PRZENOSZENIE: "Pobierz eksport danych osoby (JSON) i przekaż go osobie.",
  COFNIECIE_ZGODY: "Zmień status newslettera na „Wypisany”.",
};

export const PRIVACY_REQUEST_STATUSES = ["NOWE", "W_TOKU", "ZREALIZOWANE", "ODRZUCONE"] as const;
export type PrivacyRequestStatus = (typeof PRIVACY_REQUEST_STATUSES)[number];
export const PRIVACY_REQUEST_STATUS_LABEL: Record<PrivacyRequestStatus, string> = {
  NOWE: "Nowe",
  W_TOKU: "W toku",
  ZREALIZOWANE: "Zrealizowane",
  ODRZUCONE: "Odrzucone (z uzasadnieniem)",
};

export const PRIVACY_REQUEST_CHANNELS = ["EMAIL", "TELEFON", "PISMO", "OSOBISCIE", "INNE"] as const;
export const PRIVACY_REQUEST_CHANNEL_LABEL: Record<(typeof PRIVACY_REQUEST_CHANNELS)[number], string> = {
  EMAIL: "E-mail",
  TELEFON: "Telefon",
  PISMO: "Pismo",
  OSOBISCIE: "Osobiście",
  INNE: "Inne",
};

/**
 * Okresy przechowywania (art. 5 ust. 1 lit. e). System nie kasuje danych kontaktów sam —
 * wskazuje osoby do przeglądu, decyzję podejmuje człowiek. Automatycznie czyszczone są
 * wyłącznie dane techniczne: próby logowania i dziennik audytu.
 */
export const RETENTION = {
  /** Osoba u potencjalnego klienta: od ostatniego kontaktu */
  prospectContactMonths: 24,
  /** Osoba u klienta z umową: od ostatniego kontaktu (przedawnienie roszczeń + rękojmia) */
  clientContactMonths: 72,
  /** Partner polecający bez kontaktu */
  partnerMonths: 24,
  /** Informacja z art. 14 — najpóźniej miesiąc od pozyskania danych */
  informDays: 30,
  /** Próby logowania (e-mail, adres IP) */
  loginAttemptDays: 30,
  /** Dziennik audytu */
  auditLogMonths: 24,
} as const;
