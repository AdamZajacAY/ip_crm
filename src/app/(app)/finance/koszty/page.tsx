import Link from "next/link";
import { BarList } from "@/components/charts/charts";
import { FinanceShell, Stat, financeHref } from "@/components/finance/FinanceShell";
import { FormDialog } from "@/components/ui/FormDialog";
import { Card, EmptyState, Pill } from "@/components/ui/primitives";
import {
  AMOUNT_FLAG_LABEL,
  CONTRACT_FORM_LABEL,
  COST_CATEGORIES,
  COST_CATEGORY_LABEL,
  MONTH_GEN,
  MONTH_NAME,
  type AmountFlag,
} from "@/lib/finance/dict";
import { DEFAULT_CIT_RATE, fixedCostAmount, hasEmployerOnCost } from "@/lib/finance/model";
import { formatMoney } from "@/lib/format";
import { financePage, type FinanceSearch } from "@/server/finance/page";

export const dynamic = "force-dynamic";

const zl = (v: number) => formatMoney(v);
const zlc = (v: number) => formatMoney(v, true);
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`.replace(".", ",");

export default async function FinanceCostsPage({ searchParams }: { searchParams: Promise<FinanceSearch> }) {
  const { view, shell } = await financePage(searchParams);
  if (!view.budget) {
    return (
      <FinanceShell tab="koszty" {...shell}>
        <EmptyState title="Nie ma jeszcze budżetu">
          <Link href="/finance/import" className="link font-semibold text-ink">
            Wczytaj budżet
          </Link>
        </EmptyState>
      </FinanceShell>
    );
  }

  const r = view.result;
  const t = r.totals;
  const input = view.budget.input;
  const marketingDecision = view.budgets.lines.find((l) => l.line === "MARKETING")?.override?.annual ?? 0;
  const a = input.assumptions;
  const fixedMonthly = t.fixed / 12;

  const structure = [
    { key: "payroll", label: "Wynagrodzenia z narzutami", value: t.payroll },
    { key: "bonus", label: "Premie roczne", value: t.bonusAccrual },
    { key: "sub", label: "Podwykonawcy (branże)", value: t.subcontractors },
    ...COST_CATEGORIES.filter((c) => c !== "KREDYTY").map((c) => ({ key: c, label: COST_CATEGORY_LABEL[c], value: r.fixedByCategory[c] * 12 })),
    { key: "odsetki", label: "Odsetki od kredytów", value: t.interest },
    { key: "amortyzacja", label: "Amortyzacja", value: t.depreciation },
  ].sort((x, y) => y.value - x.value);

  const params: [string, string][] = [
    ["Docelowa marża EBIT", pct(a.targetMargin)],
    ["Saldo gotówki na 1 stycznia", a.openingCash === null ? "nie wpisano" : zl(a.openingCash)],
    ["Dodatkowe opóźnienie płatności", `${a.extraDelayMonths} mies.`],
    ["Podwykonawcy", `${pct(a.subcontractorShare)} wpływów`],
    ["Narzut pracodawcy (UoP)", pct(a.employerOnCost)],
    ["Podwyżka", a.raisePct ? `${pct(a.raisePct)} od ${MONTH_GEN[a.raiseFromMonth - 1]}` : "brak"],
    ["Wypłata premii rocznych", MONTH_NAME[a.bonusPayMonth - 1]],
    ["Premie za poprzedni rok", a.priorBonuses ? `${zl(a.priorBonuses)} (${MONTH_NAME[a.priorBonusMonth - 1]})` : "brak"],
    ["Amortyzacja roczna", a.depreciationAnnual === null ? "nie wpisano (0 zł)" : zl(a.depreciationAnnual)],
    ["Odsetki od kredytów rocznie", a.loanInterestAnnual === null ? "nie wpisano (całe raty)" : zl(a.loanInterestAnnual)],
    ["Stawka CIT", a.citRate === null ? `nie wpisano (${pct(DEFAULT_CIT_RATE)})` : pct(a.citRate)],
  ];

  return (
    <FinanceShell tab="koszty" {...shell}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Koszty w roku" value={zlc(t.costs)} hint="netto, bez rat kredytów i CIT" />
        <Stat label="Wynagrodzenia i premie" value={zlc(t.payroll + t.bonusAccrual)} hint={`${pct((t.payroll + t.bonusAccrual) / (t.costs || 1))} kosztów`} />
        <Stat label="Koszty operacyjne miesięcznie" value={zlc(fixedMonthly)} hint={`raty kredytów osobno: ${zlc(t.loanService / 12)}`} />
        <Stat
          label="Zespół"
          value={`${r.team.headcountEnd} os.`}
          hint={r.team.headcountStart !== r.team.headcountEnd ? `w styczniu ${r.team.headcountStart}` : "bez zmian w roku"}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card title="Struktura kosztów w roku">
          <BarList rows={structure.filter((s) => s.value > 0).map((s) => ({ ...s, display: zlc(s.value), hint: `${s.label}: ${zl(s.value)} rocznie` }))} />
          {r.fixedByCategory.MARKETING === 0 &&
            (marketingDecision ? (
              <p className="mt-4 text-[12.5px] text-ink-soft">
                Marketing, konkursy i szkolenia: w arkuszu 0 zł, zarząd ustalił {zl(marketingDecision)} rocznie w zakładce{" "}
                <Link href={financeHref("/finance/budzety", view.year)} className="link">
                  Budżety
                </Link>
                . Do prognozy kwota wejdzie po dopisaniu jej w arkuszu.
              </p>
            ) : (
              <p className="mt-4 rounded-[2px] bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
                ! Marketing, konkursy i szkolenia: 0 zł. Plan pozyskania klientów (konferencje, newsletter) nie ma pokrycia w budżecie — kwotę ustala
                zarząd w zakładce{" "}
                <Link href={financeHref("/finance/budzety", view.year)} className="link">
                  Budżety
                </Link>
                .
              </p>
            ))}
        </Card>
        <Card
          title="Założenia budżetu"
          padded={false}
          action={
            <FormDialog
              title="Założenia do wyniku"
              trigger="Amortyzacja, odsetki, CIT"
              triggerVariant="secondary"
              triggerSize="sm"
              description="Arkusz ich nie ma. Kwoty roczne poda księgowość; puste pole = nie wpisano. Import arkusza nadpisze je tylko wtedy, gdy plik ma te wiersze w zakładce Założenia."
              fields={[
                { name: "year", type: "hidden" },
                { name: "depreciationAnnual", label: "Amortyzacja roczna (zł)", type: "number", hint: "0, jeśli firma nie ma środków trwałych" },
                { name: "loanInterestAnnual", label: "Odsetki od kredytów rocznie (zł)", type: "number", hint: "z harmonogramu spłaty — bez spłaty kapitału" },
                { name: "citPercent", label: "Stawka CIT (%)", type: "number", hint: "9 — mały podatnik, 19 — stawka podstawowa" },
              ]}
              initial={{
                year: input.assumptions.year,
                depreciationAnnual: a.depreciationAnnual ?? "",
                loanInterestAnnual: a.loanInterestAnnual ?? "",
                citPercent: a.citRate === null ? "" : Math.round(a.citRate * 10000) / 100,
              }}
              url="/api/finance/assumptions"
              method="PATCH"
              successMessage="Założenia zapisane"
            />
          }
        >
          <table className="tbl">
            <tbody>
              {params.map(([k, v]) => (
                <tr key={k}>
                  <td className="text-ink-soft">{k}</td>
                  <td className="num font-semibold">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Card title="Koszty stałe" className="mt-6" padded={false} description="W wyniku netto: VAT odliczany (samochody — połowa), raty kredytów poza kosztami">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Kategoria / pozycja</th>
                <th className="num">Arkusz / mies.</th>
                <th className="num">W wyniku / mies.</th>
                <th className="num">W wyniku rocznie</th>
                <th>Uwagi</th>
              </tr>
            </thead>
            <tbody>
              {COST_CATEGORIES.map((c) => {
                const items = input.fixedCosts.filter((f) => f.category === c);
                const loan = c === "KREDYTY";
                const sheetSum = items.reduce((sum, f) => sum + f.monthlyAmount, 0);
                return [
                  <tr key={c}>
                    <td className="font-semibold">{COST_CATEGORY_LABEL[c]}</td>
                    <td className="num font-semibold">{zl(sheetSum)}</td>
                    <td className="num font-semibold">{loan ? "—" : zl(r.fixedByCategory[c])}</td>
                    <td className="num font-semibold">{loan ? "—" : zl(r.fixedByCategory[c] * 12)}</td>
                    <td>
                      {items.length === 0 && <span className="text-[12px] text-muted">brak pozycji</span>}
                      {loan && items.length > 0 && (
                        <span className="text-[12px] text-muted">raty poza kosztami — w wyniku odsetki ({zl(t.interest)} rocznie)</span>
                      )}
                    </td>
                  </tr>,
                  ...items.map((f, i) => {
                    const inResult = fixedCostAmount(f);
                    return (
                      <tr key={`${c}-${i}`}>
                        <td className="pl-6 text-ink-soft">{f.name}</td>
                        <td className="num">{zl(f.monthlyAmount)}</td>
                        <td className="num">{loan ? "—" : zl(inResult)}</td>
                        <td className="num">{loan ? "—" : zl(inResult * 12)}</td>
                        <td className="space-x-1">
                          {f.flags.map((fl) => (
                            <Pill key={fl} tone="outline">
                              {AMOUNT_FLAG_LABEL[fl as AmountFlag] ?? fl}
                              {fl === "VAT" ? (c === "SAMOCHODY" ? " → netto + ½ VAT" : " → netto") : ""}
                            </Pill>
                          ))}
                        </td>
                      </tr>
                    );
                  }),
                ];
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        title="Zespół i wynagrodzenia"
        className="mt-6"
        padded={false}
        description="Dane płacowe widzi wyłącznie zarząd (rola Wspólnik i Administrator)."
      >
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Osoba / stanowisko</th>
                <th>Forma</th>
                <th className="num">Wynagr. / mies.</th>
                <th className="num">Koszt pracodawcy</th>
                <th className="num">Od miesiąca</th>
                <th className="num">Premia</th>
                <th className="num">Koszt roczny</th>
                <th className="num">Premia (koszt)</th>
              </tr>
            </thead>
            <tbody>
              {r.team.members.map((m, i) => (
                <tr key={i}>
                  <td className="font-semibold">{m.member.label}</td>
                  <td>{CONTRACT_FORM_LABEL[m.member.contractForm]}</td>
                  <td className="num">{zl(m.member.monthlyPay)}</td>
                  <td className="num" title={m.costEntered ? "Wpisany w arkuszu" : hasEmployerOnCost(m.member.contractForm) ? "Policzony z narzutu" : "Kwota z umowy, bez narzutu"}>
                    {zl(m.employerCost)}
                    <span className="block text-[11px] text-muted">
                      {m.costEntered
                        ? `wpisany · ×${(m.employerCost / m.member.monthlyPay).toFixed(2).replace(".", ",")}`
                        : hasEmployerOnCost(m.member.contractForm)
                          ? `z narzutu ${pct(a.employerOnCost)}`
                          : "bez narzutu"}
                    </span>
                  </td>
                  <td className="num">{MONTH_NAME[m.member.startMonth - 1]}</td>
                  <td className="num">{m.member.bonusPct ? pct(m.member.bonusPct) : "—"}</td>
                  <td className="num">{zl(m.annualCost)}</td>
                  <td className="num">{m.bonus ? zl(m.bonus) : "—"}</td>
                </tr>
              ))}
              <tr>
                <td className="font-semibold" colSpan={6}>
                  Razem
                </td>
                <td className="num font-semibold">{zl(t.payroll)}</td>
                <td className="num font-semibold">{zl(r.team.annualBonus)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </FinanceShell>
  );
}
