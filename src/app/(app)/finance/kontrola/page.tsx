import Link from "next/link";
import { FinanceShell, ToneIcon, financeHref } from "@/components/finance/FinanceShell";
import { Card, EmptyState, Pill } from "@/components/ui/primitives";
import { plural } from "@/lib/finance/dict";
import { computeBudget, BASE_SCENARIO, SHEET_LOGIC } from "@/lib/finance/model";
import type { Check } from "@/lib/finance/insights";
import { formatMoney } from "@/lib/format";
import { financePage, type FinanceSearch } from "@/server/finance/page";

export const dynamic = "force-dynamic";

const SEVERITY: Record<Check["severity"], { label: string; tone: "crit" | "warn" | "info" }> = {
  BLAD: { label: "Błąd", tone: "crit" },
  UWAGA: { label: "Do sprawdzenia", tone: "warn" },
  INFO: { label: "Informacja", tone: "info" },
};

export default async function FinanceChecksPage({ searchParams }: { searchParams: Promise<FinanceSearch> }) {
  const { view, shell } = await financePage(searchParams);
  if (!view.budget) {
    return (
      <FinanceShell tab="kontrola" {...shell}>
        <EmptyState title="Nie ma jeszcze budżetu">
          <Link href="/finance/import" className="link font-semibold text-ink">
            Wczytaj budżet
          </Link>
        </EmptyState>
      </FinanceShell>
    );
  }

  const checks = view.checks;
  const notes = view.budget.notes;
  // Uzgodnienie w scenariuszu bazowym i logiką arkusza (z jego błędami) — zgodność = import kompletny.
  const base = computeBudget(view.budget.input, BASE_SCENARIO, SHEET_LOGIC);
  const sheet = notes?.sheetTotals;
  const recon: [string, number | null | undefined, number][] = sheet
    ? [
        ["Plan płatności w roku", sheet.plan, base.totals.plan],
        ["Przychody (wpływy)", sheet.revenue, base.totals.revenue],
        ["Koszty razem", sheet.costs, base.totals.costs],
        ["Wynik", sheet.profit, base.totals.profit],
        ["Saldo gotówki na koniec roku", sheet.cashEnd, base.cash.end],
      ]
    : [];
  // Różnica w pełnych złotych: groszowe resztki zaokrągleń arkusza nie mogą dawać „-0 zł”.
  const wholeDiff = (crm: number, sheetValue: number) => Math.round(crm - sheetValue) || 0;
  const counts = { BLAD: 0, UWAGA: 0, INFO: 0 };
  for (const c of checks) counts[c.severity] += 1;

  return (
    <FinanceShell tab="kontrola" {...shell}>
      <p className="mb-5 max-w-3xl text-[13.5px] leading-relaxed text-ink-soft">
        CRM sprawdza budżet przy każdym otwarciu: błędy formuł w arkuszu źródłowym, braki w projektach, kwoty liczone z VAT, rozjazdy
        z pipeline&apos;em. <strong>Błędy w arkuszu CRM już omija</strong> — liczy wyniki sam z danych wejściowych. Pozostałe punkty wymagają decyzji
        i poprawki w arkuszu.
      </p>
      <div className="mb-6 flex flex-wrap gap-2">
        {counts.BLAD > 0 ? (
          <Pill tone="crit">✕ {counts.BLAD} {plural(counts.BLAD, "błąd", "błędy", "błędów")}</Pill>
        ) : (
          <Pill tone="good">✓ bez błędów w arkuszu</Pill>
        )}
        <Pill tone="warn">! {counts.UWAGA} do sprawdzenia</Pill>
        <Pill tone="neutral">i {counts.INFO} {plural(counts.INFO, "informacja", "informacje", "informacji")}</Pill>
      </div>

      {recon.length > 0 && (
        <Card
          title="Uzgodnienie: arkusz a CRM"
          className="mb-6"
          padded={false}
          description="CRM liczy tu logiką arkusza — zgodność oznacza, że import jest kompletny"
          action={
            <Link href={financeHref("/finance/wynik", view.year)} className="link text-[12.5px]">
              Poprawiony wynik →
            </Link>
          }
        >
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Pozycja</th>
                  <th className="num">Arkusz</th>
                  <th className="num">CRM</th>
                  <th className="num">Różnica</th>
                </tr>
              </thead>
              <tbody>
                {recon.map(([label, s, c]) => (
                  <tr key={label}>
                    <td>{label}</td>
                    <td className="num">{s === null || s === undefined ? <span className="font-semibold text-crit">✕ błąd formuły</span> : formatMoney(s)}</td>
                    <td className="num font-semibold">{formatMoney(c)}</td>
                    <td className="num">{s === null || s === undefined ? "—" : formatMoney(wholeDiff(c, s))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {checks.length === 0 ? (
        <EmptyState title="Wszystko się zgadza">Kontrola nie znalazła problemów w danych budżetu.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {checks.map((c, i) => (
            <li key={i} className="flex gap-3 rounded-[3px] border border-line bg-surface p-4">
              <ToneIcon tone={SEVERITY[c.severity].tone} />
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold leading-snug">
                  {c.title} <span className="ml-1 text-[11.5px] font-normal text-muted">· {c.area} · {SEVERITY[c.severity].label}</span>
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">{c.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {notes && notes.errorCells.length > 0 && (
        <Card title="Komórki z błędem w arkuszu" className="mt-6" description={`Plik: ${notes.fileName}`}>
          <p className="flex flex-wrap gap-1.5">
            {notes.errorCells.map((e) => (
              <Pill key={e.ref} tone="outline">
                {e.ref} {e.value}
              </Pill>
            ))}
            {notes.errorCount > notes.errorCells.length && <Pill tone="outline">… i {notes.errorCount - notes.errorCells.length} więcej</Pill>}
          </p>
        </Card>
      )}
    </FinanceShell>
  );
}
