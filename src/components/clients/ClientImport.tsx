"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/ui/FormDialog";
import { readError, toast } from "@/components/ui/Toaster";
import { Pill } from "@/components/ui/primitives";
import { CLIENT_STATUS_LABEL, ORG_TYPE_LABEL, labelOf, type OrgArea } from "@/lib/domain";
import { plural } from "@/lib/text";

type Row = {
  line: number;
  name: string;
  segment: string | null;
  orgType: string | null;
  status: string | null;
  city: string | null;
  result: "DODAJ" | "JEST" | "BLAD";
  message: string | null;
};
type Check = { rows: Row[]; summary: { toAdd: number; existing: number; errors: number } };

const RESULT: Record<Row["result"], { label: string; tone: "good" | "neutral" | "crit" }> = {
  DODAJ: { label: "✓ do dodania", tone: "good" },
  JEST: { label: "– pominięty", tone: "neutral" },
  BLAD: { label: "✕ błąd", tone: "crit" },
};

/**
 * Import firm z CSV: wybór pliku → podgląd → dodanie. Ponowne wczytanie nie dubluje firm.
 * Wiersz bez statusu trafia tam, skąd importujemy: w „Leadach” na listę docelową, w „Klientach” jako klient.
 */
export function ClientImport({ area }: { area: OrgArea }) {
  const fallback = area === "clients" ? "KLIENT" : "CEL";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const [pending, setPending] = useState(false);

  function close() {
    setOpen(false);
    setFile(null);
    setCheck(null);
  }

  async function send(mode: "check" | "import") {
    if (!file) {
      toast("Wybierz plik CSV.");
      return;
    }
    const form = new FormData();
    form.set("file", file);
    form.set("mode", mode);
    form.set("defaultStatus", fallback);
    setPending(true);
    try {
      const res = await fetch("/api/clients/import", { method: "POST", body: form });
      if (!res.ok) {
        toast(await readError(res));
        return;
      }
      const body = await res.json();
      if (mode === "check") {
        setCheck(body as Check);
        return;
      }
      toast(body.message ?? "Dodano", "ok");
      close();
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  const s = check?.summary;
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>
        Import z CSV
      </button>
      {open && (
        <Modal title={area === "clients" ? "Import klientów z pliku CSV" : "Import leadów z pliku CSV"} onClose={close} wide>
          <div className="space-y-4 text-[13px]">
            <p className="text-ink-soft">
              Jeden wiersz = jedna organizacja. Wymagana jest <strong>Nazwa</strong> oraz <strong>Segment</strong> (A–D) albo{" "}
              <strong>Typ organizacji</strong>. Pozostałe kolumny: Status (puste = „{CLIENT_STATUS_LABEL[fallback]}”), Miasto, Region, Adres,
              Strona www, NIP, Notatki. Firma o tej samej nazwie nie zostanie dodana drugi raz. Osoby kontaktowe dodaj potem na karcie firmy
              (wymagają podstawy prawnej RODO).
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="eyebrow mb-1 block">Plik CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="field"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] ?? null);
                    setCheck(null);
                  }}
                />
              </label>
              <button type="button" className="btn btn-secondary" disabled={!file || pending} onClick={() => send("check")}>
                {pending && !check ? "Sprawdzam…" : "Sprawdź plik"}
              </button>
              <a href="/api/clients/import?szablon=1" download="klienci-szablon.csv" className="link pb-2 text-[12.5px]">
                Pobierz szablon CSV
              </a>
            </div>

            {check && s && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone="good">
                    ✓ {s.toAdd} do dodania
                  </Pill>
                  {s.existing > 0 && <Pill tone="neutral">– {s.existing} już {plural(s.existing, "jest", "są", "jest")}</Pill>}
                  {s.errors > 0 && (
                    <Pill tone="crit">
                      ✕ {s.errors} {plural(s.errors, "wiersz", "wiersze", "wierszy")} z błędem
                    </Pill>
                  )}
                </div>
                <div className="max-h-[50vh] overflow-auto rounded-[3px] border border-line">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th className="num">Wiersz</th>
                        <th>Nazwa</th>
                        <th>Segment</th>
                        <th>Typ</th>
                        <th>Status</th>
                        <th>Miasto</th>
                        <th>Wynik</th>
                      </tr>
                    </thead>
                    <tbody>
                      {check.rows.map((r) => (
                        <tr key={r.line}>
                          <td className="num text-muted">{r.line}</td>
                          <td className="font-semibold">{r.name || "—"}</td>
                          <td>{r.segment ?? "—"}</td>
                          <td>{r.orgType ? labelOf(ORG_TYPE_LABEL, r.orgType) : "—"}</td>
                          <td>{labelOf(CLIENT_STATUS_LABEL, r.status ?? fallback)}</td>
                          <td>{r.city ?? "—"}</td>
                          <td>
                            <Pill tone={RESULT[r.result].tone}>{RESULT[r.result].label}</Pill>
                            {r.message && <span className="mt-0.5 block text-[11.5px] text-muted">{r.message}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {s.errors > 0 && <span className="mr-auto text-[12px] text-muted">Wiersze z błędem zostaną pominięte — popraw je w pliku i wczytaj ponownie.</span>}
                  <button type="button" className="btn btn-ghost" onClick={close}>
                    Anuluj
                  </button>
                  <button type="button" className="btn btn-primary" disabled={s.toAdd === 0 || pending} onClick={() => send("import")}>
                    {pending ? "Dodaję…" : `Dodaj ${s.toAdd} ${plural(s.toAdd, "firmę", "firmy", "firm")}`}
                  </button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
