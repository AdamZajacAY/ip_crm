/**
 * Formatowanie i kalendarz — polskie konwencje, strefa Europe/Warsaw.
 *
 * Serwer na Renderze działa w UTC. Bez jawnej strefy spotkanie o 10:00 serwer
 * pokazałby jako 9:00, a tydzień liczony od poniedziałku zaczynałby się godzinę
 * za późno (zasada ELEVATE OS „czas polski"). Daty bez godziny zapisujemy
 * o północy UTC — w strefie Warszawy wypadają tego samego dnia.
 */

export const APP_TIME_ZONE = "Europe/Warsaw";

const MONEY = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN", maximumFractionDigits: 0 });
const MONEY_COMPACT = new Intl.NumberFormat("pl-PL", {
  style: "currency",
  currency: "PLN",
  notation: "compact",
  maximumFractionDigits: 1,
});
const NUMBER = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 1 });
const DATE = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeZone: APP_TIME_ZONE });
const DATE_SHORT = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "short", timeZone: APP_TIME_ZONE });
const DATE_TIME = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: APP_TIME_ZONE,
});
const TIME = new Intl.DateTimeFormat("pl-PL", { timeStyle: "short", timeZone: APP_TIME_ZONE });
const DAY_KEY = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const OFFSET = new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, timeZoneName: "shortOffset" });
const WEEKDAY = new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, weekday: "short" });

/** Kwota albo „—". Nieznane to nie zero (zasada ELEVATE OS). */
export function formatMoney(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined) return "—";
  return (compact ? MONEY_COMPACT : MONEY).format(value);
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return NUMBER.format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value)}%`;
}

export function formatHours(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${NUMBER.format(value)} h`;
}

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  return DATE.format(new Date(value));
}

export function formatDateShort(value: Date | string | null | undefined): string {
  if (!value) return "—";
  return DATE_SHORT.format(new Date(value));
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "—";
  return DATE_TIME.format(new Date(value));
}

export function formatTime(value: Date | string): string {
  return TIME.format(new Date(value));
}

/** Termin aktywności: z godziną albo sam dzień; zakres od–do dla spotkań. */
export function formatWhen(dueAt: Date | string | null, endAt: Date | string | null, hasTime: boolean): string {
  if (!dueAt) return "bez terminu";
  const multiDay = !!endAt && dayKey(dueAt) !== dayKey(endAt);
  if (!hasTime) return multiDay ? `${formatDate(dueAt)} – ${formatDate(endAt)}` : formatDate(dueAt);
  if (endAt && !multiDay) return `${formatDateTime(dueAt)}–${formatTime(endAt)}`;
  if (endAt) return `${formatDateTime(dueAt)} – ${formatDateTime(endAt)}`;
  return formatDateTime(dueAt);
}

/** Dzień kalendarzowy w strefie firmy: "2026-12-04". */
export function dayKey(value: Date | string): string {
  return DAY_KEY.format(new Date(value));
}

/** Przesunięcie strefy Warszawy względem UTC w minutach dla danej chwili. */
function offsetMinutes(at: Date): number {
  const part = OFFSET.formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = part.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!m) return 0;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/** Chwila odpowiadająca północy w Warszawie dla dnia "YYYY-MM-DD". */
export function warsawMidnight(key: string): Date {
  const [y, mo, d] = key.split("-").map(Number);
  const utcGuess = new Date(Date.UTC(y, mo - 1, d));
  // Offset bierzemy z południa tego dnia — północ w dniu zmiany czasu jest jednoznaczna.
  const noon = new Date(Date.UTC(y, mo - 1, d, 12));
  return new Date(utcGuess.getTime() - offsetMinutes(noon) * 60_000);
}

/** Data bez godziny do zapisu w bazie: północ UTC tego dnia. */
export function dateOnlyUtc(key: string): Date {
  const [y, mo, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d));
}

function addDaysKey(key: string, days: number): string {
  const [y, mo, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d + days));
  return t.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

/** Ile dni kalendarzowych do terminu; ujemne = po terminie. */
export function daysUntil(value: Date | string | null | undefined, now: Date = new Date()): number | null {
  if (!value) return null;
  const target = Date.parse(dayKey(value));
  const today = Date.parse(dayKey(now));
  return Math.round((target - today) / 86_400_000);
}

export function daysBetween(a: Date | string, b: Date | string): number {
  return Math.round((Date.parse(dayKey(b)) - Date.parse(dayKey(a))) / 86_400_000);
}

// ── Okresy ───────────────────────────────────────────────────────────────────

export type Period = { start: Date; end: Date; label: string; key: string };

const WEEKDAY_INDEX: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

/** Tydzień poniedziałek–niedziela w strefie Warszawy, zawierający `at`. */
export function weekOf(at: Date = new Date()): Period {
  const key = dayKey(at);
  const monday = addDaysKey(key, -WEEKDAY_INDEX[WEEKDAY.format(at)]);
  const nextMonday = addDaysKey(monday, 7);
  const sunday = addDaysKey(monday, 6);
  return {
    start: warsawMidnight(monday),
    end: warsawMidnight(nextMonday),
    key: monday,
    label: `${DATE_SHORT.format(dateOnlyUtc(monday))} – ${DATE_SHORT.format(dateOnlyUtc(sunday))}`,
  };
}

/** Ostatnie `count` tygodni, od najstarszego do bieżącego. */
export function lastWeeks(count: number, at: Date = new Date()): Period[] {
  const current = weekOf(at);
  const out: Period[] = [];
  for (let i = count - 1; i >= 0; i--) out.push(weekOf(addDays(current.start, -7 * i + 1)));
  return out;
}

export function monthOf(at: Date = new Date()): Period {
  const [y, m] = dayKey(at).split("-").map(Number);
  const startKey = `${y}-${String(m).padStart(2, "0")}-01`;
  const endKey = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return {
    start: warsawMidnight(startKey),
    end: warsawMidnight(endKey),
    key: startKey.slice(0, 7),
    label: new Intl.DateTimeFormat("pl-PL", { month: "long", year: "numeric", timeZone: "UTC" }).format(
      dateOnlyUtc(startKey),
    ),
  };
}

export function quarterOf(at: Date = new Date()): Period {
  const [y, m] = dayKey(at).split("-").map(Number);
  const q = Math.floor((m - 1) / 3);
  const startMonth = q * 3 + 1;
  const startKey = `${y}-${String(startMonth).padStart(2, "0")}-01`;
  const endKey = q === 3 ? `${y + 1}-01-01` : `${y}-${String(startMonth + 3).padStart(2, "0")}-01`;
  return { start: warsawMidnight(startKey), end: warsawMidnight(endKey), key: `${y}-Q${q + 1}`, label: `Q${q + 1} ${y}` };
}

export function yearOf(at: Date = new Date()): Period {
  const y = Number(dayKey(at).slice(0, 4));
  return {
    start: warsawMidnight(`${y}-01-01`),
    end: warsawMidnight(`${y + 1}-01-01`),
    key: String(y),
    label: String(y),
  };
}

/** Jaka część okresu już minęła (0–1) — podstawa oceny tempa wskaźników narastających. */
export function elapsedShare(period: Period, now: Date = new Date()): number {
  const total = period.end.getTime() - period.start.getTime();
  const done = Math.min(Math.max(now.getTime() - period.start.getTime(), 0), total);
  return total > 0 ? done / total : 1;
}

export function inPeriod(value: Date | string | null | undefined, period: { start: Date; end: Date }): boolean {
  if (!value) return false;
  const t = new Date(value).getTime();
  return t >= period.start.getTime() && t < period.end.getTime();
}

/** Wartość dla pola <input type="date">. */
export function toDateInput(value: Date | string | null | undefined): string {
  return value ? dayKey(value) : "";
}

/** Wartość dla pola <input type="datetime-local"> w strefie Warszawy. */
export function toDateTimeInput(value: Date | string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** "2026-12-07T10:00" (czas warszawski) → chwila w UTC. */
export function fromDateTimeInput(value: string): Date {
  const [datePart, timePart = "00:00"] = value.split("T");
  const midnight = warsawMidnight(datePart);
  const [h, mi] = timePart.split(":").map(Number);
  // Dodajemy godziny do północy warszawskiej; w dniu zmiany czasu offset koryguje się sam.
  const naive = new Date(midnight.getTime() + (h * 60 + mi) * 60_000);
  const drift = offsetMinutes(midnight) - offsetMinutes(naive);
  return new Date(naive.getTime() + drift * 60_000);
}
