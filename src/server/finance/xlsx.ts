import { inflateRawSync } from "node:zlib";

/**
 * Minimalny czytnik plików .xlsx (Excel, Google Sheets, LibreOffice) bez zewnętrznej
 * biblioteki: rozpakowanie ZIP (node:zlib) i odczyt XML arkuszy. Zwraca wartości
 * komórek, tekst formuł i błędy formuł (#NUM!, #REF!…).
 *
 * Plik pochodzi od użytkownika albo z Dysku, więc limity chronią serwer przed
 * „bombą zip” (mały plik, który po rozpakowaniu ma gigabajty).
 */

export const MAX_XLSX_BYTES = 10 * 1024 * 1024;
const MAX_ENTRIES = 2000;
const MAX_ENTRY_BYTES = 40 * 1024 * 1024;
const MAX_TOTAL_BYTES = 120 * 1024 * 1024;

export class XlsxError extends Error {}

const ERROR_RE = /^#(NUM!|REF!|DIV\/0!|VALUE!|N\/A|NAME\?|NULL!|ERROR!|SPILL!|CALC!)$/;

export type Cell = {
  ref: string;
  row: number;
  col: number;
  /** Liczba, tekst, wartość logiczna albo null (pusta komórka z samą formułą) */
  value: number | string | boolean | null;
  /** Tekst formuły bez znaku „=” */
  formula: string | null;
  /** Kod błędu formuły, np. "#NUM!" */
  error: string | null;
};

export type Sheet = {
  name: string;
  cells: Map<string, Cell>;
  maxRow: number;
  maxCol: number;
};

export type Workbook = { sheets: Sheet[] };

// ── ZIP ──────────────────────────────────────────────────────────────────────

function readZip(buf: Buffer): Map<string, Buffer> {
  if (buf.length < 22 || buf.readUInt32LE(0) !== 0x04034b50) throw new XlsxError("To nie jest plik .xlsx (brak archiwum ZIP).");
  // Koniec katalogu centralnego (EOCD) — szukamy od końca, komentarz ma najwyżej 64 KB.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new XlsxError("Uszkodzony plik .xlsx (brak katalogu archiwum).");
  const entries = buf.readUInt16LE(eocd + 10);
  let ptr = buf.readUInt32LE(eocd + 16);
  if (entries > MAX_ENTRIES) throw new XlsxError("Plik .xlsx ma podejrzanie dużo elementów.");

  const out = new Map<string, Buffer>();
  let total = 0;
  for (let n = 0; n < entries; n++) {
    if (ptr + 46 > buf.length || buf.readUInt32LE(ptr) !== 0x02014b50) throw new XlsxError("Uszkodzony katalog archiwum .xlsx.");
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const size = buf.readUInt32LE(ptr + 24);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.toString("utf8", ptr + 46, ptr + 46 + nameLen);
    ptr += 46 + nameLen + extraLen + commentLen;

    if (compSize === 0xffffffff || size === 0xffffffff) throw new XlsxError("Plik .xlsx jest za duży (ZIP64).");
    if (size > MAX_ENTRY_BYTES) throw new XlsxError("Element pliku .xlsx jest za duży.");
    total += size;
    if (total > MAX_TOTAL_BYTES) throw new XlsxError("Plik .xlsx po rozpakowaniu jest za duży.");
    // Potrzebujemy tylko XML-i; obrazy i wydruki pomijamy.
    if (!/\.(xml|rels)$/i.test(name)) continue;

    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new XlsxError("Uszkodzony element archiwum .xlsx.");
    }
    const start = localOffset + 30 + buf.readUInt16LE(localOffset + 26) + buf.readUInt16LE(localOffset + 28);
    const data = buf.subarray(start, start + compSize);
    if (method === 0) out.set(name, Buffer.from(data));
    else if (method === 8) out.set(name, inflateRawSync(data, { maxOutputLength: MAX_ENTRY_BYTES }));
    else throw new XlsxError("Nieobsługiwana kompresja w pliku .xlsx.");
  }
  return out;
}

// ── XML ──────────────────────────────────────────────────────────────────────

function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    const k = e.toLowerCase();
    if (k === "amp") return "&";
    if (k === "lt") return "<";
    if (k === "gt") return ">";
    if (k === "quot") return '"';
    if (k === "apos") return "'";
    const code = k.startsWith("#x") ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : "";
  });
}

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:]+)\s*=\s*"([^"]*)"/g)) out[m[1]] = decodeXml(m[2]);
  return out;
}

/** Tekst ze wszystkich <t> w elemencie, bez transkrypcji fonetycznej (<rPh>). */
function textOf(xml: string): string {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let out = "";
  for (const m of clean.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) out += decodeXml(m[1]);
  return out;
}

export function colToIndex(col: string): number {
  let n = 0;
  for (const ch of col.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

export function indexToCol(index: number): string {
  let s = "";
  let n = index;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function resolveTarget(target: string): string {
  const t = target.replace(/^\//, "");
  return t.startsWith("xl/") ? t : `xl/${t}`;
}

// ── Skoroszyt ────────────────────────────────────────────────────────────────

export function readXlsx(buf: Buffer): Workbook {
  if (buf.length > MAX_XLSX_BYTES) throw new XlsxError("Plik jest za duży (limit 10 MB).");
  const files = readZip(buf);
  const text = (name: string) => files.get(name)?.toString("utf8") ?? null;

  const workbookXml = text("xl/workbook.xml");
  const relsXml = text("xl/_rels/workbook.xml.rels");
  if (!workbookXml || !relsXml) throw new XlsxError("To nie jest skoroszyt Excela (brak xl/workbook.xml).");

  const shared: string[] = [];
  const sharedXml = text("xl/sharedStrings.xml");
  if (sharedXml) for (const m of sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) shared.push(textOf(m[1]));

  const targets = new Map<string, string>();
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*\/?>/g)) {
    const a = attrs(m[0]);
    if (a.Id && a.Target) targets.set(a.Id, resolveTarget(a.Target));
  }

  const sheets: Sheet[] = [];
  for (const m of workbookXml.matchAll(/<sheet\b[^>]*\/?>/g)) {
    const a = attrs(m[0]);
    const rid = a["r:id"] ?? Object.entries(a).find(([k]) => k.endsWith(":id"))?.[1];
    const path = rid ? targets.get(rid) : undefined;
    const xml = path ? text(path) : null;
    if (!a.name || !xml) continue;
    sheets.push(parseSheet(a.name, xml, shared));
  }
  if (sheets.length === 0) throw new XlsxError("Skoroszyt nie zawiera żadnego arkusza.");
  return { sheets };
}

function parseSheet(name: string, xml: string, shared: string[]): Sheet {
  const cells = new Map<string, Cell>();
  let maxRow = 0;
  let maxCol = 0;
  const data = xml.match(/<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>/)?.[1] ?? "";
  for (const m of data.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const a = attrs(m[1]);
    const ref = a.r;
    if (!ref) continue;
    const pos = ref.match(/^([A-Z]+)(\d+)$/);
    if (!pos) continue;
    const inner = m[2] ?? "";
    const formulaMatch = inner.match(/<f\b[^>]*>([\s\S]*?)<\/f>/);
    const formula = formulaMatch ? decodeXml(formulaMatch[1]) : null;
    const rawV = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1];
    const v = rawV === undefined ? undefined : decodeXml(rawV);

    let value: Cell["value"] = null;
    let error: string | null = null;
    switch (a.t) {
      case "s":
        value = v === undefined ? null : (shared[Number(v)] ?? null);
        break;
      case "inlineStr":
        value = textOf(inner);
        break;
      case "str":
        value = v ?? null;
        break;
      case "b":
        value = v === "1";
        break;
      case "e":
        error = v ?? "#ERR";
        break;
      default:
        if (v !== undefined && v !== "") {
          const num = Number(v);
          value = Number.isFinite(num) ? num : v;
        }
    }
    // Google Sheets zapisuje błąd formuły jako tekst (t="str"), nie jako typ "e".
    if (error === null && formula !== null && typeof value === "string" && ERROR_RE.test(value)) {
      error = value;
      value = null;
    }
    if (value === null && formula === null && error === null) continue;
    const row = Number(pos[2]);
    const col = colToIndex(pos[1]);
    maxRow = Math.max(maxRow, row);
    maxCol = Math.max(maxCol, col);
    cells.set(ref, { ref, row, col, value, formula, error });
  }
  return { name, cells, maxRow, maxCol };
}

// ── Dostęp do komórek ────────────────────────────────────────────────────────

export function cellAt(sheet: Sheet, row: number, col: number): Cell | undefined {
  return sheet.cells.get(`${indexToCol(col)}${row}`);
}

export function numberAt(sheet: Sheet, row: number, col: number): number | null {
  const v = cellAt(sheet, row, col)?.value;
  if (typeof v === "number") return v;
  if (typeof v === "string") return parseLooseNumber(v);
  return null;
}

export function textAt(sheet: Sheet, row: number, col: number): string {
  const v = cellAt(sheet, row, col)?.value;
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

/** "1 234,56", "15%", "0,15", "-12.5" → liczba; tekst nieliczbowy → null. */
export function parseLooseNumber(raw: string): number | null {
  let s = raw.trim().replace(/[\s ]/g, "").replace(/zł|pln/gi, "");
  if (!s) return null;
  const percent = s.endsWith("%");
  if (percent) s = s.slice(0, -1);
  if (s.includes(",") && s.includes(".")) {
    // Separator dziesiętny to ten, który występuje jako ostatni.
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  if (!/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return percent ? n / 100 : n;
}
