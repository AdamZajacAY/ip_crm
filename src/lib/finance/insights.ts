import { MONTH_GEN, MONTH_IN, MONTH_NAME, PRODUCT_LABEL, PRODUCTS, normalizeText, plural } from "@/lib/finance/dict";
import { computeBudget, VAT_RATE, type BudgetInput, type BudgetResult, type ImportNotes, type ProjectInput } from "@/lib/finance/model";
import type { LineOverride } from "@/lib/finance/budgets";
import { STAGE_PROBABILITY } from "@/lib/domain";
import { formatMoney } from "@/lib/format";

/**
 * Wnioski z budżetu: najważniejsze punkty, kontrola danych i predykcja.
 * Wszystko liczone z danych na żywo — tekst zmienia się razem z budżetem.
 */

const zl = (v: number) => formatMoney(v);
const zlc = (v: number) => formatMoney(v, true);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const sum = (v: number[]) => v.reduce((s, x) => s + x, 0);

export type Tone = "crit" | "warn" | "good" | "info";

// ── CRM ──────────────────────────────────────────────────────────────────────

export type CrmOpportunity = {
  id: string;
  title: string;
  clientName: string;
  stage: string;
  path: string;
  value: number | null;
  probability: number;
  expectedCloseDate: string | null;
  closedAt: string | null;
};

const STOP_WORDS = new Set([
  "nadzor",
  "autorski",
  "analiza",
  "projekt",
  "budynek",
  "budynku",
  "mieszkaniowy",
  "osiedle",
  "koncepcja",
  "ulica",
  "dokumentacja",
  "przebudowa",
  "rozbudowa",
]);

function tokens(text: string): string[] {
  return [...new Set(normalizeText(text).split(/[^a-z0-9]+/).filter((t) => t.length >= 4 && !STOP_WORDS.has(t)))];
}

/**
 * Projekt z budżetu ↔ szansa w CRM po słowach nazwy. Wymagamy dwóch wspólnych słów
 * (np. „Siedlce” i „Kuklińskiego”), chyba że nazwa projektu ma tylko jedno znaczące
 * słowo — „Garwolin Polna” nie złapie „Garwolin Kościuszki”.
 */
export function matchProjectsToCrm(projects: ProjectInput[], opps: CrmOpportunity[]): Map<number, CrmOpportunity> {
  const out = new Map<number, CrmOpportunity>();
  const oppTokens = opps.map((o) => ({ o, t: new Set(tokens(`${o.title} ${o.clientName}`)) }));
  projects.forEach((p, i) => {
    const pt = tokens(p.name);
    if (pt.length === 0) return;
    let best: { o: CrmOpportunity; score: number } | null = null;
    for (const { o, t } of oppTokens) {
      const score = pt.filter((x) => t.has(x)).length;
      const enough = score >= 2 || (pt.length === 1 && score === 1 && pt[0].length >= 5);
      if (enough && (!best || score > best.score)) best = { o, score };
    }
    if (best) out.set(i, best.o);
  });
  return out;
}

// ── Predykcja ────────────────────────────────────────────────────────────────

export type Prediction = {
  gap: number;
  /** Projekty budżetu z wartością, ale bez planu płatności — wartość × prawdopodobieństwo */
  unscheduledWeighted: number;
  crm: {
    openCount: number;
    openValue: number;
    weighted: number;
    unpriced: number;
    /** Szanse już ujęte w budżecie (dopasowane po nazwie) — poza sumą, żeby nie liczyć dwa razy */
    matchedCount: number;
    byStage: { stage: string; count: number; value: number; weighted: number }[];
  };
  /** Ile luki pokrywa pipeline ważony (budżet bez planu + CRM) */
  coverage: number | null;
  medianContract: number | null;
  contractsNeeded: number | null;
  analysesNeeded: number | null;
  /** Średni miesięczny ubytek gotówki (wydatki − wpływy) */
  burnMonthly: number;
  /** Co przesuwa się na kolejny rok przy każdym miesiącu opóźnienia płatności */
  delaySensitivity: number;
  /** Wynik roku w wersji netto (kwoty z VAT ÷ 1,23) — null, gdy nic nie oznaczono */
  netProfit: number | null;
};

/** Konwersja analiza chłonności → umowa z planu sprzedaży (slajd 11). */
const ANALYSIS_TO_CONTRACT = STAGE_PROBABILITY.ANALIZA_CHLONNOSCI;

export function predict(input: BudgetInput, result: BudgetResult, opps: CrmOpportunity[]): Prediction {
  const matched = matchProjectsToCrm(input.projects, opps);
  const matchedIds = new Set([...matched.values()].map((o) => o.id));
  const open = opps.filter((o) => !o.closedAt && !matchedIds.has(o.id));
  const priced = open.filter((o) => (o.value ?? 0) > 0);
  const stages = new Map<string, { stage: string; count: number; value: number; weighted: number }>();
  for (const o of open) {
    const s = stages.get(o.stage) ?? { stage: o.stage, count: 0, value: 0, weighted: 0 };
    s.count += 1;
    s.value += o.value ?? 0;
    s.weighted += (o.value ?? 0) * o.probability;
    stages.set(o.stage, s);
  }
  const crmWeighted = sum(open.map((o) => (o.value ?? 0) * o.probability));

  const values = input.projects
    .map((p) => p.contractValue)
    .filter((v): v is number => v !== null && v > 0)
    .sort((a, b) => a - b);
  const medianContract = values.length
    ? values.length % 2
      ? values[(values.length - 1) / 2]
      : (values[values.length / 2 - 1] + values[values.length / 2]) / 2
    : null;
  const gap = result.target.gap;
  const contractsNeeded = medianContract && gap > 0 ? Math.ceil(gap / medianContract) : gap > 0 ? null : 0;

  const delayed = computeBudget(input, { ...result.scenario, extraDelay: result.scenario.extraDelay + 1 });
  const hasVat =
    input.projects.some((p) => p.flags.includes("VAT")) || input.fixedCosts.some((f) => f.flags.includes("VAT"));
  const net = hasVat && !result.scenario.netOfVat ? computeBudget(input, { ...result.scenario, netOfVat: true }) : null;

  const pipeline = result.unscheduled.weightedValue + crmWeighted;
  return {
    gap,
    unscheduledWeighted: result.unscheduled.weightedValue,
    crm: {
      openCount: open.length,
      openValue: sum(priced.map((o) => o.value ?? 0)),
      weighted: crmWeighted,
      unpriced: open.length - priced.length,
      matchedCount: matchedIds.size,
      byStage: [...stages.values()].sort((a, b) => b.weighted - a.weighted),
    },
    coverage: gap > 0 ? pipeline / gap : null,
    medianContract,
    contractsNeeded,
    analysesNeeded: contractsNeeded ? Math.ceil(contractsNeeded / ANALYSIS_TO_CONTRACT) : contractsNeeded,
    burnMonthly: sum(result.months.map((m) => m.cashOut - m.revenue)) / 12,
    delaySensitivity: delayed.totals.movedNextYear - result.totals.movedNextYear,
    netProfit: net ? net.totals.profit : null,
  };
}

// ── Najważniejsze punkty ─────────────────────────────────────────────────────

export type KeyPoint = { tone: Tone; title: string; text: string };

export function keyPoints(input: BudgetInput, result: BudgetResult, prediction: Prediction, notes: ImportNotes | null): KeyPoint[] {
  const out: KeyPoint[] = [];
  const t = result.totals;
  const coverage = t.costs > 0 ? t.revenue / t.costs : 1;

  out.push({
    tone: coverage < 0.8 ? "crit" : coverage < 1 ? "warn" : "good",
    title: `Wpływy pokrywają ${pct(coverage)} kosztów roku`,
    text: `Wpływy ${zl(t.revenue)} wobec kosztów ${zl(t.costs)}. Wynik ${zl(t.profit)}${
      t.margin !== null ? ` (marża ${pct(t.margin)})` : ""
    } przy celu ${pct(result.target.margin)}.${
      result.target.gap > 0 ? ` Do celu brakuje ${zl(result.target.gap)} przychodów.` : " Cel marży jest osiągnięty."
    }`,
  });

  const c = result.cash;
  if (c.firstNegativeMonth !== null) {
    out.push({
      tone: "crit",
      title: `Gotówka poniżej zera od ${MONTH_GEN[c.firstNegativeMonth - 1]}`,
      text: `Saldo ujemne w ${c.negativeMonths} z 12 miesięcy, najniżej ${MONTH_IN[c.minMonth - 1]}: ${zl(c.min)}. Na koniec roku ${zl(c.end)}.${
        !c.openingKnown || c.opening === 0 ? " Saldo na 1 stycznia jest wpisane jako 0 zł — uzupełnij prognozę, bo od niej zależy cały wykres." : ""
      }`,
    });
  } else {
    out.push({
      tone: "good",
      title: "Gotówka dodatnia przez cały rok",
      text: `Najniższe saldo ${MONTH_IN[c.minMonth - 1]}: ${zl(c.min)}. Na koniec roku ${zl(c.end)}.`,
    });
  }

  const ranked = [...result.projects].sort((a, b) => b.expectedTotal - a.expectedTotal).filter((p) => p.expectedTotal > 0);
  if (ranked.length) {
    const top3 = sum(ranked.slice(0, 3).map((p) => p.share));
    out.push({
      tone: ranked[0].share > 0.35 ? "warn" : "info",
      title: `${ranked[0].project.name}: ${pct(ranked[0].share)} wpływów roku`,
      text: `Trzy największe projekty dają ${pct(top3)} wpływów (${ranked
        .slice(0, 3)
        .map((p) => p.project.name)
        .join(", ")}). Przesunięcie jednej płatności w tych projektach zmienia wynik całego roku.`,
    });
  }

  const sorted = [...result.months].sort((a, b) => b.revenue - a.revenue);
  const weak = result.months.filter((m) => m.revenue < m.costs * 0.2);
  out.push({
    tone: weak.length >= 6 ? "warn" : "info",
    title: `Wpływy skupione w kilku miesiącach`,
    text: `Najwięcej wpływa w miesiącach: ${sorted
      .slice(0, 3)
      .map((m) => `${MONTH_NAME[m.month - 1]} (${zlc(m.revenue)})`)
      .join(", ")}. W ${weak.length} miesiącach wpływy nie pokrywają nawet 20% kosztów.`,
  });

  if (prediction.gap > 0) {
    out.push({
      tone: prediction.coverage !== null && prediction.coverage >= 1 ? "good" : "warn",
      title: `Pipeline ważony pokrywa ${prediction.coverage === null ? "—" : pct(prediction.coverage)} luki`,
      text: `Projekty z budżetu bez planu płatności: ${zl(prediction.unscheduledWeighted)}, szanse w CRM: ${zl(prediction.crm.weighted)} (wartość × prawdopodobieństwo etapu).${
        prediction.contractsNeeded
          ? ` Luka to ok. ${prediction.contractsNeeded} umów o medianie wartości ${zlc(prediction.medianContract ?? 0)}, czyli ok. ${prediction.analysesNeeded} analiz chłonności przy konwersji ${pct(ANALYSIS_TO_CONTRACT)}.`
          : ""
      }`,
    });
  }

  const payrollShare = t.costs > 0 ? (t.payroll + t.bonusAccrual) / t.costs : 0;
  out.push({
    tone: "info",
    title: `Wynagrodzenia to ${pct(payrollShare)} kosztów`,
    text: `Zespół: ${result.team.headcountEnd} osób, ${zl((t.payroll + t.bonusAccrual) / 12)} miesięcznie z premiami. Koszty stałe ${zl(t.fixed / 12)}/mies., podwykonawcy ${pct(input.assumptions.subcontractorShare)} przychodów.`,
  });

  if (prediction.delaySensitivity > 0) {
    out.push({
      tone: "info",
      title: `Miesiąc opóźnienia płatności = ${zlc(prediction.delaySensitivity)} na kolejny rok`,
      text: `Tyle wpływów wypada za grudzień, gdy wszystkie płatności przesuną się o miesiąc. Sprawdź scenariusz ostrożny w zakładce Prognoza.`,
    });
  }

  if (prediction.netProfit !== null) {
    out.push({
      tone: "warn",
      title: "Część kwot liczona z VAT",
      text: `Arkusz zakłada kwoty netto, ale część przychodów i kosztów pomnożono przez 1,23. W wersji netto wynik roku to ${zl(prediction.netProfit)} zamiast ${zl(t.profit)}. Szczegóły w Kontroli danych.`,
    });
  }

  if (notes && (notes.errorCount > 0 || notes.issues.some((i) => i.severity === "BLAD"))) {
    const sheetRevenue = notes.sheetTotals?.revenue;
    out.push({
      tone: "warn",
      title: "Arkusz źródłowy ma błędy formuł — CRM liczy od nowa",
      text: `${notes.errorCount ? `${notes.errorCount} ${plural(notes.errorCount, "komórka", "komórki", "komórek")} z błędem (${[...new Set(notes.errorCells.map((e) => e.value))].join(", ")}). ` : ""}${
        notes.issues.filter((i) => i.severity === "BLAD").length
      } ${plural(notes.issues.filter((i) => i.severity === "BLAD").length, "problem", "problemy", "problemów")} w formułach. Przychody wg CRM: ${zl(t.revenue)}${
        sheetRevenue !== null && sheetRevenue !== undefined
          ? `, wg arkusza: ${zl(sheetRevenue)}`
          : notes.sheetTotals?.plan
            ? `, „Plan 2027” w arkuszu: ${zl(notes.sheetTotals.plan)}`
            : ""
      }.`,
    });
  }
  return out;
}

// ── Kontrola danych ──────────────────────────────────────────────────────────

export type Check = { severity: "BLAD" | "UWAGA" | "INFO"; area: string; title: string; detail: string };

const SEVERITY_ORDER = { BLAD: 0, UWAGA: 1, INFO: 2 } as const;

export function dataChecks(
  input: BudgetInput,
  result: BudgetResult,
  notes: ImportNotes | null,
  opps: CrmOpportunity[],
  lineOverrides: LineOverride[] = [],
): Check[] {
  const out: Check[] = [];
  const a = input.assumptions;
  const year = a.year;
  const names = (list: { name: string }[]) => list.map((p) => p.name).join(", ");

  // ── Arkusz źródłowy ──
  if (notes) {
    if (notes.errorCount > 0) {
      out.push({
        severity: "BLAD",
        area: "Arkusz źródłowy",
        title: `${notes.errorCount} ${plural(notes.errorCount, "komórka", "komórki", "komórek")} z błędem formuły`,
        detail: `Np. ${notes.errorCells
          .slice(0, 6)
          .map((e) => `${e.ref} ${e.value}`)
          .join(", ")}. Przez nie sumy roku w zakładce Budżet (przychody, koszty, wynik, saldo) są nieczytelne. CRM liczy je od nowa z danych wejściowych.`,
      });
    }
    for (const i of notes.issues) out.push({ ...i, area: i.area === "Zespół" || i.area === "Założenia" ? i.area : `Arkusz: ${i.area}` });
    const sheetPlan = notes.sheetTotals?.plan;
    if (sheetPlan !== null && sheetPlan !== undefined && Math.abs(sheetPlan - result.totals.plan) > 1 && !result.scenario.netOfVat) {
      out.push({
        severity: "INFO",
        area: "Arkusz źródłowy",
        title: "Uzgodnienie planu płatności",
        detail: `„Plan ${year}” w arkuszu: ${zl(sheetPlan)}, suma planów projektów w CRM: ${zl(result.totals.plan)} (różnica ${zl(result.totals.plan - sheetPlan)} — wyjaśniają ją błędy wyżej).`,
      });
    }
  }

  // ── Założenia ──
  if (a.openingCash === null) {
    out.push({ severity: "BLAD", area: "Założenia", title: "Brak salda gotówki na 1 stycznia", detail: "Bez niego wykres gotówki zaczyna się od zera. Wpisz prognozę salda na koniec poprzedniego roku." });
  } else if (a.openingCash === 0) {
    out.push({
      severity: "UWAGA",
      area: "Założenia",
      title: "Saldo gotówki na 1 stycznia = 0 zł",
      detail: "W arkuszu opisane jako „prognoza na koniec roku”. Jeśli to jeszcze nieuzupełnione pole, wykres gotówki jest zaniżony o całe saldo początkowe.",
    });
  }

  // ── Projekty ──
  const projects = input.projects;
  const results = result.projects;
  const idle = results.filter((r) => r.project.status === "W_REALIZACJI" && r.plan === 0).map((r) => r.project);
  if (idle.length) {
    out.push({
      severity: "UWAGA",
      area: "Projekty",
      title: `${idle.length} ${plural(idle.length, "projekt", "projekty", "projektów")} „w realizacji” bez płatności w ${year}`,
      detail: `${names(idle)}. Jeśli są zakończone — zmień status na „Zrealizowany”. Jeśli mają płatności w ${year} — wpisz je, bo teraz nie ma ich w prognozie.`,
    });
  }
  const partial = projects.filter((p) => p.status === "W_REALIZACJI" && p.probability < 1);
  if (partial.length) {
    out.push({
      severity: "UWAGA",
      area: "Projekty",
      title: "Projekty w realizacji z prawdopodobieństwem poniżej 100%",
      detail: `${partial.map((p) => `${p.name} (${pct(p.probability)})`).join(", ")}. Dla podpisanych umów arkusz zakłada 100% — sprawdź status albo prawdopodobieństwo.`,
    });
  }
  const certainNew = projects.filter((p) => p.status === "NOWY" && p.probability >= 1);
  if (certainNew.length) {
    out.push({
      severity: "UWAGA",
      area: "Projekty",
      title: "Nowe projekty liczone jako pewne (100%)",
      detail: `${names(certainNew)}. Jeśli umowa jest podpisana — zmień status na „W realizacji”. Jeśli nie — obniż prawdopodobieństwo, bo prognoza jest teraz zawyżona.`,
    });
  }
  const unscheduled = results.filter((r) => !r.scheduled && (r.contractValue ?? 0) > 0 && r.project.status !== "ZREALIZOWANY");
  if (unscheduled.length) {
    out.push({
      severity: "INFO",
      area: "Projekty",
      title: "Wartość umowy bez planu płatności",
      detail: `${unscheduled
        .map((r) => `${r.project.name} (${zlc(r.contractValue ?? 0)}, ${pct(r.probability)})`)
        .join(", ")}. Nie wchodzą do prognozy gotówki — są w pipeline. Rozpisz płatności, gdy znany będzie harmonogram.`,
    });
  }
  const blank = projects.filter((p) => p.status === "NOWY" && p.contractValue === null && sum(p.payments) === 0);
  if (blank.length) {
    out.push({
      severity: "INFO",
      area: "Projekty",
      title: "Nowe projekty bez wartości i płatności",
      detail: `${names(blank)}. Nie wpływają ani na prognozę, ani na pipeline — wpisz szacowane honorarium.`,
    });
  }
  const over = results.filter((r) => r.contractValue !== null && r.contractValue > 0 && r.plan > r.contractValue * 1.001);
  for (const r of over) {
    out.push({
      severity: "BLAD",
      area: "Projekty",
      title: `${r.project.name}: plan płatności większy niż umowa`,
      detail: `Plan ${year}: ${zl(r.plan)}, wartość umowy: ${zl(r.contractValue ?? 0)}.`,
    });
  }
  const vatProjects = projects.filter((p) => p.flags.includes("VAT"));
  if (vatProjects.length) {
    const vatPlan = sum(vatProjects.map((p) => sum(p.payments)));
    out.push({
      severity: "UWAGA",
      area: "Projekty",
      title: "Przychody liczone z VAT (×1,23)",
      detail: `${names(vatProjects)}. Założenia mówią „kwoty netto”, a te kwoty pomnożono przez 1,23. W planie ${year} to ${zl(vatPlan)}, z czego ${zl((vatPlan * VAT_RATE) / (1 + VAT_RATE))} to VAT. Przełącznik „netto” w Prognozie pokazuje wynik bez VAT.`,
    });
  }
  const partStage = projects.filter((p) => p.flags.includes("CZESC_ETAPU"));
  if (partStage.length) {
    out.push({
      severity: "INFO",
      area: "Projekty",
      title: "Płatności liczone jako część etapu",
      detail: `${partStage
        .map((p) => {
          const plan = sum(p.payments);
          return p.contractValue ? `${p.name} (${pct(plan / p.contractValue)} umowy w ${year})` : p.name;
        })
        .join(", ")}. W formułach jest mnożnik typu ×0,7 — sprawdź, kiedy wpływa reszta etapu (np. po odbiorze w ${year + 1}).`,
    });
  }
  const shares = PRODUCTS.map((p) => ({ p, v: result.byProduct[p].expected })).filter((x) => x.v > 0);
  if (shares.length) {
    out.push({
      severity: "INFO",
      area: "Produkty",
      title: "Produkty rozpoznane z nazw projektów",
      detail: `${shares.map((x) => `${PRODUCT_LABEL[x.p]}: ${pct(result.totals.revenue ? x.v / result.totals.revenue : 0)} wpływów`).join(", ")}. Jeśli rodzaj usługi jest inny, popraw kolumnę „Produkt” w CSV projektów.`,
    });
  }

  // ── Zespół ──
  const uop = input.team.filter((m) => (m.contractForm === "UOP" || m.contractForm === "UOP_UOD") && m.employerCostMonthly !== null);
  const limit = (1 + a.employerOnCost) * 1.1;
  const ratios = uop.map((m) => (m.employerCostMonthly ?? 0) / m.monthlyPay);
  const above = ratios.filter((r) => r > limit);
  if (above.length) {
    const x = (v: number) => `×${v.toFixed(2).replace(".", ",")}`;
    out.push({
      severity: "UWAGA",
      area: "Zespół",
      title: `Koszt pracodawcy wyższy niż narzut u ${above.length} z ${uop.length} osób na UoP`,
      detail: `Wpisany koszt to od ${x(Math.min(...above))} do ${x(Math.max(...above))} wynagrodzenia, a narzut w założeniach (${pct(a.employerOnCost)}) daje ${x(1 + a.employerOnCost)}. Arkusz opisuje kolumnę „Wynagr.” jako brutto — jeśli to kwoty netto (na rękę), premie tych osób liczą się od zbyt niskiej podstawy. Ustal, która wersja jest prawdziwa.`,
    });
  }
  const noCost = input.team.filter((m) => m.contractForm === "UOP_UOD" && m.employerCostMonthly === null);
  if (noCost.length) {
    out.push({
      severity: "INFO",
      area: "Zespół",
      title: "UoP + UoD bez wpisanego kosztu pracodawcy",
      detail: `${noCost.length} ${plural(noCost.length, "osoba", "osoby", "osób")} — koszt liczony z pełnym narzutem ${pct(a.employerOnCost)}, co może go zawyżać (umowa o dzieło nie ma składek).`,
    });
  }

  // ── Koszty stałe ──
  const loans = input.fixedCosts.filter((f) => f.category === "KREDYTY");
  if (loans.length) {
    const total = sum(loans.map((f) => f.monthlyAmount));
    out.push({
      severity: "UWAGA",
      area: "Koszty stałe",
      title: "Spłata kredytu liczona jako koszt",
      detail: `${loans.map((f) => `${f.name} (${zl(f.monthlyAmount)})`).join(", ")} — razem ${zl(total)}/mies. W wyniku powinny być tylko odsetki; spłata kapitału zmniejsza gotówkę, ale nie jest kosztem. Wynik roku jest przez to zaniżony o część z ${zl(total * 12)}.`,
    });
  }
  if (result.fixedByCategory.MARKETING === 0) {
    const decided = lineOverrides.find((o) => o.line === "MARKETING" && o.annual > 0);
    out.push(
      decided
        ? {
            severity: "INFO",
            area: "Budżety",
            title: `Budżet marketingu ustalony przez zarząd: ${zl(decided.annual)} rocznie`,
            detail: "W arkuszu marketing ma 0 zł, więc Prognoza (wynik i saldo gotówki) tej kwoty nie liczy. Dopisz ją w arkuszu, w sekcji „Marketing, konkursy, szkolenia”, żeby prognoza i budżet mówiły to samo.",
          }
        : {
            severity: "UWAGA",
            area: "Koszty stałe",
            title: "Budżet marketingu = 0 zł",
            detail: "Plan pozyskania klientów zakłada 4–6 konferencji w roku, newsletter i publikacje na LinkedIn. Bez kosztu w budżecie te działania nie mają pokrycia — ustal kwotę w zakładce Budżety albo dopisz ją w arkuszu.",
          },
    );
  }
  const vatCosts = input.fixedCosts.filter((f) => f.flags.includes("VAT"));
  if (vatCosts.length) {
    const total = sum(vatCosts.map((f) => f.monthlyAmount));
    out.push({
      severity: "UWAGA",
      area: "Koszty stałe",
      title: "Koszty liczone z VAT (×1,23)",
      detail: `${vatCosts.map((f) => f.name).join(", ")} — razem ${zl(total)}/mies., w tym ${zl((total * VAT_RATE) / (1 + VAT_RATE))} VAT. Jeśli firma odlicza VAT, koszty są zawyżone o ${zl(((total * VAT_RATE) / (1 + VAT_RATE)) * 12)} rocznie (przy samochodach odliczenie bywa tylko 50%).`,
    });
  }

  // ── Powiązanie z CRM ──
  const matches = matchProjectsToCrm(projects, opps);
  const notInCrm = projects.filter((p, i) => p.status === "NOWY" && !matches.has(i));
  if (notInCrm.length) {
    out.push({
      severity: "UWAGA",
      area: "Pipeline CRM",
      title: "Nowe projekty z budżetu bez szansy w CRM",
      detail: `${names(notInCrm)}. Dodaj je w module Pipeline — wtedy widać etap, kartę go/no-go i termin decyzji, a prawdopodobieństwo w budżecie da się porównać z etapem.`,
    });
  }
  for (const [i, o] of matches) {
    const p = projects[i];
    if (p.status !== "NOWY" || o.closedAt) continue;
    if (Math.abs(p.probability - o.probability) >= 0.3) {
      out.push({
        severity: "INFO",
        area: "Pipeline CRM",
        title: `${p.name}: prawdopodobieństwo w budżecie ${pct(p.probability)}, w CRM ${pct(o.probability)}`,
        detail: `Szansa „${o.title}” jest na etapie, który daje ${pct(o.probability)}. Ujednolić — budżet albo etap w CRM jest nieaktualny.`,
      });
    }
  }

  return out.sort((x, y) => SEVERITY_ORDER[x.severity] - SEVERITY_ORDER[y.severity]);
}
