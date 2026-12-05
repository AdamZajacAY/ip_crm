import type { z } from "zod";
import {
  CLIENT_STATUSES,
  CLIENT_STATUS_LABEL,
  ORG_TYPES,
  ORG_TYPE_LABEL,
  ORG_TYPE_SEGMENT,
  SEGMENTS,
  SEGMENT_LABEL,
  type ClientStatus,
  type OrgType,
  type Segment,
} from "@/lib/domain";
import { normalizeText } from "@/lib/text";
import { CsvError, csvCell, csvHeader, parseCsv, toCsv } from "@/server/csv";
import { clientCreateSchema } from "@/server/validators/schemas";

/**
 * Import klientów (organizacji) z pliku CSV — np. lista docelowa outreachu albo
 * klienci z bieżących projektów. Tylko organizacje: osoby kontaktowe mają podstawę
 * prawną i źródło danych (RODO), więc dodaje się je ręcznie na karcie klienta.
 *
 * Każdy wiersz przechodzi przez ten sam schemat co formularz „Nowy klient”.
 * Klient o tej samej nazwie (bez wielkości liter i polskich znaków) nie jest
 * dodawany drugi raz — ponowne wczytanie tego samego pliku niczego nie dubluje.
 */

export const MAX_CLIENT_CSV_BYTES = 1024 * 1024;
export const MAX_CLIENT_ROWS = 500;

export type ClientImportData = z.infer<typeof clientCreateSchema>;
export type ClientImportResult = "DODAJ" | "JEST" | "BLAD";

export type ClientImportRow = {
  /** Numer wiersza w pliku (nagłówek = 1) — tak, jak widać go w Excelu */
  line: number;
  name: string;
  segment: Segment | null;
  orgType: OrgType | null;
  status: ClientStatus | null;
  city: string | null;
  result: ClientImportResult;
  message: string | null;
  data: ClientImportData | null;
};

export const CLIENT_CSV_COLUMNS = ["Nazwa", "Segment", "Typ organizacji", "Status", "Miasto", "Region", "Adres", "Strona www", "NIP", "Notatki"];

/** Szablon do pobrania: nagłówek i jeden przykładowy wiersz. */
export function clientCsvTemplate(): string {
  return toCsv([
    CLIENT_CSV_COLUMNS,
    ["Przykładowy TBS sp. z o.o.", "B", "TBS", "Klient", "Warszawa", "mazowieckie", "", "", "", "Usuń ten wiersz i wpisz swoich klientów"],
  ]);
}

/** Kod albo etykieta ze słownika; "" → undefined (puste pole), nieznane → null. */
function fromDictionary<T extends string>(raw: string, codes: readonly T[], labels: Record<T, string>): T | null | undefined {
  const v = normalizeText(raw);
  if (!v) return undefined;
  return codes.find((c) => normalizeText(c) === v || normalizeText(labels[c]) === v) ?? null;
}

/** „A”, „a”, „A — Zamawiający publiczni” albo sama etykieta segmentu. */
function parseSegment(raw: string): Segment | null | undefined {
  const v = normalizeText(raw);
  if (!v) return undefined;
  const letter = /^([abcd])(\b|$)/.exec(v)?.[1]?.toUpperCase();
  if (letter) return letter as Segment;
  return fromDictionary(raw, SEGMENTS, SEGMENT_LABEL);
}

const list = (labels: Record<string, string>) => Object.values(labels).join(", ");

/** Wiersze pliku z wynikiem „DODAJ” albo „BLAD” — bez zaglądania do bazy (duplikaty oznacza trasa API). */
export function parseClientsCsv(text: string): ClientImportRow[] {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new CsvError("Plik jest pusty albo ma tylko nagłówek.");
  if (rows.length - 1 > MAX_CLIENT_ROWS) throw new CsvError(`Plik ma ${rows.length - 1} wierszy — jednorazowo można wczytać najwyżej ${MAX_CLIENT_ROWS}.`);

  const h = csvHeader(rows[0]);
  const col = {
    name: h.find((x) => x === "nazwa", (x) => x.startsWith("nazwa"), (x) => x === "klient", (x) => x.startsWith("organizacja")),
    segment: h.find((x) => x.startsWith("segment")),
    orgType: h.find((x) => x.startsWith("typ"), (x) => x.startsWith("rodzaj")),
    status: h.find((x) => x.startsWith("status")),
    city: h.find((x) => x.startsWith("miasto"), (x) => x.startsWith("miejscowosc")),
    region: h.find((x) => x.startsWith("region"), (x) => x.startsWith("wojewodztwo")),
    address: h.find((x) => x.startsWith("adres")),
    website: h.find((x) => x.startsWith("strona"), (x) => x === "www"),
    nip: h.find((x) => x === "nip"),
    notes: h.find((x) => x.startsWith("notatki"), (x) => x.startsWith("uwagi"), (x) => x.startsWith("opis")),
  };
  if (col.name === null) throw new CsvError("Brak kolumny „Nazwa” — pobierz szablon i porównaj nagłówki.");

  return rows.slice(1).map((r, i): ClientImportRow => {
    const line = i + 2;
    const name = csvCell(r, col.name);
    const segment = parseSegment(csvCell(r, col.segment));
    const orgType = fromDictionary(csvCell(r, col.orgType), ORG_TYPES, ORG_TYPE_LABEL);
    const status = fromDictionary(csvCell(r, col.status), CLIENT_STATUSES, CLIENT_STATUS_LABEL);
    const city = csvCell(r, col.city) || null;
    const row = { line, name, segment: segment ?? null, orgType: orgType ?? null, status: status ?? null, city };
    const fail = (message: string): ClientImportRow => ({ ...row, result: "BLAD", message, data: null });

    if (!name) return fail("brak nazwy");
    if (segment === null) return fail(`nieznany segment „${csvCell(r, col.segment)}” — wpisz A, B, C albo D`);
    if (orgType === null) return fail(`nieznany typ organizacji „${csvCell(r, col.orgType)}” — dozwolone: ${list(ORG_TYPE_LABEL)}`);
    if (status === null) return fail(`nieznany status „${csvCell(r, col.status)}” — dozwolone: ${list(CLIENT_STATUS_LABEL)}`);
    // Segment wynika z typu organizacji tak samo jak w formularzu; bez obu nie zgadujemy.
    const seg = segment ?? (orgType ? ORG_TYPE_SEGMENT[orgType] : undefined);
    if (!seg) return fail("brak segmentu (A–D) i typu organizacji — wpisz przynajmniej jedno");

    const parsed = clientCreateSchema.safeParse({
      name,
      segment: seg,
      orgType: orgType ?? undefined,
      status: status ?? undefined,
      city: city ?? undefined,
      region: csvCell(r, col.region) || undefined,
      address: csvCell(r, col.address) || undefined,
      website: csvCell(r, col.website) || undefined,
      nip: csvCell(r, col.nip) || undefined,
      notes: csvCell(r, col.notes) || undefined,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return fail(`${issue.path.join(".") || "wiersz"}: ${issue.message}`);
    }
    return { ...row, segment: seg, result: "DODAJ", message: null, data: parsed.data };
  });
}

/** Klucz porównania nazw: „TBS  Pomorska” = „tbs pomorska”. */
export const clientNameKey = (name: string) => normalizeText(name);
