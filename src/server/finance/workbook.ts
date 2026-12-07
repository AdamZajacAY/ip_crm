import {
  MONTHS,
  costCategoryFor,
  detectProduct,
  detectSheetSection,
  normalizeText,
  type ContractForm,
  type ProjectStatus,
  type SheetSection,
} from "@/lib/finance/dict";
import type {
  BudgetAssumptions,
  FixedCostInput,
  ImportIssue,
  ImportNotes,
  ProjectInput,
  TeamInput,
} from "@/lib/finance/model";
import { cellAt, indexToCol, numberAt, textAt, XlsxError, type Sheet, type Workbook } from "@/server/finance/xlsx";

/**
 * Import skoroszytu budżetu (układ „Budzet_2027_uproszczony.xlsx”): zakładki
 * Założenia, Projekty, Zespół, a Budżet tylko do uzgodnienia sum. Kolumny i wiersze
 * rozpoznajemy po nagłówkach, nie po pozycji — dopisana kolumna niczego nie psuje.
 *
 * Bierzemy wyłącznie dane wejściowe. Wyniki liczy CRM (src/lib/finance/model.ts),
 * a różnice między arkuszem i CRM opisujemy w uwagach importu.
 */

export type ParsedBudget = {
  /** Rok wykryty z tytułu arkusza albo nazwy pliku */
  year: number | null;
  assumptions: Partial<Omit<BudgetAssumptions, "year">>;
  projects: ProjectInput[];
  team: TeamInput[];
  fixedCosts: FixedCostInput[];
  notes: ImportNotes;
};

const MONTH_KEYS = MONTHS.map((m) => normalizeText(m));
const VAT_RE = /\*\s*1[.,]23\b/;
const PART_RE = /\*\s*0[.,]\d+/;
const fmt = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 0 });
const zl = (v: number) => `${fmt.format(v)} zł`;

function findSheet(wb: Workbook, key: string): Sheet | undefined {
  return wb.sheets.find((s) => normalizeText(s.name) === key) ?? wb.sheets.find((s) => normalizeText(s.name).startsWith(key));
}

/** Pierwszy wiersz, w którym któraś komórka spełnia warunek. */
function findRow(sheet: Sheet, test: (normalized: string) => boolean, maxCol = sheet.maxCol): number | null {
  for (let r = 1; r <= sheet.maxRow; r++) {
    for (let c = 1; c <= maxCol; c++) {
      const t = textAt(sheet, r, c);
      if (t && test(normalizeText(t))) return r;
    }
  }
  return null;
}

function detectYear(wb: Workbook, fileName: string): number | null {
  for (const s of wb.sheets) {
    const m = textAt(s, 1, 1).match(/\b(20\d\d)\b/);
    if (m) return Number(m[1]);
  }
  const m = fileName.match(/(20\d\d)/);
  return m ? Number(m[1]) : null;
}

/** Część procentowa: 15 → 0,15; 0,15 zostaje. */
function share(value: number): number {
  return Math.abs(value) > 1 ? value / 100 : value;
}

/** Etykieta parametru (arkusz albo CSV) → klucz założeń budżetu. */
export function assumptionKey(label: string): keyof Omit<BudgetAssumptions, "year"> | null {
  const n = normalizeText(label);
  if (n.startsWith("docelowa marza") || n === "marza docelowa" || n === "cel marzy") return "targetMargin";
  if (n.includes("saldo gotowki")) return "openingCash";
  if (n.includes("dodatkowe opoznienie")) return "extraDelayMonths";
  if (n.startsWith("podwykonawcy")) return "subcontractorShare";
  if (n.includes("narzut pracodawcy")) return "employerOnCost";
  // W arkuszu „Od miesiąca (1–12)” stoi pod „Podwyżka 2027” i dotyczy podwyżki.
  if (n.startsWith("podwyzka od") || n.startsWith("od miesiaca")) return "raiseFromMonth";
  if (n.startsWith("podwyzka")) return "raisePct";
  if (n.includes("miesiac wyplaty premii za")) return "priorBonusMonth";
  if (n.includes("miesiac wyplaty premii")) return "bonusPayMonth";
  if (n.startsWith("premie za")) return "priorBonuses";
  if (n.startsWith("amortyzacja")) return "depreciationAnnual";
  if (n.startsWith("odsetki")) return "loanInterestAnnual";
  if (n.includes("stawka cit") || n.startsWith("cit") || n.startsWith("podatek dochodowy")) return "citRate";
  return null;
}

/** Wartość parametru w jednostkach modelu (udziały 0–1, miesiące całkowite). */
export function assumptionValue(key: keyof Omit<BudgetAssumptions, "year">, raw: number): number {
  switch (key) {
    case "targetMargin":
    case "subcontractorShare":
    case "employerOnCost":
    case "raisePct":
    case "citRate":
      return share(raw);
    case "depreciationAnnual":
    case "loanInterestAnnual":
      return Math.max(0, raw);
    case "extraDelayMonths":
      return Math.min(12, Math.max(0, Math.round(raw)));
    case "raiseFromMonth":
    case "bonusPayMonth":
    case "priorBonusMonth":
      return Math.min(12, Math.max(1, Math.round(raw)));
    default:
      return raw;
  }
}

export function parseStatus(raw: string): ProjectStatus | null {
  const n = normalizeText(raw);
  if (!n) return null;
  if (n.startsWith("zrealiz") || n.startsWith("zakoncz")) return "ZREALIZOWANY";
  if (n.startsWith("w realiz") || n.startsWith("w trakcie")) return "W_REALIZACJI";
  if (n.startsWith("nowy") || n.startsWith("ofert") || n.startsWith("negoc")) return "NOWY";
  return null;
}

export function parseContractForm(raw: string): ContractForm | null {
  const n = normalizeText(raw).replace(/\s/g, "");
  if (n === "uop" || n === "umowaoprace") return "UOP";
  if (n === "uop+uod" || n === "uod+uop") return "UOP_UOD";
  if (n === "uod" || n === "umowaodzielo") return "UOD";
  if (n === "b2b" || n === "faktura") return "B2B";
  return null;
}

function refsIn(formula: string): string[] {
  return [...formula.matchAll(/\$?([A-Z]{1,3})\$?(\d+)/g)].map((m) => `${m[1]}${m[2]}`);
}

// ── Założenia i koszty stałe ─────────────────────────────────────────────────

function parseAssumptions(sheet: Sheet, issues: ImportIssue[]) {
  const assumptions: ParsedBudget["assumptions"] = {};
  const fixedHeader = findRow(sheet, (t) => t.startsWith("koszty stale"), 1);
  const lastParamRow = fixedHeader ? fixedHeader - 1 : sheet.maxRow;
  for (let r = 1; r <= lastParamRow; r++) {
    const label = textAt(sheet, r, 1);
    if (!label) continue;
    const key = assumptionKey(label);
    if (!key) continue;
    const value = numberAt(sheet, r, 2);
    if (value === null) {
      if (key === "openingCash") assumptions.openingCash = null;
      continue;
    }
    assumptions[key] = assumptionValue(key, value);
  }

  const fixedCosts: FixedCostInput[] = [];
  if (!fixedHeader) {
    issues.push({
      severity: "UWAGA",
      area: "Koszty stałe",
      title: "Nie znaleziono tabeli kosztów stałych",
      detail: "W zakładce Założenia brakuje wiersza „Koszty stałe miesięcznie” — koszty stałe są puste.",
    });
    return { assumptions, fixedCosts };
  }

  // Wiersze podsumowania sekcji (kolumna B) aż do „razem”. Sekcje arkusza służą tylko do
  // uzgodnienia sum — pozycja dostaje kategorię CRM po swojej nazwie (costCategoryFor).
  const summary: { row: number; label: string; section: SheetSection; total: number; formula: string | null }[] = [];
  for (let r = fixedHeader + 1; r <= sheet.maxRow; r++) {
    const label = textAt(sheet, r, 1);
    if (!label) continue;
    if (normalizeText(label).includes("razem")) break;
    const section = detectSheetSection(label);
    if (!section) continue;
    summary.push({ row: r, label, section, total: numberAt(sheet, r, 2) ?? 0, formula: cellAt(sheet, r, 2)?.formula ?? null });
  }

  // Kolumny szczegółów: nagłówek sekcji w wierszu tabeli, obok kwoty.
  type Detail = FixedCostInput & { section: SheetSection };
  const details: Detail[] = [];
  for (let c = 3; c <= sheet.maxCol; c++) {
    const header = textAt(sheet, fixedHeader, c);
    const section = header ? detectSheetSection(header) : null;
    if (!section) continue;
    for (let r = fixedHeader + 1; r <= sheet.maxRow; r++) {
      const amountCell = cellAt(sheet, r, c + 1);
      const amount = numberAt(sheet, r, c + 1);
      const name = textAt(sheet, r, c);
      if (amount === null || (amount === 0 && !name)) continue;
      details.push({
        section,
        category: costCategoryFor(name, section),
        name: name || `${header} — pozycja`,
        monthlyAmount: amount,
        flags: amountCell?.formula && VAT_RE.test(amountCell.formula) ? ["VAT"] : [],
      });
    }
  }

  const strip = (d: Detail): FixedCostInput => ({ category: d.category, name: d.name, monthlyAmount: d.monthlyAmount, flags: d.flags });
  for (const s of summary) {
    const items = details.filter((d) => d.section === s.section);
    if (items.length === 0) {
      if (s.total !== 0) fixedCosts.push({ category: costCategoryFor(s.label, s.section), name: s.label, monthlyAmount: s.total, flags: [] });
      continue;
    }
    fixedCosts.push(...items.map(strip));
    const itemsTotal = items.reduce((sum, i) => sum + i.monthlyAmount, 0);
    const diff = s.total - itemsTotal;
    if (Math.abs(diff) > 0.5) {
      const refs = s.formula ? refsIn(s.formula) : [];
      const dupes = [...new Set(refs.filter((ref, i) => refs.indexOf(ref) !== i))];
      issues.push({
        severity: "BLAD",
        area: "Koszty stałe",
        title: `${s.label}: suma w arkuszu różni się od pozycji`,
        detail:
          `Komórka ${sheet.name}!B${s.row} pokazuje ${zl(s.total)}/mies., a suma pozycji to ${zl(itemsTotal)}` +
          (dupes.length ? ` — formuła =${s.formula} liczy ${dupes.join(", ")} dwa razy` : "") +
          `. Arkusz ${diff > 0 ? "zawyża" : "zaniża"} koszty o ${zl(Math.abs(diff) * 12)} rocznie. CRM liczy z pozycji.`,
      });
    }
  }
  // Sekcje z pozycjami, ale bez wiersza podsumowania.
  for (const d of details) {
    if (!summary.some((s) => s.section === d.section)) fixedCosts.push(strip(d));
  }
  return { assumptions, fixedCosts };
}

// ── Projekty ─────────────────────────────────────────────────────────────────

type ProjectColumns = {
  header: number;
  id: number | null;
  name: number;
  status: number | null;
  value: number | null;
  probability: number | null;
  delay: number | null;
  plan: number[];
  planTotal: number | null;
  forecast: number[];
  expectedTotal: number | null;
};

function projectColumns(sheet: Sheet): ProjectColumns {
  const header = findRow(sheet, (t) => t === "nazwa projektu" || t === "nazwa");
  if (!header) throw new XlsxError("W zakładce „Projekty” brakuje nagłówka „Nazwa projektu”.");
  const cols: ProjectColumns = {
    header,
    id: null,
    name: 0,
    status: null,
    value: null,
    probability: null,
    delay: null,
    plan: [],
    planTotal: null,
    forecast: [],
    expectedTotal: null,
  };
  const plan: (number | undefined)[] = [];
  const forecast: (number | undefined)[] = [];
  for (let c = 1; c <= sheet.maxCol; c++) {
    const h = normalizeText(textAt(sheet, header, c));
    if (!h) continue;
    const planMonth = h.match(/^plan (\w{3})/);
    if (h === "id" || h === "nr" || h === "kod") cols.id ??= c;
    else if (h.startsWith("nazwa")) cols.name ||= c;
    else if (h === "status") cols.status ??= c;
    else if (h.startsWith("wartosc umowy") || h === "wartosc") cols.value ??= c;
    else if (h.startsWith("prawdopodob")) cols.probability ??= c;
    else if (h.startsWith("opoznienie")) cols.delay ??= c;
    else if (/^plan \d{4}/.test(h)) cols.planTotal ??= c;
    else if (/^wplywy \d{4}/.test(h)) cols.expectedTotal ??= c;
    else if (planMonth && MONTH_KEYS.includes(planMonth[1])) plan[MONTH_KEYS.indexOf(planMonth[1])] ??= c;
    else if (MONTH_KEYS.includes(h)) forecast[MONTH_KEYS.indexOf(h)] ??= c;
  }
  // Bez kolumn „Plan Sty…” traktujemy pierwsze kolumny miesięcy jako plan płatności.
  const planCols = plan.filter((c): c is number => c !== undefined).length === 12 ? plan : forecast;
  if (planCols.filter((c) => c !== undefined).length !== 12) {
    throw new XlsxError("W zakładce „Projekty” nie znaleziono 12 kolumn planu płatności (Plan Sty … Plan Gru).");
  }
  cols.plan = planCols as number[];
  cols.forecast = planCols === plan ? (forecast.filter((c) => c !== undefined).length === 12 ? (forecast as number[]) : []) : [];
  return cols;
}

function parseProjects(sheet: Sheet, issues: ImportIssue[]) {
  const cols = projectColumns(sheet);
  const projects: ProjectInput[] = [];
  let planTotalRow: number | null = null;
  const planColLetters = `${indexToCol(cols.plan[0])}:${indexToCol(cols.plan[11])}`;

  for (let r = cols.header + 1; r <= sheet.maxRow; r++) {
    const name = textAt(sheet, r, cols.name);
    const first = normalizeText(textAt(sheet, r, 1));
    if (first === "razem" || normalizeText(name) === "razem") {
      planTotalRow = r;
      break;
    }
    if (!name) continue;

    const rawStatus = cols.status ? textAt(sheet, r, cols.status) : "";
    let status = parseStatus(rawStatus);
    if (!status) {
      status = "NOWY";
      issues.push({
        severity: "UWAGA",
        area: "Projekty",
        title: `${name}: nieznany status`,
        detail: `Status „${rawStatus || "pusty"}” w wierszu ${r} — przyjęto „Nowy”. Dozwolone: Zrealizowany, W realizacji, Nowy.`,
      });
    }

    const valueCell = cols.value ? cellAt(sheet, r, cols.value) : undefined;
    const contractValue = cols.value ? numberAt(sheet, r, cols.value) : null;
    const probRaw = cols.probability ? numberAt(sheet, r, cols.probability) : null;
    const probability = Math.min(1, Math.max(0, share(probRaw ?? 0)));
    const delay = Math.min(12, Math.max(0, Math.round(cols.delay ? (numberAt(sheet, r, cols.delay) ?? 0) : 0)));
    const payments = cols.plan.map((c) => numberAt(sheet, r, c) ?? 0);

    // Znaczniki kwot: VAT (×1,23) w wartości albo płatności, także pośrednio (płatność = D × %).
    const flags = new Set<string>();
    const valueHasVat = !!valueCell?.formula && VAT_RE.test(valueCell.formula);
    if (valueHasVat) flags.add("VAT");
    const valueRef = cols.value ? `${indexToCol(cols.value)}${r}` : null;
    for (const c of cols.plan) {
      const f = cellAt(sheet, r, c)?.formula;
      if (!f) continue;
      if (VAT_RE.test(f) || (valueHasVat && valueRef && refsIn(f).includes(valueRef))) flags.add("VAT");
      if (PART_RE.test(f)) flags.add("CZESC_ETAPU");
    }

    projects.push({
      code: cols.id ? textAt(sheet, r, cols.id) || null : null,
      name,
      status,
      product: detectProduct(name),
      contractValue,
      probability,
      delayMonths: delay,
      payments,
      flags: [...flags],
    });

    // ── Uzgodnienie z formułami arkusza ──
    const plan = payments.reduce((s, v) => s + v, 0);
    const planCell = cols.planTotal ? cellAt(sheet, r, cols.planTotal) : undefined;
    const forecastCell = cols.forecast.length ? cellAt(sheet, r, cols.forecast[0]) : undefined;
    if (cols.planTotal && plan > 0 && !planCell && !forecastCell) {
      issues.push({
        severity: "BLAD",
        area: "Projekty",
        title: `${name}: wiersz pominięty w sumach arkusza`,
        detail: `W wierszu ${r} brakuje formuł planu i prognozy (kolumny ${indexToCol(cols.planTotal)} i ${cols.forecast.length ? indexToCol(cols.forecast[0]) : "prognozy"}–…). Arkusz nie liczy ${zl(plan)} płatności tego projektu. CRM je uwzględnia.`,
      });
    } else if (planCell && typeof planCell.value === "number" && Math.abs(planCell.value - plan) > 0.5) {
      issues.push({
        severity: "BLAD",
        area: "Projekty",
        title: `${name}: suma planu w arkuszu jest błędna`,
        detail: `${sheet.name}!${planCell.ref} = ${zl(planCell.value)}${planCell.formula ? ` (=${planCell.formula})` : ""}, a suma płatności Sty–Gru to ${zl(plan)}.`,
      });
    }
    const indexRange = forecastCell?.formula?.match(/INDEX\(\$?([A-Z]{1,3})\$?\d+:\$?([A-Z]{1,3})\$?\d+/i);
    if (indexRange && `${indexRange[1]}:${indexRange[2]}`.toUpperCase() !== planColLetters) {
      issues.push({
        severity: "BLAD",
        area: "Projekty",
        title: `${name}: prognoza arkusza czyta złe kolumny`,
        detail: `Formuły prognozy w wierszu ${r} biorą płatności z zakresu ${indexRange[1]}:${indexRange[2]} zamiast ${planColLetters} — przesunięcie o miesiąc, a w grudniu błąd, który psuje sumy całego roku. CRM liczy z planu płatności.`,
      });
    }
  }

  let planTotal: number | null = null;
  if (planTotalRow && cols.planTotal) planTotal = numberAt(sheet, planTotalRow, cols.planTotal);
  return { projects, planTotal };
}

// ── Zespół ───────────────────────────────────────────────────────────────────

function parseTeam(sheet: Sheet, issues: ImportIssue[], keepNames: boolean) {
  const header = findRow(sheet, (t) => t === "stanowisko" || t === "osoba" || t === "imie i nazwisko");
  if (!header) {
    issues.push({ severity: "UWAGA", area: "Zespół", title: "Nie znaleziono tabeli zespołu", detail: "Brak nagłówka „Stanowisko” — koszty wynagrodzeń są puste." });
    return [];
  }
  let label = 0;
  let form: number | null = null;
  let pay: number | null = null;
  let start: number | null = null;
  let bonus: number | null = null;
  let cost: number | null = null;
  for (let c = 1; c <= sheet.maxCol; c++) {
    const h = normalizeText(textAt(sheet, header, c));
    if (!h) continue;
    if (h === "stanowisko" || h === "osoba" || h === "imie i nazwisko") label ||= c;
    else if (h.startsWith("forma")) form ??= c;
    else if (h.startsWith("wynagr")) pay ??= c;
    else if (h.startsWith("od miesiaca")) start ??= c;
    else if (h.startsWith("premia") && h.includes("%")) bonus ??= c;
    else if (h.startsWith("koszt pracodawcy")) cost ??= c;
  }
  if (!pay) {
    issues.push({ severity: "UWAGA", area: "Zespół", title: "Brak kolumny wynagrodzeń", detail: "Nie znaleziono kolumny „Wynagr. / mies.” — zespół pominięty." });
    return [];
  }

  const team: TeamInput[] = [];
  let empty = 0;
  for (let r = header + 1; r <= sheet.maxRow; r++) {
    const name = textAt(sheet, r, label);
    if (normalizeText(name) === "razem" || normalizeText(textAt(sheet, r, 1)) === "razem") break;
    const monthlyPay = numberAt(sheet, r, pay);
    if (!monthlyPay) {
      if (name || (form && textAt(sheet, r, form))) empty += 1;
      continue;
    }
    const rawForm = form ? textAt(sheet, r, form) : "";
    let contractForm = parseContractForm(rawForm);
    if (!contractForm) {
      contractForm = "UOP";
      issues.push({ severity: "UWAGA", area: "Zespół", title: `Wiersz ${r}: nieznana forma umowy`, detail: `„${rawForm || "pusta"}” — przyjęto UoP.` });
    }
    const costCell = cost ? cellAt(sheet, r, cost) : undefined;
    team.push({
      label: keepNames && name ? name : `Osoba ${team.length + 1}`,
      contractForm,
      monthlyPay,
      startMonth: Math.min(12, Math.max(1, Math.round(start ? (numberAt(sheet, r, start) ?? 1) : 1))),
      bonusPct: Math.min(1, Math.max(0, share(bonus ? (numberAt(sheet, r, bonus) ?? 0) : 0))),
      // Kwota z formuły to ta sama reguła, którą liczy CRM; wpisana ręcznie — zostaje.
      employerCostMonthly: costCell && !costCell.formula && typeof costCell.value === "number" ? costCell.value : null,
    });
  }
  if (empty > 0) {
    issues.push({
      severity: "INFO",
      area: "Zespół",
      title: `${empty} ${empty === 1 ? "wiersz" : "wiersze"} bez wynagrodzenia`,
      detail: "Wiersze rekrutacji bez kwoty nie wchodzą do kosztów. Wpisz wynagrodzenie i miesiąc startu, żeby je policzyć.",
    });
  }
  return team;
}

// ── Zakładka Budżet: sumy arkusza do uzgodnienia ─────────────────────────────

function sheetTotals(sheet: Sheet | undefined, planTotal: number | null): ImportNotes["sheetTotals"] {
  if (!sheet) return planTotal === null ? null : { revenue: null, costs: null, profit: null, plan: planTotal, cashEnd: null };
  const yearHeader = findRow(sheet, (t) => /^rok \d{4}/.test(t));
  let yearCol: number | null = null;
  if (yearHeader) {
    for (let c = 1; c <= sheet.maxCol; c++) if (/^rok \d{4}/.test(normalizeText(textAt(sheet, yearHeader, c)))) yearCol = c;
  }
  const valueOf = (test: (t: string) => boolean): number | null => {
    if (!yearCol) return null;
    for (let r = 1; r <= sheet.maxRow; r++) {
      if (test(normalizeText(textAt(sheet, r, 1)))) return numberAt(sheet, r, yearCol);
    }
    return null;
  };
  return {
    revenue: valueOf((t) => t.startsWith("przychody (wplywy")),
    costs: valueOf((t) => t === "koszty razem"),
    profit: valueOf((t) => t === "zysk"),
    plan: planTotal,
    cashEnd: valueOf((t) => t.startsWith("saldo gotowki na koniec")),
  };
}

// ── Całość ───────────────────────────────────────────────────────────────────

export function parseBudgetWorkbook(wb: Workbook, opts: { fileName: string; keepNames: boolean }): ParsedBudget {
  const issues: ImportIssue[] = [];
  const projectsSheet = findSheet(wb, "projekty");
  if (!projectsSheet) {
    throw new XlsxError(
      `Nie znaleziono zakładki „Projekty”. Zakładki w pliku: ${wb.sheets.map((s) => s.name).join(", ")}. Pojedynczą tabelę wczytaj jako CSV.`,
    );
  }
  const assumptionsSheet = findSheet(wb, "zalozenia");
  const teamSheet = findSheet(wb, "zespol");
  const budgetSheet = findSheet(wb, "budzet");

  const { assumptions, fixedCosts } = assumptionsSheet
    ? parseAssumptions(assumptionsSheet, issues)
    : { assumptions: {}, fixedCosts: [] as FixedCostInput[] };
  if (!assumptionsSheet) {
    issues.push({ severity: "UWAGA", area: "Założenia", title: "Brak zakładki „Założenia”", detail: "Przyjęto założenia domyślne i puste koszty stałe." });
  }
  const { projects, planTotal } = parseProjects(projectsSheet, issues);
  const team = teamSheet ? parseTeam(teamSheet, issues, opts.keepNames) : [];
  if (!teamSheet) issues.push({ severity: "UWAGA", area: "Zespół", title: "Brak zakładki „Zespół”", detail: "Koszty wynagrodzeń są puste." });

  const errorCells: { ref: string; value: string }[] = [];
  let errorCount = 0;
  for (const s of wb.sheets) {
    for (const c of s.cells.values()) {
      if (!c.error) continue;
      errorCount += 1;
      if (errorCells.length < 40) errorCells.push({ ref: `${s.name}!${c.ref}`, value: c.error });
    }
  }

  return {
    year: detectYear(wb, opts.fileName),
    assumptions,
    projects,
    team,
    fixedCosts,
    notes: {
      fileName: opts.fileName,
      errorCells,
      errorCount,
      issues,
      sheetTotals: sheetTotals(budgetSheet, planTotal),
    },
  };
}
