/**
 * Słowniki modułu Finanse — wartości trzymane w bazie jako String i ich etykiety
 * (konwencja ELEVATE OS: słowniki w kodzie, nie enumy bazy).
 */

export const MONTHS = ["Sty", "Lut", "Mar", "Kwi", "Maj", "Cze", "Lip", "Sie", "Wrz", "Paź", "Lis", "Gru"] as const;

export const MONTH_NAME = [
  "styczeń",
  "luty",
  "marzec",
  "kwiecień",
  "maj",
  "czerwiec",
  "lipiec",
  "sierpień",
  "wrzesień",
  "październik",
  "listopad",
  "grudzień",
] as const;

/** „od stycznia”, „do lutego” */
export const MONTH_GEN = [
  "stycznia",
  "lutego",
  "marca",
  "kwietnia",
  "maja",
  "czerwca",
  "lipca",
  "sierpnia",
  "września",
  "października",
  "listopada",
  "grudnia",
] as const;

/** „w styczniu”, „we wrześniu” — z przyimkiem */
export const MONTH_IN = [
  "w styczniu",
  "w lutym",
  "w marcu",
  "w kwietniu",
  "w maju",
  "w czerwcu",
  "w lipcu",
  "w sierpniu",
  "we wrześniu",
  "w październiku",
  "w listopadzie",
  "w grudniu",
] as const;

// ── Projekty ─────────────────────────────────────────────────────────────────
export const PROJECT_STATUSES = ["ZREALIZOWANY", "W_REALIZACJI", "NOWY"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  ZREALIZOWANY: "Zrealizowany",
  W_REALIZACJI: "W realizacji",
  NOWY: "Nowy",
};

/**
 * Produkt = rodzaj usługi, za którą płaci klient. Rozpoznawany z nazwy projektu
 * (np. „… - nadzór autorski”); w CSV można go wpisać wprost w kolumnie „Produkt”.
 */
export const PRODUCTS = ["PROJEKT", "NADZOR_AUTORSKI", "ANALIZA", "INNE"] as const;
export type Product = (typeof PRODUCTS)[number];

export const PRODUCT_LABEL: Record<Product, string> = {
  PROJEKT: "Dokumentacja projektowa",
  NADZOR_AUTORSKI: "Nadzór autorski",
  ANALIZA: "Analiza / koncepcja",
  INNE: "Inne",
};

export function detectProduct(name: string): Product {
  const n = normalizeText(name);
  if (/nadzor/.test(n)) return "NADZOR_AUTORSKI";
  if (/analiz|koncepc|studium|chlonnos/.test(n)) return "ANALIZA";
  return "PROJEKT";
}

/** Znaczniki z importu arkusza — kwoty, które trzeba sprawdzić. */
export const AMOUNT_FLAGS = ["VAT", "CZESC_ETAPU"] as const;
export type AmountFlag = (typeof AMOUNT_FLAGS)[number];

export const AMOUNT_FLAG_LABEL: Record<AmountFlag, string> = {
  VAT: "kwota z VAT (×1,23)",
  CZESC_ETAPU: "część etapu (np. ×0,7)",
};

// ── Zespół ───────────────────────────────────────────────────────────────────
export const CONTRACT_FORMS = ["UOP", "UOP_UOD", "UOD", "B2B"] as const;
export type ContractForm = (typeof CONTRACT_FORMS)[number];

export const CONTRACT_FORM_LABEL: Record<ContractForm, string> = {
  UOP: "UoP",
  UOP_UOD: "UoP + UoD",
  UOD: "UoD",
  B2B: "B2B",
};

// ── Koszty stałe: kategorie ─────────────────────────────────────────────────
/**
 * Kategorie kosztów stałych — wspólne dla zakładki „Koszty i zespół”, CSV i budżetów.
 * Arkusz ma 6 sekcji (Biuro, Licencje, Auto, Księgowość, Marketing, Pozostałe), a w „Pozostałych”
 * były ubezpieczenia, paliwo, wyżywienie i doradztwo razem. Przy imporcie każda pozycja trafia
 * do kategorii po swojej nazwie, a dopiero gdy nazwa nic nie mówi — po sekcji arkusza.
 */
export const COST_CATEGORIES = [
  "BIURO",
  "IT",
  "SAMOCHODY",
  "OBSLUGA",
  "UBEZPIECZENIA",
  "BENEFITY",
  "MARKETING",
  "KREDYTY",
  "POZOSTALE",
] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];

export const COST_CATEGORY_LABEL: Record<CostCategory, string> = {
  BIURO: "Biuro i lokal",
  IT: "Oprogramowanie i IT",
  SAMOCHODY: "Samochody",
  OBSLUGA: "Księgowość, prawnik, doradztwo",
  UBEZPIECZENIA: "Ubezpieczenia",
  BENEFITY: "Benefity i wyżywienie",
  MARKETING: "Marketing, konkursy, szkolenia",
  KREDYTY: "Raty kredytów",
  POZOSTALE: "Pozostałe",
};

export const COST_CATEGORY_HINT: Record<CostCategory, string> = {
  BIURO: "najem lokalu i miejsc postojowych, media, magazyn, zakupy, sprzątanie, poczta",
  IT: "licencje programów, domena i poczta e-mail, sprzęt",
  SAMOCHODY: "leasing, polisy, serwis, paliwo",
  OBSLUGA: "księgowość obu spółek, prawnik, doradztwo, opłaty bankowe",
  UBEZPIECZENIA: "OC działalności, ubezpieczenie na życie",
  BENEFITY: "benefity dla zespołu, wyżywienie",
  MARKETING: "konferencje, newsletter, publikacje, konkursy, szkolenia",
  KREDYTY: "raty kredytu i kredytu obrotowego — wydatek, ale spłata kapitału to nie koszt",
  POZOSTALE: "pozycje, których nazwa nie pasuje do żadnej kategorii",
};

/** Sekcja kosztów stałych w zakładce „Założenia” arkusza — tylko do odczytu i uzgodnienia sum. */
export const SHEET_SECTIONS = ["BIURO", "LICENCJE", "AUTO", "KSIEGOWOSC", "MARKETING", "POZOSTALE"] as const;
export type SheetSection = (typeof SHEET_SECTIONS)[number];

/** Etykieta sekcji w arkuszu → kod. Kolejność ma znaczenie (pierwsze trafienie wygrywa). */
export function detectSheetSection(label: string): SheetSection | null {
  const n = normalizeText(label);
  if (/biuro|najem|czynsz/.test(n)) return "BIURO";
  if (/licencj/.test(n)) return "LICENCJE";
  if (/auto|leasing|samoch/.test(n)) return "AUTO";
  if (/ksiegow|kadry|prawni/.test(n)) return "KSIEGOWOSC";
  if (/marketing|konkurs|szkolen/.test(n)) return "MARKETING";
  if (/pozostal|inne/.test(n)) return "POZOSTALE";
  return null;
}

const SECTION_CATEGORY: Record<SheetSection, CostCategory> = {
  BIURO: "BIURO",
  LICENCJE: "IT",
  AUTO: "SAMOCHODY",
  KSIEGOWOSC: "OBSLUGA",
  MARKETING: "MARKETING",
  POZOSTALE: "POZOSTALE",
};

/**
 * Kategoria z nazwy pozycji albo null, gdy nazwa nic nie mówi. Kolejność ma znaczenie:
 * „polisa auto” to samochody, nie ubezpieczenia; „AutoCad” to program, nie samochód.
 */
export function matchCostCategory(name: string): CostCategory | null {
  const n = normalizeText(name);
  if (!n) return null;
  if (/kredyt|\brat[ay]?\b|pozyczk|odsetk/.test(n)) return "KREDYTY";
  if (/\bauto\b|samoch|paliw|\bbmw|volvo|\baudi|skoda|toyota|opon/.test(n)) return "SAMOCHODY";
  if (/ubezpiecz|polis|\boc\b/.test(n)) return "UBEZPIECZENIA";
  if (/benefit|multisport|medicover|luxmed|jedzeni|wyzywien|lunch|owoce|socjaln/.test(n)) return "BENEFITY";
  if (/marketing|reklam|konkurs|szkoleni|konferencj|targi|newsletter|linkedin|social|sponsor/.test(n)) return "MARKETING";
  if (/ksiegow|kadr|prawni|radca|notariu|bank|doradz|audyt|\bsp\. ?z ?o|\bsp\. ?k\b/.test(n)) return "OBSLUGA";
  if (/licencj|autocad|adobe|enscape|sketchup|revit|archicad|rhino|lumion|office|microsoft|domena|hosting|serwer|chmur|dropbox|komputer|oprogramow|\bit\b/.test(n))
    return "IT";
  if (/najem|czynsz|lokal|\bmedia\b|prad|woda|ogrzew|magazyn|zakup|sprzat|biur|poczt|kurier/.test(n)) return "BIURO";
  return null;
}

/** Kategoria pozycji kosztu: po nazwie, a gdy nazwa nic nie mówi — po sekcji arkusza. */
export function costCategoryFor(name: string, section: SheetSection | null): CostCategory {
  return matchCostCategory(name) ?? (section ? SECTION_CATEGORY[section] : "POZOSTALE");
}

/** Wartość kolumny „Kategoria” z CSV: kod, etykieta albo dawna sekcja arkusza. */
export function parseCostCategory(raw: string, itemName: string): CostCategory | null {
  const n = normalizeText(raw);
  const exact = COST_CATEGORIES.find((c) => normalizeText(c) === n || normalizeText(COST_CATEGORY_LABEL[c]) === n);
  if (exact) return exact;
  const section = detectSheetSection(raw);
  if (section) return costCategoryFor(itemName, section);
  return matchCostCategory(raw) ?? matchCostCategory(itemName);
}

// ── Budżety kategorii ────────────────────────────────────────────────────────
/**
 * Linie budżetu roku: wpływy według produktu i wydatki według kategorii. Budżet linii
 * jest liczony z danych budżetu (plan), a zarząd może go zmienić — wtedy obowiązuje decyzja.
 */
export const BUDGET_LINES = [
  "WPLYWY_PROJEKT",
  "WPLYWY_NADZOR_AUTORSKI",
  "WPLYWY_ANALIZA",
  "WPLYWY_INNE",
  "WYNAGRODZENIA",
  "PREMIE",
  "PODWYKONAWCY",
  ...COST_CATEGORIES,
] as const;
export type BudgetLine = (typeof BUDGET_LINES)[number];

export const REVENUE_LINE: Record<Product, BudgetLine> = {
  PROJEKT: "WPLYWY_PROJEKT",
  NADZOR_AUTORSKI: "WPLYWY_NADZOR_AUTORSKI",
  ANALIZA: "WPLYWY_ANALIZA",
  INNE: "WPLYWY_INNE",
};

export const BUDGET_LINE_LABEL: Record<BudgetLine, string> = {
  WPLYWY_PROJEKT: "Dokumentacja projektowa",
  WPLYWY_NADZOR_AUTORSKI: "Nadzór autorski",
  WPLYWY_ANALIZA: "Analizy i koncepcje",
  WPLYWY_INNE: "Inne wpływy",
  WYNAGRODZENIA: "Wynagrodzenia z narzutami",
  PREMIE: "Premie roczne",
  PODWYKONAWCY: "Podwykonawcy branżowi",
  ...COST_CATEGORY_LABEL,
};

export const BUDGET_GROUPS = [
  { key: "WPLYWY", label: "Wpływy", kind: "WPLYW", lines: ["WPLYWY_PROJEKT", "WPLYWY_NADZOR_AUTORSKI", "WPLYWY_ANALIZA", "WPLYWY_INNE"] },
  { key: "ZESPOL", label: "Zespół", kind: "WYDATEK", lines: ["WYNAGRODZENIA", "PREMIE", "BENEFITY"] },
  { key: "REALIZACJA", label: "Realizacja projektów", kind: "WYDATEK", lines: ["PODWYKONAWCY"] },
  {
    key: "FIRMA",
    label: "Koszty stałe firmy",
    kind: "WYDATEK",
    lines: ["BIURO", "IT", "SAMOCHODY", "OBSLUGA", "UBEZPIECZENIA", "MARKETING", "POZOSTALE"],
  },
  { key: "FINANSOWANIE", label: "Finansowanie", kind: "WYDATEK", lines: ["KREDYTY"] },
] as const satisfies readonly { key: string; label: string; kind: "WPLYW" | "WYDATEK"; lines: readonly BudgetLine[] }[];

/** Jak rozłożyć roczny budżet ustalony przez zarząd na miesiące. */
export const BUDGET_DISTRIBUTIONS = ["PLAN", "ROWNO"] as const;
export type BudgetDistribution = (typeof BUDGET_DISTRIBUTIONS)[number];

export const BUDGET_DISTRIBUTION_LABEL: Record<BudgetDistribution, string> = {
  PLAN: "jak w planie",
  ROWNO: "równo co miesiąc",
};

// ── Wykonanie ────────────────────────────────────────────────────────────────
export const ACTUAL_KINDS = ["WPLYW", "WYDATEK"] as const;
export type ActualKind = (typeof ACTUAL_KINDS)[number];

export const ACTUAL_KIND_LABEL: Record<ActualKind, string> = {
  WPLYW: "Wpływ",
  WYDATEK: "Wydatek",
};

// ── Tabele CSV ───────────────────────────────────────────────────────────────
export const CSV_TABLES = ["projekty", "zespol", "koszty", "zalozenia", "wykonanie"] as const;
export type CsvTable = (typeof CSV_TABLES)[number];

export const CSV_TABLE_LABEL: Record<CsvTable, string> = {
  projekty: "Projekty i płatności",
  zespol: "Zespół i wynagrodzenia",
  koszty: "Koszty stałe",
  zalozenia: "Założenia",
  wykonanie: "Wykonanie (wpływy i wydatki)",
};

// ── Pomocnicze ───────────────────────────────────────────────────────────────

/** Małe litery, bez polskich znaków i nadmiarowych spacji — do porównywania etykiet. */
export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Polska odmiana po liczbie: 1 projekt, 2 projekty, 5 projektów. */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const mod10 = n % 10;
  const mod100 = n % 100;
  return mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many;
}
