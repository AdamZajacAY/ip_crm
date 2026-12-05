import type { Role } from "@/lib/domain";

/**
 * Uprawnienia IP CRM. Egzekwowane po stronie serwera — interfejs jedynie ukrywa
 * to, czego dana rola i tak by nie zapisała (zasada ELEVATE OS).
 *
 * Role wynikają z podziału pracy w prezentacji: wspólnik ds. komercji sprzedaje,
 * COO koordynuje, kierownicy projektów proszą o referencje i notują polecenia.
 */

export const MODULES = [
  "dashboard",
  "pipeline",
  "clients",
  "activities",
  "sources",
  "kpi",
  "time",
  "privacy",
  "finance",
  "account",
  "admin",
] as const;
export type ModuleKey = (typeof MODULES)[number];

const READ_ACCESS: Record<ModuleKey, Role[]> = {
  dashboard: ["ADMIN", "PARTNER", "COO", "ARCHITEKT"],
  pipeline: ["ADMIN", "PARTNER", "COO", "ARCHITEKT"],
  clients: ["ADMIN", "PARTNER", "COO", "ARCHITEKT"],
  activities: ["ADMIN", "PARTNER", "COO", "ARCHITEKT"],
  sources: ["ADMIN", "PARTNER", "COO", "ARCHITEKT"],
  // KPI pokazują wartości sprzedaży — te same role co pola finansowe.
  kpi: ["ADMIN", "PARTNER", "COO"],
  time: ["ADMIN", "PARTNER", "COO"],
  // Rejestr żądań RODO, przegląd retencji, eksport danych osoby — zarząd i koordynacja.
  privacy: ["ADMIN", "PARTNER", "COO"],
  // Budżet firmy: wynik, gotówka i wynagrodzenia zespołu — wyłącznie zarząd.
  finance: ["ADMIN", "PARTNER"],
  // Własne konto: hasło, weryfikacja dwuetapowa, eksport własnych danych — każdy.
  account: ["ADMIN", "PARTNER", "COO", "ARCHITEKT"],
  admin: ["ADMIN"],
};

export function canRead(role: Role, module: ModuleKey): boolean {
  return READ_ACCESS[module].includes(role);
}

/** Pełny zapis w sprzedaży: klienci, szanse, źródła leadów. */
export function canWriteSales(role: Role): boolean {
  return role === "ADMIN" || role === "PARTNER" || role === "COO";
}

/** Honorarium i budżety inwestycji. Architekt widzi proces, nie kwoty. */
export function canSeeFinancials(role: Role): boolean {
  return role === "ADMIN" || role === "PARTNER" || role === "COO";
}

/** Decyzja zarządu przy wyniku karty go/no-go 8–11 pkt. */
export function canDecideBoard(role: Role): boolean {
  return role === "ADMIN" || role === "PARTNER";
}

/** Cele wskaźników ustawia zarząd. */
export function canEditTargets(role: Role): boolean {
  return role === "ADMIN" || role === "PARTNER";
}

/**
 * Nieodwracalna anonimizacja osoby (art. 17) — tylko zarząd. COO prowadzi rejestr
 * żądań i eksportuje dane, ale usunięcia nie wykonuje sam.
 */
export function canErasePersonalData(role: Role): boolean {
  return role === "ADMIN" || role === "PARTNER";
}

export function isAdmin(role: Role): boolean {
  return role === "ADMIN";
}
