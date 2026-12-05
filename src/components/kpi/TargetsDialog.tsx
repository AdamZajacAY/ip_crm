"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Modal } from "@/components/ui/FormDialog";
import { readError, toast } from "@/components/ui/Toaster";

export type TargetRow = { key: string; label: string; group: string; unit: string; defaultTarget: number; target: number };

const UNIT: Record<string, string> = { COUNT: "", PERCENT: "%", HOURS: "h", DAYS: "dni" };

/** Cele ustawia zarząd; puste pole = wartość z prezentacji. */
export function TargetsDialog({ rows }: { rows: TargetRow[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.key, String(r.target)])),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const groups = [...new Set(rows.map((r) => r.group))];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const targets: Record<string, number> = {};
    for (const r of rows) {
      const raw = values[r.key]?.trim();
      const n = raw ? Number(raw.replace(",", ".")) : r.defaultTarget;
      if (!Number.isFinite(n) || n < 0) {
        setError(`Nieprawidłowa wartość: ${r.label}`);
        setPending(false);
        return;
      }
      targets[r.key] = n;
    }
    try {
      const res = await fetch("/api/targets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targets }),
      });
      if (!res.ok) {
        setError(await readError(res));
        return;
      }
      toast("Cele zapisane", "ok");
      setOpen(false);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>
        Cele
      </button>
      {open && (
        <Modal title="Cele wskaźników" onClose={() => setOpen(false)} wide>
          <p className="-mt-1 mb-4 text-[13px] text-ink-soft">
            Domyślne wartości pochodzą z prezentacji. Zmiana dotyczy oceny wszystkich okresów — historia wartości się nie
            zmienia, bo wskaźniki są liczone z danych.
          </p>
          <form onSubmit={submit} className="space-y-5">
            {groups.map((g) => (
              <fieldset key={g}>
                <legend className="eyebrow mb-2 w-full border-b border-line pb-1.5">{g}</legend>
                <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                  {rows
                    .filter((r) => r.group === g)
                    .map((r) => (
                      <label key={r.key} className="flex items-center justify-between gap-3 text-[13px]">
                        <span className="min-w-0">
                          {r.label}
                          {Number(values[r.key]) !== r.defaultTarget && (
                            <span className="block text-[11px] text-muted">z prezentacji: {r.defaultTarget}</span>
                          )}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <input
                            className="field w-20 text-right"
                            inputMode="decimal"
                            value={values[r.key]}
                            onChange={(e) => setValues((v) => ({ ...v, [r.key]: e.target.value }))}
                          />
                          <span className="w-6 text-[12px] text-muted">{UNIT[r.unit]}</span>
                        </span>
                      </label>
                    ))}
                </div>
              </fieldset>
            ))}
            {error && (
              <p role="alert" className="rounded-[2px] border border-crit bg-crit-soft px-3 py-2 text-[13px]">
                <span className="mr-1.5 font-bold text-crit">✕</span>
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                Anuluj
              </button>
              <button type="submit" className="btn btn-primary" disabled={pending}>
                {pending ? "Zapisywanie…" : "Zapisz cele"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
