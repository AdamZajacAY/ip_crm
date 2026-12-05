import {
  ACTUAL_KIND_LABEL,
  CONTRACT_FORM_LABEL,
  COST_CATEGORY_LABEL,
  MONTHS,
  PRODUCTS,
  PRODUCT_LABEL,
  PROJECT_STATUS_LABEL,
  detectProduct,
  parseCostCategory,
  normalizeText,
  type ActualKind,
  type CostCategory,
  type CsvTable,
  type Product,
} from "@/lib/finance/dict";
import type { ActualInput, BudgetAssumptions, BudgetInput, FixedCostInput, ProjectInput, TeamInput } from "@/lib/finance/model";
import type { CategoryBudgets } from "@/lib/finance/budgets";
import { assumptionKey, assumptionValue, parseContractForm, parseStatus } from "@/server/finance/workbook";
import { parseLooseNumber } from "@/server/finance/xlsx";

/**
 * Import i eksport CSV — po jednej tabeli budżetu na plik. Eksport ma ten sam układ
 * co import, więc pobrany plik jest jednocześnie szablonem: popraw w Excelu, wczytaj.
 *
 * Polskie konwencje: separator „;”, przecinek dziesiętny, UTF-8 z BOM (Excel na
 * Windows bez BOM psuje polskie znaki). Import rozpoznaje też „,” i tabulator.
 */

export const MAX_CSV_BYTES = 2 * 1024 * 1024;

export class CsvError extends Error {}

export type CsvResult = {
  rows: number;
  warnings: string[];
  data:
    | { table: "projekty"; projects: ProjectInput[] }
    | { table: "zespol"; team: TeamInput[] }
    | { table: "koszty"; fixedCosts: FixedCostInput[] }
    | { table: "zalozenia"; assumptions: Partial<Omit<BudgetAssumptions, "year">> }
    | { table: "wykonanie"; actuals: ActualInput[] };
};

// ── Parser ───────────────────────────────────────────────────────────────────

function detectDelimiter(firstLine: string): string {
  const counts = [";", ",", "\t"].map((d) => ({ d, n: firstLine.split(d).length - 1 }));
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ";";
}

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const delim = detectDelimiter(firstLine);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") quoted = true;
    else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

type Header = { find: (...tests: ((h: string) => boolean)[]) => number | null; raw: string[] };

function header(row: string[]): Header {
  const norm = row.map((h) => normalizeText(h));
  return {
    raw: row,
    find: (...tests) => {
      for (const t of tests) {
        const i = norm.findIndex((h) => h && t(h));
        if (i >= 0) return i;
      }
      return null;
    },
  };
}

const num = (v: string | undefined) => (v === undefined ? null : parseLooseNumber(v));
const cell = (row: string[], i: number | null) => (i === null ? "" : (row[i] ?? "").trim());
const share = (v: number) => (Math.abs(v) > 1 ? v / 100 : v);
const MONTH_KEYS = MONTHS.map((m) => normalizeText(m));

function parseFlags(raw: string): string[] {
  const n = normalizeText(raw);
  const out: string[] = [];
  if (/vat/.test(n)) out.push("VAT");
  if (/czesc|etap/.test(n)) out.push("CZESC_ETAPU");
  return out;
}

function parseProduct(raw: string, name: string): Product {
  const n = normalizeText(raw);
  if (!n) return detectProduct(name);
  const exact = PRODUCTS.find((p) => n === normalizeText(PRODUCT_LABEL[p]) || n.replace(/[\s/]+/g, "_") === p.toLowerCase());
  if (exact) return exact;
  if (n.startsWith("inne")) return "INNE";
  return detectProduct(raw);
}

/** Miesiąc: 3, "03", "2027-03", "03.2027", "mar", "marzec". */
function parseMonth(raw: string): number | null {
  const s = raw.trim();
  let m = s.match(/^\d{4}-(\d{1,2})/);
  if (m) return Number(m[1]);
  m = s.match(/^(\d{1,2})[./-]\d{4}$/);
  if (m) return Number(m[1]);
  m = s.match(/^\d{1,2}[./-](\d{1,2})[./-]\d{4}$/);
  if (m) return Number(m[1]);
  if (/^\d{1,2}$/.test(s)) return Number(s);
  const key = normalizeText(s).slice(0, 3);
  const i = MONTH_KEYS.indexOf(key);
  return i >= 0 ? i + 1 : null;
}

// ── Import tabel ─────────────────────────────────────────────────────────────

export function importCsv(table: CsvTable, text: string, opts: { keepNames: boolean }): CsvResult {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new CsvError("Plik CSV jest pusty albo ma tylko nagłówek.");
  const h = header(rows[0]);
  const body = rows.slice(1);
  const warnings: string[] = [];
  const warn = (line: number, msg: string) => warnings.length < 50 && warnings.push(`Wiersz ${line + 2}: ${msg}`);

  switch (table) {
    case "projekty": {
      const name = h.find((x) => x === "nazwa projektu", (x) => x.startsWith("nazwa"), (x) => x === "projekt");
      if (name === null) throw new CsvError("Brak kolumny „Nazwa projektu”.");
      const id = h.find((x) => x === "id" || x === "nr" || x === "kod");
      const status = h.find((x) => x === "status");
      const product = h.find((x) => x === "produkt");
      const value = h.find((x) => x.startsWith("wartosc"));
      const prob = h.find((x) => x.startsWith("prawdopodob"));
      const delay = h.find((x) => x.startsWith("opoznienie"));
      const flags = h.find((x) => x.startsWith("znaczniki") || x.startsWith("uwagi"));
      const months = MONTH_KEYS.map((k) => h.find((x) => x === k || x === `plan ${k}` || x.replace(/^plan /, "").startsWith(k)));
      if (months.some((m) => m === null)) throw new CsvError("Brakuje kolumn miesięcy Sty … Gru (plan płatności).");
      const projects: ProjectInput[] = [];
      body.forEach((r, i) => {
        const n = cell(r, name);
        if (!n || normalizeText(n) === "razem") return;
        const st = parseStatus(cell(r, status));
        if (!st) warn(i, `„${n}”: nieznany status „${cell(r, status)}” — przyjęto „Nowy”.`);
        const p = num(cell(r, prob));
        if (p === null) warn(i, `„${n}”: brak prawdopodobieństwa — przyjęto 0%.`);
        projects.push({
          code: cell(r, id) || null,
          name: n,
          status: st ?? "NOWY",
          product: parseProduct(cell(r, product), n),
          contractValue: num(cell(r, value)),
          probability: Math.min(1, Math.max(0, share(p ?? 0))),
          delayMonths: Math.min(12, Math.max(0, Math.round(num(cell(r, delay)) ?? 0))),
          payments: months.map((c) => num(cell(r, c)) ?? 0),
          flags: parseFlags(cell(r, flags)),
        });
      });
      return { rows: projects.length, warnings, data: { table, projects } };
    }

    case "zespol": {
      const label = h.find((x) => x === "stanowisko" || x === "osoba" || x === "imie i nazwisko");
      const form = h.find((x) => x.startsWith("forma"));
      const pay = h.find((x) => x.startsWith("wynagr"));
      if (pay === null || form === null) throw new CsvError("Brak kolumn „Forma” i „Wynagr. / mies.”.");
      const start = h.find((x) => x.startsWith("od miesiaca"));
      const bonus = h.find((x) => x.startsWith("premia"));
      const cost = h.find((x) => x.startsWith("koszt pracodawcy"));
      const team: TeamInput[] = [];
      body.forEach((r, i) => {
        if (normalizeText(cell(r, label)) === "razem") return;
        const amount = num(cell(r, pay));
        if (!amount) return;
        const f = parseContractForm(cell(r, form));
        if (!f) warn(i, `nieznana forma umowy „${cell(r, form)}” — przyjęto UoP.`);
        team.push({
          label: opts.keepNames && cell(r, label) ? cell(r, label) : `Osoba ${team.length + 1}`,
          contractForm: f ?? "UOP",
          monthlyPay: amount,
          startMonth: Math.min(12, Math.max(1, Math.round(num(cell(r, start)) ?? 1))),
          bonusPct: Math.min(1, Math.max(0, share(num(cell(r, bonus)) ?? 0))),
          employerCostMonthly: num(cell(r, cost)),
        });
      });
      return { rows: team.length, warnings, data: { table, team } };
    }

    case "koszty": {
      const cat = h.find((x) => x.startsWith("kategoria"));
      const name = h.find((x) => x.startsWith("pozycja") || x.startsWith("nazwa"));
      const amount = h.find((x) => x.startsWith("kwota"));
      if (cat === null || amount === null) throw new CsvError("Brak kolumn „Kategoria” i „Kwota / mies.”.");
      const flags = h.find((x) => x.startsWith("znaczniki") || x.startsWith("uwagi"));
      const fixedCosts: FixedCostInput[] = [];
      body.forEach((r, i) => {
        const a = num(cell(r, amount));
        if (a === null) return;
        const rawCat = cell(r, cat);
        const itemName = cell(r, name) || rawCat || "pozycja";
        const category: CostCategory | null = parseCostCategory(rawCat, itemName);
        if (!category) warn(i, `nieznana kategoria „${rawCat}” — przyjęto „Pozostałe”.`);
        fixedCosts.push({
          category: category ?? "POZOSTALE",
          name: itemName,
          monthlyAmount: a,
          flags: parseFlags(cell(r, flags)),
        });
      });
      return { rows: fixedCosts.length, warnings, data: { table, fixedCosts } };
    }

    case "zalozenia": {
      const param = h.find((x) => x.startsWith("parametr"));
      const value = h.find((x) => x.startsWith("wartosc"));
      if (param === null || value === null) throw new CsvError("Brak kolumn „Parametr” i „Wartość”.");
      const assumptions: Partial<Omit<BudgetAssumptions, "year">> = {};
      body.forEach((r, i) => {
        const key = assumptionKey(cell(r, param));
        if (!key) {
          warn(i, `nieznany parametr „${cell(r, param)}” — pominięty.`);
          return;
        }
        const v = num(cell(r, value));
        if (v === null) {
          if (key === "openingCash") assumptions.openingCash = null;
          return;
        }
        assumptions[key] = assumptionValue(key, v);
      });
      return { rows: Object.keys(assumptions).length, warnings, data: { table, assumptions } };
    }

    case "wykonanie": {
      const month = h.find((x) => x.startsWith("miesiac") || x === "data");
      const amount = h.find((x) => x.startsWith("kwota"));
      if (month === null || amount === null) throw new CsvError("Brak kolumn „Miesiąc” i „Kwota”.");
      const kind = h.find((x) => x.startsWith("rodzaj") || x.startsWith("typ"));
      const cat = h.find((x) => x.startsWith("kategoria"));
      const desc = h.find((x) => x.startsWith("opis") || x.startsWith("tytul"));
      const actuals: ActualInput[] = [];
      body.forEach((r, i) => {
        const m = parseMonth(cell(r, month));
        const a = num(cell(r, amount));
        if (!m || m < 1 || m > 12 || a === null) {
          warn(i, "brak miesiąca albo kwoty — pominięty.");
          return;
        }
        const k = normalizeText(cell(r, kind));
        let direction: ActualKind;
        if (/^(wplyw|przychod|uznanie)/.test(k)) direction = "WPLYW";
        else if (/^(wydatek|koszt|obciazenie)/.test(k)) direction = "WYDATEK";
        else direction = a < 0 ? "WYDATEK" : "WPLYW";
        actuals.push({
          month: m,
          kind: direction,
          category: cell(r, cat) || null,
          amount: Math.abs(a),
          description: cell(r, desc) || null,
        });
      });
      return { rows: actuals.length, warnings, data: { table, actuals } };
    }
  }
}

// ── Eksport ──────────────────────────────────────────────────────────────────

const NUMBER = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2, useGrouping: false });

function csvValue(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  const s = typeof v === "number" ? NUMBER.format(v) : v;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return "﻿" + rows.map((r) => r.map(csvValue).join(";")).join("\r\n") + "\r\n";
}

const pct = (v: number) => `${NUMBER.format(Math.round(v * 10000) / 100)}%`;

export function exportCsv(table: CsvTable, input: BudgetInput | null): string {
  switch (table) {
    case "projekty":
      return toCsv([
        ["ID", "Nazwa projektu", "Status", "Produkt", "Wartość umowy", "Prawdopodobieństwo", "Opóźnienie (mies.)", ...MONTHS, "Znaczniki"],
        ...(input?.projects ?? []).map((p) => [
          p.code,
          p.name,
          PROJECT_STATUS_LABEL[p.status],
          PRODUCT_LABEL[p.product],
          p.contractValue,
          pct(p.probability),
          p.delayMonths,
          ...p.payments.map((v) => (v === 0 ? null : v)),
          p.flags.join(", "),
        ]),
      ]);
    case "zespol":
      return toCsv([
        ["Stanowisko", "Forma", "Wynagr. / mies.", "Od miesiąca", "Premia roczna (%)", "Koszt pracodawcy / mies."],
        ...(input?.team ?? []).map((t) => [
          t.label,
          CONTRACT_FORM_LABEL[t.contractForm],
          t.monthlyPay,
          t.startMonth,
          pct(t.bonusPct),
          t.employerCostMonthly,
        ]),
      ]);
    case "koszty":
      return toCsv([
        ["Kategoria", "Pozycja", "Kwota / mies.", "Znaczniki"],
        ...(input?.fixedCosts ?? []).map((f) => [COST_CATEGORY_LABEL[f.category], f.name, f.monthlyAmount, f.flags.join(", ")]),
      ]);
    case "zalozenia": {
      const a = input?.assumptions;
      return toCsv([
        ["Parametr", "Wartość"],
        ["Docelowa marża (zysk / przychody)", a ? pct(a.targetMargin) : null],
        ["Saldo gotówki na 1 stycznia", a?.openingCash ?? null],
        ["Dodatkowe opóźnienie wszystkich płatności (mies.)", a?.extraDelayMonths ?? null],
        ["Podwykonawcy (branże) — % przychodów", a ? pct(a.subcontractorShare) : null],
        ["Narzut pracodawcy na UoP (ZUS + PPK)", a ? pct(a.employerOnCost) : null],
        ["Podwyżka (dla wszystkich)", a ? pct(a.raisePct) : null],
        ["Od miesiąca (1–12)", a?.raiseFromMonth ?? null],
        ["Miesiąc wypłaty premii rocznych (1–12)", a?.bonusPayMonth ?? null],
        ["Premie za poprzedni rok wypłacane w tym roku (PLN)", a?.priorBonuses ?? null],
        ["Miesiąc wypłaty premii za poprzedni rok (1–12)", a?.priorBonusMonth ?? null],
      ]);
    }
    case "wykonanie":
      return toCsv([
        ["Miesiąc", "Rodzaj", "Kategoria", "Kwota", "Opis"],
        ...(input?.actuals ?? []).map((x) => [x.month, ACTUAL_KIND_LABEL[x.kind], x.category, x.amount, x.description]),
      ]);
  }
}

/** Budżety kategorii jako CSV — do Excela albo do przekazania zarządowi (tylko eksport). */
export function exportBudgetsCsv(b: CategoryBudgets): string {
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const source = (line: CategoryBudgets["lines"][number]) =>
    line.override ? `decyzja zarządu${line.override.note ? ` — ${line.override.note}` : ""}` : "plan z danych";
  return toCsv([
    ["Grupa", "Kategoria", "Rodzaj", "Źródło budżetu", ...MONTHS, "Budżet roczny", "Plan z danych", "Podstawa planu"],
    ...b.groups.flatMap((g) =>
      g.lines.map((l) => [g.label, l.label, ACTUAL_KIND_LABEL[l.kind], source(l), ...l.budget.map(r2), r2(l.budgetTotal), r2(l.planTotal), l.basis]),
    ),
    ["Razem", "Wpływy", ACTUAL_KIND_LABEL.WPLYW, "", ...b.totals.inflow.map(r2), r2(b.totals.inflowTotal), r2(b.totals.planInflowTotal), ""],
    ["Razem", "Wydatki", ACTUAL_KIND_LABEL.WYDATEK, "", ...b.totals.outflow.map(r2), r2(b.totals.outflowTotal), r2(b.totals.planOutflowTotal), ""],
    ["Razem", "Saldo (wpływy − wydatki)", "", "", ...b.totals.net.map(r2), r2(b.totals.netTotal), r2(b.totals.planNetTotal), ""],
  ]);
}

