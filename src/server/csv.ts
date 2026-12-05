import { normalizeText } from "@/lib/text";

/**
 * Wspólne narzędzia CSV (Finanse, Klienci): odczyt pliku z Excela albo Google Sheets
 * i zapis w formacie, który polski Excel otwiera bez kreatora importu.
 */

/** Błąd treści pliku — komunikat idzie wprost do użytkownika. */
export class CsvError extends Error {}

/** Excel na Windows zapisuje CSV w Windows-1250 — bez tego „ł” i „ś” zamieniają się w krzaki. */
export function decodeCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1250").decode(bytes);
  }
}

function detectDelimiter(firstLine: string): string {
  const counts = [";", ",", "\t"].map((d) => ({ d, n: firstLine.split(d).length - 1 }));
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ";";
}

/** Wiersze pliku CSV (separator „;”, „,” albo tabulator — wykrywany z pierwszej linii). Puste wiersze pomija. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const delim = detectDelimiter(firstLine);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") quoted = true;
    else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export type CsvHeader = { find: (...tests: ((h: string) => boolean)[]) => number | null; raw: string[] };

/** Nagłówek pliku: kolumny szukane po nazwie (bez wielkości liter i polskich znaków), w dowolnej kolejności. */
export function csvHeader(row: string[]): CsvHeader {
  const norm = row.map((h) => normalizeText(h));
  return {
    raw: row,
    find: (...tests) => {
      for (const t of tests) {
        const i = norm.findIndex((h) => h && t(h));
        if (i >= 0) return i;
      }
      return null;
    },
  };
}

/** Wartość komórki bez spacji na brzegach; brak kolumny albo komórki → "". */
export const csvCell = (row: string[], i: number | null) => (i === null ? "" : (row[i] ?? "").trim());

const NUMBER = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2, useGrouping: false });

function csvValue(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "number" ? NUMBER.format(v) : v;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV dla polskiego Excela: UTF-8 z BOM, separator „;”, przecinek dziesiętny. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return "﻿" + rows.map((r) => r.map(csvValue).join(";")).join("\r\n") + "\r\n";
}

export const csvResponse = (body: string, name: string) =>
  new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
