"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { readError, toast } from "@/components/ui/Toaster";
import { CSV_TABLES, CSV_TABLE_LABEL, type CsvTable } from "@/lib/finance/dict";

type Result = { message: string; warnings?: string[] };

/** Wczytanie budżetu z pliku: cały skoroszyt .xlsx albo jedna tabela CSV. */
export function ImportPanel({ defaultYear }: { defaultYear: number }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [year, setYear] = useState(String(defaultYear));
  const [table, setTable] = useState<CsvTable>("projekty");
  const [keepNames, setKeepNames] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isCsv = !!file && /\.csv$/i.test(file.name);
  const isXlsx = !!file && /\.xlsx$/i.test(file.name);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("kind", isCsv ? "csv" : "xlsx");
      form.set("year", year);
      form.set("table", table);
      form.set("keepNames", keepNames ? "1" : "0");
      const res = await fetch("/api/finance/import", { method: "POST", body: form });
      if (!res.ok) {
        setError(await readError(res, "Nie udało się wczytać pliku"));
        return;
      }
      const data = (await res.json()) as Result & { year: number };
      setResult(data);
      toast(data.message, "ok");
      router.push(`/finance?rok=${data.year}`);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor="budget-file" className="eyebrow mb-1.5 block">
          Plik budżetu
        </label>
        <input
          id="budget-file"
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          className="field"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            setResult(null);
            setError(null);
            // Skoroszyt niesie rok w tytule („Budżet 2027”) — pole zostaje do nadpisania.
            const fromName = f?.name.match(/(20\d\d)/)?.[1];
            if (f && /\.xlsx$/i.test(f.name)) setYear(fromName ?? "");
            else if (!year) setYear(String(defaultYear));
          }}
        />
        <p className="mt-1 text-[12px] text-muted">
          <strong>.xlsx</strong> — cały budżet w układzie arkusza „Budżet 2027” (zakładki Założenia, Projekty, Zespół).{" "}
          <strong>.csv</strong> — jedna tabela; pobierz szablon poniżej.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="budget-year" className="eyebrow mb-1.5 block">
            Rok budżetu
          </label>
          <input
            id="budget-year"
            type="number"
            min={2000}
            max={2100}
            className="field"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
          {isXlsx && <p className="mt-1 text-[12px] text-muted">Puste = rok z tytułu arkusza.</p>}
        </div>
        {isCsv && (
          <div>
            <label htmlFor="budget-table" className="eyebrow mb-1.5 block">
              Co zawiera plik CSV
            </label>
            <select id="budget-table" className="field" value={table} onChange={(e) => setTable(e.target.value as CsvTable)}>
              {CSV_TABLES.map((t) => (
                <option key={t} value={t}>
                  {CSV_TABLE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {(isXlsx || (isCsv && table === "zespol")) && (
        <label className="flex items-start gap-2.5 text-[13.5px]">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-black" checked={keepNames} onChange={(e) => setKeepNames(e.target.checked)} />
          <span>
            Zachowaj imiona i nazwiska z zakładki „Zespół”
            <span className="block text-[12px] text-muted">
              Domyślnie CRM zapisuje „Osoba 1, Osoba 2…” — do budżetu wystarczą kwoty, a mniej danych osobowych to mniejsze ryzyko (RODO).
            </span>
          </span>
        </label>
      )}

      <p className="text-[12px] text-muted">
        Import zastępuje dane budżetu tego roku ({isCsv ? "tylko wybraną tabelę" : "założenia, projekty, zespół i koszty stałe; wykonanie zostaje"}).
      </p>

      {error && <p className="rounded-[2px] bg-crit-soft px-3 py-2 text-[13px] text-crit">✕ {error}</p>}
      {result?.warnings && result.warnings.length > 0 && (
        <div className="rounded-[2px] bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
          <p className="font-semibold">! Wczytano z uwagami:</p>
          <ul className="mt-1 list-disc pl-5">
            {result.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <button type="submit" className="btn btn-primary" disabled={!file || (!isCsv && !isXlsx) || pending}>
        {pending ? "Wczytuję…" : "Wczytaj plik"}
      </button>
      {file && !isCsv && !isXlsx && <p className="text-[12px] text-crit">✕ Obsługiwane są pliki .xlsx i .csv.</p>}
    </form>
  );
}
