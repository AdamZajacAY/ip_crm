"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { readError, toast } from "@/components/ui/Toaster";
import { Pill } from "@/components/ui/primitives";
import { BUDGET_DISTRIBUTION_LABEL, BUDGET_DISTRIBUTIONS, type BudgetDistribution, type BudgetLine } from "@/lib/finance/dict";
import { formatDateTime, formatMoney } from "@/lib/format";

export type LineStatusView = { label: string; tone: "good" | "warn" | "crit" | "neutral" };

export type BudgetLineRowProps = {
  year: number;
  line: BudgetLine;
  label: string;
  basis: string;
  planTotal: number;
  budgetTotal: number;
  /** Udział w wydatkach (albo wpływach) roku */
  share: number | null;
  override: { annual: number; distribution: BudgetDistribution; note: string | null; updatedAt: string; updatedBy: string | null } | null;
  missing: boolean;
  vatItems: number;
  /** Kolumny wykonania — tylko gdy jest wczytane wykonanie */
  actual: { toDate: number; ratio: number | null; status: LineStatusView } | null;
  showActual: boolean;
  /** Skąd budżet bez decyzji zarządu: „jak plan” albo np. „15% budżetu wpływów” */
  defaultNote: string;
};

const zl = (v: number) => formatMoney(v);
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`.replace(".", ",");

/** „60 000”, „60000,50”, „60 000 zł” → liczba; puste lub błędne → null. */
function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/\s|zł|zl/gi, "").replace(",", ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Wiersz kategorii w tabeli budżetów + formularz decyzji zarządu pod nim. */
export function BudgetLineRow(p: BudgetLineRowProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(Math.round(p.override?.annual ?? p.budgetTotal)));
  const [distribution, setDistribution] = useState<BudgetDistribution>(p.override?.distribution ?? "PLAN");
  const [note, setNote] = useState(p.override?.note ?? "");
  const [pending, setPending] = useState(false);
  const colSpan = p.showActual ? 8 : 6;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const annual = parseAmount(amount);
    if (annual === null) {
      toast("Wpisz kwotę roczną w złotych, np. 60 000.");
      return;
    }
    setPending(true);
    try {
      const res = await fetch("/api/finance/budgets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: p.year, line: p.line, annual, distribution, note: note.trim() || null }),
      });
      if (!res.ok) {
        toast(await readError(res));
        return;
      }
      toast(`Zapisano budżet: ${p.label}`, "ok");
      setOpen(false);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  async function reset() {
    setPending(true);
    try {
      const res = await fetch(`/api/finance/budgets?rok=${p.year}&kategoria=${p.line}`, { method: "DELETE" });
      if (!res.ok) {
        toast(await readError(res));
        return;
      }
      toast(`Przywrócono plan: ${p.label}`, "ok");
      setOpen(false);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  const changed = p.override !== null;
  return (
    <>
      <tr>
        <td className="min-w-[210px] pl-6">
          <span className="font-semibold">{p.label}</span>
          <span className="block max-w-[420px] text-[11.5px] leading-snug text-muted">{p.basis}</span>
          {(p.missing || p.vatItems > 0) && (
            <span className="mt-1 flex flex-wrap gap-1">
              {p.missing && <Pill tone="warn">! brak kwoty w budżecie</Pill>}
              {p.vatItems > 0 && <Pill tone="warn">! {p.vatItems} poz. z VAT</Pill>}
            </span>
          )}
        </td>
        <td className="num">
          <span className="font-semibold">{zl(p.budgetTotal)}</span>
          {changed ? (
            <span className="block text-[11px] font-semibold text-ink" title={p.override?.note ?? undefined}>
              decyzja zarządu
            </span>
          ) : (
            <span className="block text-[11px] text-muted">{p.defaultNote}</span>
          )}
        </td>
        <td className="num text-ink-soft">{zl(p.planTotal)}</td>
        <td className="num">{zl(p.budgetTotal / 12)}</td>
        <td className="num">{p.share === null ? "—" : pct(p.share)}</td>
        {p.showActual && (
          <>
            <td className="num">
              {p.actual ? zl(p.actual.toDate) : "—"}
              {p.actual?.ratio !== null && p.actual?.ratio !== undefined && (
                <span className="block text-[11px] text-muted">{pct(p.actual.ratio)} budżetu</span>
              )}
            </td>
            <td>{p.actual && <Pill tone={p.actual.status.tone}>{p.actual.status.label}</Pill>}</td>
          </>
        )}
        <td className="text-right">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {open ? "Zamknij" : "Zmień"}
          </button>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={colSpan} className="bg-surface-2">
            <form onSubmit={save} className="flex flex-wrap items-end gap-4 py-1 pl-4">
              <label className="block">
                <span className="eyebrow">Budżet roczny (zł)</span>
                <input
                  className="field mt-1 w-[160px] text-right tabular-nums"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  autoFocus
                />
              </label>
              <label className="block">
                <span className="eyebrow">Rozkład na miesiące</span>
                <select className="field mt-1 w-[190px]" value={distribution} onChange={(e) => setDistribution(e.target.value as BudgetDistribution)}>
                  {BUDGET_DISTRIBUTIONS.map((d) => (
                    <option key={d} value={d}>
                      {BUDGET_DISTRIBUTION_LABEL[d]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block min-w-[240px] flex-1">
                <span className="eyebrow">Uzasadnienie (opcjonalnie)</span>
                <input className="field mt-1" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="np. 5 konferencji × 12 000 zł" />
              </label>
              <div className="flex gap-2">
                <button type="submit" className="btn btn-primary" disabled={pending}>
                  {pending ? "Zapisuję…" : "Zapisz budżet"}
                </button>
                {changed && (
                  <button type="button" className="btn btn-secondary" disabled={pending} onClick={reset}>
                    Przywróć plan
                  </button>
                )}
              </div>
              <p className="basis-full text-[11.5px] text-muted">
                Plan z danych: {zl(p.planTotal)}.
                {distribution === "PLAN" && p.planTotal === 0 ? " Plan jest pusty, więc kwota rozłoży się równo na 12 miesięcy." : ""}
                {changed && p.override
                  ? ` Ostatnia zmiana: ${formatDateTime(p.override.updatedAt)}${p.override.updatedBy ? `, ${p.override.updatedBy}` : ""}.`
                  : ""}
              </p>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}
