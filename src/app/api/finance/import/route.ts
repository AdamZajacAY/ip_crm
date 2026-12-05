import { CSV_TABLES, CSV_TABLE_LABEL, plural, type CsvTable } from "@/lib/finance/dict";
import { ApiError, ok, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { CsvError, importCsv, MAX_CSV_BYTES } from "@/server/finance/csv";
import { importWorkbook } from "@/server/finance/service";
import { saveCsvTable } from "@/server/finance/store";
import { MAX_XLSX_BYTES } from "@/server/finance/xlsx";

/**
 * Import budżetu z pliku: cały skoroszyt .xlsx albo jedna tabela CSV.
 * Formularz multipart: file, kind (xlsx | csv), table (dla CSV), year, keepNames.
 */
export const POST = withAuth("finance", async (user, req) => {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_XLSX_BYTES + 64 * 1024) throw new ApiError(413, "Plik jest za duży (limit 10 MB).");

  const form = await req.formData().catch(() => {
    throw new ApiError(400, "Nieprawidłowy formularz — wybierz plik jeszcze raz.");
  });
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw new ApiError(422, "Wybierz plik do wczytania.");
  const kind = String(form.get("kind") ?? "");
  const yearRaw = String(form.get("year") ?? "").trim();
  const year = yearRaw ? Number(yearRaw) : null;
  if (year !== null && (!Number.isInteger(year) || year < 2000 || year > 2100)) throw new ApiError(422, "Nieprawidłowy rok budżetu.");
  const keepNames = form.get("keepNames") === "1";
  const fileName = file.name.slice(0, 200) || "plik";

  if (kind === "xlsx") {
    if (file.size > MAX_XLSX_BYTES) throw new ApiError(413, "Plik jest za duży (limit 10 MB).");
    const summary = await importWorkbook(Buffer.from(await file.arrayBuffer()), {
      fileName,
      year,
      keepNames,
      userId: user.id,
      kind: "XLSX",
    });
    return ok({ ...summary, message: `Wczytano budżet ${summary.year}: ${summary.projects} ${plural(summary.projects, "projekt", "projekty", "projektów")}, ${summary.team} ${plural(summary.team, "osoba", "osoby", "osób")}, ${summary.fixedCosts} ${plural(summary.fixedCosts, "pozycja", "pozycje", "pozycji")} kosztów.` });
  }

  if (kind === "csv") {
    const table = String(form.get("table") ?? "") as CsvTable;
    if (!CSV_TABLES.includes(table)) throw new ApiError(422, "Wybierz, którą tabelę zawiera plik CSV.");
    if (!year) throw new ApiError(422, "Wybierz rok budżetu.");
    if (file.size > MAX_CSV_BYTES) throw new ApiError(413, "Plik CSV jest za duży (limit 2 MB).");
    const bytes = new Uint8Array(await file.arrayBuffer());
    // Excel na Windows zapisuje CSV w Windows-1250 — bez tego „ł” i „ś” zamieniają się w krzaki.
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("windows-1250").decode(bytes);
    }
    let result;
    try {
      result = importCsv(table, text, { keepNames });
    } catch (err) {
      if (err instanceof CsvError) throw new ApiError(422, err.message);
      throw err;
    }
    if (result.rows === 0) throw new ApiError(422, "W pliku nie ma żadnego wiersza z danymi.");
    await saveCsvTable(year, table, result, { kind: "CSV", name: fileName, userId: user.id });
    await audit(user.id, "IMPORT", "finance_budget", String(year), { source: "CSV", table, file: fileName, rows: result.rows });
    return ok({
      year,
      rows: result.rows,
      warnings: result.warnings,
      message: `${CSV_TABLE_LABEL[table]}: wczytano ${result.rows} ${plural(result.rows, "wiersz", "wiersze", "wierszy")} do budżetu ${year}.`,
    });
  }

  throw new ApiError(422, "Nieznany rodzaj pliku — wybierz .xlsx albo .csv.");
});
