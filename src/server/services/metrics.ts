import { prisma } from "@/lib/prisma";
import {
  LEAD_SOURCES,
  LOSS_FACTORS,
  PRIORITY_SEGMENTS,
  SEGMENTS,
  WIN_FACTORS,
  gateDecision,
  isTerminalStage,
  stageProbability,
  type LeadSource,
  type Segment,
} from "@/lib/domain";
import {
  addDays,
  daysBetween,
  elapsedShare,
  inPeriod,
  lastWeeks,
  monthOf,
  quarterOf,
  weekOf,
  yearOf,
  type Period,
} from "@/lib/format";
import { KPI_DEFS, evaluateKpi, type KpiDef, type KpiStatus } from "@/lib/kpi";
import { doneOnTime, outreachObligations } from "@/lib/outreach";

/**
 * Wskaźniki IP CRM liczone na żywo z danych (zasada „liczone, nie wpisywane").
 * Brak danych to `null`, nigdy zero (zasada „nieznane to nie zero").
 */

const DAY = 86_400_000;
const TERMINAL = ["UMOWA", "PRZEGRANA", "REZYGNACJA"];

export type KpiResult = {
  def: KpiDef;
  value: number | null;
  target: number;
  status: KpiStatus;
  expected: number;
  period: string;
  detail?: string;
};

export async function getTargets(): Promise<Record<string, number>> {
  const rows = await prisma.kpiTarget.findMany();
  const out: Record<string, number> = Object.fromEntries(KPI_DEFS.map((d) => [d.key, d.target]));
  for (const r of rows) if (r.key in out) out[r.key] = r.value;
  return out;
}

function pct(num: number, den: number): number | null {
  return den > 0 ? (num / den) * 100 : null;
}

/** Koniec dnia terminu minął — dopiero wtedy niezrobiony krok jest spóźniony. */
function dueDayOver(due: Date, now: Date): boolean {
  return due.getTime() + DAY <= now.getTime();
}

// ── Tygodniowy rytm ──────────────────────────────────────────────────────────

export type WeeklyValues = Record<string, (number | null)[]>;

/** Wartości wskaźników tygodniowych dla podanych tygodni (jedno pobranie danych na całe okno). */
export async function weeklyValues(periods: Period[], now: Date = new Date()): Promise<WeeklyValues> {
  const from = addDays(periods[0].start, -28);
  const to = periods[periods.length - 1].end;

  const [seqs, acts, pubs, hours, formal, referrals] = await Promise.all([
    prisma.outreachSequence.findMany({
      where: { invitedAt: { gte: from, lt: to } },
      select: {
        invitedAt: true,
        acceptedAt: true,
        valueSentAt: true,
        proposalSentAt: true,
        finalFollowUpAt: true,
        outcome: true,
        outcomeAt: true,
      },
    }),
    prisma.activity.findMany({
      where: { dueAt: { gte: from, lt: to } },
      select: { kind: true, dueAt: true, completedAt: true, newContact: true, archivedAt: true },
    }),
    prisma.publication.findMany({
      where: { status: "OPUBLIKOWANA", publishedAt: { gte: from, lt: to } },
      select: { publishedAt: true },
    }),
    prisma.salesTimeEntry.findMany({
      where: { date: { gte: from, lt: to }, user: { role: "PARTNER" } },
      select: { date: true, hours: true },
    }),
    prisma.opportunity.findMany({
      where: { path: "FORMALNA", createdAt: { gte: from, lt: to } },
      select: { createdAt: true, gate: { select: { assessedAt: true } } },
    }),
    prisma.opportunity.findMany({
      where: { source: "REKOMENDACJE", leadDate: { gte: from, lt: to } },
      select: { leadDate: true },
    }),
  ]);

  const obligations = seqs.flatMap((s) => outreachObligations(s));
  const out: WeeklyValues = {};
  const push = (key: string, v: number | null) => (out[key] ??= []).push(v);

  for (const w of periods) {
    push("invites_week", seqs.filter((s) => inPeriod(s.invitedAt, w)).length);

    // Odsetek przyjętych z zaproszeń z ostatnich 4 tygodni do końca tego tygodnia.
    const window = { start: addDays(w.end, -28), end: w.end };
    const invited = seqs.filter((s) => inPeriod(s.invitedAt, window));
    const accepted = invited.filter((s) => s.acceptedAt && s.acceptedAt < w.end).length;
    push("invites_accept", pct(accepted, invited.length));

    const done = acts.filter((a) => a.completedAt && inPeriod(a.dueAt, w));
    push("talks_new_week", done.filter((a) => a.newContact && (a.kind === "ROZMOWA" || a.kind === "SPOTKANIE")).length);
    push("meetings_week", done.filter((a) => a.kind === "SPOTKANIE").length);

    // Follow-upy: z listy aktywności + kroki sekwencji outreach z terminem w tym tygodniu.
    let due = 0;
    let onTime = 0;
    for (const a of acts) {
      if (a.kind !== "FOLLOW_UP" || !a.dueAt || !inPeriod(a.dueAt, w)) continue;
      // Niezrobiony follow-up odłożony do archiwum „nie dotyczy” — nie liczy się jako zaległy.
      if (!a.completedAt && (a.archivedAt || !dueDayOver(a.dueAt, now))) continue;
      due++;
      if (doneOnTime(a.completedAt, a.dueAt)) onTime++;
    }
    for (const o of obligations) {
      if (!inPeriod(o.due, w)) continue;
      if (!o.doneAt && !dueDayOver(o.due, now)) continue;
      due++;
      if (doneOnTime(o.doneAt, o.due)) onTime++;
    }
    push("followups_week", pct(onTime, due));

    push("posts_week", pubs.filter((p) => inPeriod(p.publishedAt, w)).length);
    push(
      "hours_week",
      hours.filter((h) => inPeriod(h.date, w)).reduce((s, h) => s + h.hours, 0),
    );

    // Karta go/no-go w 3 dni od zarejestrowania ogłoszenia. Ogłoszenie młodsze niż
    // 3 dni bez karty jeszcze nie jest spóźnione — nie wchodzi do mianownika.
    let gateDen = 0;
    let gateOk = 0;
    for (const f of formal) {
      if (!inPeriod(f.createdAt, w)) continue;
      const deadline = f.createdAt.getTime() + 3 * DAY;
      const assessed = f.gate?.assessedAt?.getTime();
      if (!assessed && now.getTime() < deadline) continue;
      gateDen++;
      if (assessed && assessed <= deadline) gateOk++;
    }
    push("gate_3d", pct(gateOk, gateDen));

    push("referrals_month", referrals.filter((r) => inPeriod(r.leadDate, w)).length);
  }
  return out;
}

export async function weeklyHistory(count = 8, now: Date = new Date()) {
  const weeks = lastWeeks(count, now);
  const [values, targets] = await Promise.all([weeklyValues(weeks, now), getTargets()]);
  return { weeks, values, targets };
}

// ── Wszystkie wskaźniki na dziś ──────────────────────────────────────────────

export async function computeKpis(now: Date = new Date()): Promise<Record<string, KpiResult>> {
  const week = weekOf(now);
  const month = monthOf(now);
  const quarter = quarterOf(now);
  const year = yearOf(now);
  const last365 = { start: addDays(now, -365), end: now };

  const [
    weekly,
    targets,
    referralsMonth,
    meetingsYear,
    analysesYear,
    contractsYear,
    wonForCycle,
    handovers,
    partners,
    targetListB,
    targetListC,
    caseStudiesQ,
    subscribers,
    issuesYear,
    eventsYear,
  ] = await Promise.all([
    weeklyValues([week], now),
    getTargets(),
    prisma.opportunity.count({ where: { source: "REKOMENDACJE", leadDate: { gte: month.start, lt: month.end } } }),
    prisma.activity.count({
      where: {
        kind: "SPOTKANIE",
        completedAt: { not: null },
        dueAt: { gte: year.start, lt: year.end },
        client: { segment: { in: [...PRIORITY_SEGMENTS] } },
      },
    }),
    prisma.stageChange.findMany({
      where: {
        toStage: "ANALIZA_CHLONNOSCI",
        changedAt: { gte: year.start, lt: year.end },
        opportunity: { client: { segment: { in: [...PRIORITY_SEGMENTS] } } },
      },
      distinct: ["opportunityId"],
      select: { opportunityId: true },
    }),
    prisma.opportunity.count({
      where: {
        path: "RELACYJNA",
        stage: "UMOWA",
        closedAt: { gte: year.start, lt: year.end },
        client: { segment: { in: [...PRIORITY_SEGMENTS] } },
      },
    }),
    prisma.opportunity.findMany({
      where: { path: "RELACYJNA", stage: "UMOWA", closedAt: { gte: last365.start } },
      select: { leadDate: true, closedAt: true },
    }),
    prisma.handover.findMany({
      where: { handoverDate: { gte: year.start, lt: now } },
      select: { referenceStatus: true },
    }),
    prisma.referralPartner.findMany({
      where: { isActive: true },
      select: {
        id: true,
        activities: {
          where: { completedAt: { not: null }, dueAt: { gte: quarter.start, lt: quarter.end } },
          select: { id: true },
          take: 1,
        },
      },
    }),
    prisma.client.count({ where: { onTargetList: true, segment: "B", status: { not: "NIEAKTYWNY" } } }),
    prisma.client.count({ where: { onTargetList: true, segment: "C", status: { not: "NIEAKTYWNY" } } }),
    prisma.publication.count({
      where: { format: "CASE_STUDY", status: "OPUBLIKOWANA", publishedAt: { gte: quarter.start, lt: quarter.end } },
    }),
    prisma.contact.count({ where: { newsletter: "ZAPISANY", isActive: true } }),
    prisma.newsletterIssue.count({ where: { status: "WYSLANY", sentAt: { gte: year.start, lt: year.end } } }),
    prisma.event.findMany({
      where: { status: "ODBYTE", startDate: { gte: year.start, lt: year.end } },
      select: {
        hasTalk: true,
        activities: {
          where: { completedAt: { not: null }, kind: { in: ["SPOTKANIE", "ROZMOWA"] } },
          select: { id: true },
        },
      },
    }),
  ]);

  const analyses = analysesYear.length;
  const cycle =
    wonForCycle.length > 0
      ? wonForCycle.reduce((s, o) => s + daysBetween(o.leadDate, o.closedAt!), 0) / wonForCycle.length
      : null;

  const values: Record<string, { value: number | null; period: Period | null; detail?: string }> = {
    invites_week: { value: weekly.invites_week[0], period: week },
    invites_accept: { value: weekly.invites_accept[0], period: week },
    talks_new_week: { value: weekly.talks_new_week[0], period: week },
    meetings_week: { value: weekly.meetings_week[0], period: week },
    followups_week: { value: weekly.followups_week[0], period: week },
    posts_week: { value: weekly.posts_week[0], period: week },
    hours_week: { value: weekly.hours_week[0], period: week },
    gate_3d: { value: weekly.gate_3d[0], period: week },
    referrals_month: { value: referralsMonth, period: month },
    meetings_year: { value: meetingsYear, period: year },
    analyses_year: { value: analyses, period: year },
    contracts_year: { value: contractsYear, period: year },
    conv_meeting_analysis: { value: pct(analyses, meetingsYear), period: year },
    conv_analysis_contract: { value: pct(contractsYear, analyses), period: year },
    cycle_days: {
      value: cycle,
      period: null,
      detail: wonForCycle.length ? `z ${wonForCycle.length} umów` : undefined,
    },
    reference_requests: {
      value: pct(handovers.filter((h) => h.referenceStatus !== "DO_PROSBY").length, handovers.length),
      period: year,
      detail: handovers.length ? `${handovers.length} odbiorów w tym roku` : undefined,
    },
    active_partners: { value: partners.length, period: null },
    partner_contact_q: {
      value: pct(partners.filter((p) => p.activities.length > 0).length, partners.length),
      period: quarter,
    },
    target_list_b: { value: targetListB, period: null },
    target_list_c: { value: targetListC, period: null },
    case_studies_q: { value: caseStudiesQ, period: quarter },
    subscribers: { value: subscribers, period: year },
    newsletter_issues: { value: issuesYear, period: year },
    talks_year: { value: eventsYear.filter((e) => e.hasTalk).length, period: year },
    meetings_per_event: {
      value: eventsYear.length
        ? eventsYear.reduce((s, e) => s + e.activities.length, 0) / eventsYear.length
        : null,
      period: year,
    },
  };

  const out: Record<string, KpiResult> = {};
  for (const def of KPI_DEFS) {
    const v = values[def.key];
    const target = targets[def.key] ?? def.target;
    const elapsed = v.period ? elapsedShare(v.period, now) : 1;
    const { status, expected } = evaluateKpi(def, v.value, target, elapsed);
    out[def.key] = {
      def,
      value: v.value,
      target,
      status,
      expected,
      period: v.period?.label ?? "stan na dziś",
      detail: v.detail,
    };
  }
  return out;
}

// ── Analiza źródeł leadów ────────────────────────────────────────────────────

export type SourceRow = {
  source: LeadSource;
  leads: number;
  bySegment: Record<Segment, number>;
  open: number;
  won: number;
  lost: number;
  meetings: number;
  winRate: number | null;
  wonValue: number;
  pipelineWeighted: number;
};

/** Szanse per źródło w okresie (wg daty leada) — porównanie z oceną siły źródeł. */
export async function sourceAnalysis(period: { start: Date; end: Date }): Promise<SourceRow[]> {
  const opps = await prisma.opportunity.findMany({
    where: { leadDate: { gte: period.start, lt: period.end } },
    select: {
      source: true,
      stage: true,
      value: true,
      client: { select: { segment: true } },
      activities: { where: { kind: "SPOTKANIE", completedAt: { not: null } }, select: { id: true } },
    },
  });

  return LEAD_SOURCES.map((source) => {
    const rows = opps.filter((o) => o.source === source);
    const won = rows.filter((o) => o.stage === "UMOWA");
    const lost = rows.filter((o) => o.stage === "PRZEGRANA" || o.stage === "REZYGNACJA");
    const open = rows.filter((o) => !isTerminalStage(o.stage));
    const bySegment = Object.fromEntries(SEGMENTS.map((s) => [s, rows.filter((o) => o.client.segment === s).length])) as Record<
      Segment,
      number
    >;
    return {
      source,
      leads: rows.length,
      bySegment,
      open: open.length,
      won: won.length,
      lost: lost.length,
      meetings: rows.reduce((s, o) => s + o.activities.length, 0),
      winRate: pct(won.length, won.length + lost.length),
      wonValue: won.reduce((s, o) => s + (o.value ?? 0), 0),
      pipelineWeighted: open.reduce((s, o) => s + (o.value ?? 0) * stageProbability(o.stage), 0),
    };
  });
}

/** Czynniki wygranej i przegranej z ostatnich 12 miesięcy. */
export async function decisionFactors(now: Date = new Date()) {
  const closed = await prisma.opportunity.findMany({
    where: { closedAt: { gte: addDays(now, -365) }, stage: { in: TERMINAL } },
    select: { winFactors: true, lossFactors: true, stage: true },
  });
  const count = (list: readonly string[], pick: (o: (typeof closed)[number]) => string[]) =>
    list
      .map((key) => ({ key, count: closed.reduce((s, o) => s + (pick(o).includes(key) ? 1 : 0), 0) }))
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count);
  return {
    win: count(WIN_FACTORS, (o) => o.winFactors),
    loss: count(LOSS_FACTORS, (o) => o.lossFactors),
    wonCount: closed.filter((o) => o.stage === "UMOWA").length,
    lostCount: closed.filter((o) => o.stage !== "UMOWA").length,
  };
}

// ── Pipeline ─────────────────────────────────────────────────────────────────

export async function pipelineSummary() {
  const open = await prisma.opportunity.findMany({
    where: { stage: { notIn: TERMINAL } },
    select: { path: true, stage: true, value: true, gate: { select: { scores: true, boardDecision: true } } },
  });
  const byPath = (path: string) => {
    const rows = open.filter((o) => o.path === path);
    return {
      count: rows.length,
      value: rows.reduce((s, o) => s + (o.value ?? 0), 0),
      weighted: rows.reduce((s, o) => s + (o.value ?? 0) * stageProbability(o.stage), 0),
      unpriced: rows.filter((o) => o.value === null).length,
      byStage: rows.reduce<Record<string, number>>((acc, o) => ((acc[o.stage] = (acc[o.stage] ?? 0) + 1), acc), {}),
    };
  };
  return {
    RELACYJNA: byPath("RELACYJNA"),
    FORMALNA: byPath("FORMALNA"),
    waitingForBoard: open.filter((o) => gateDecision(o.gate) === "ZARZAD").length,
  };
}

// ── Budżet czasu ─────────────────────────────────────────────────────────────

export async function timeByCategory(period: { start: Date; end: Date }, userId?: string) {
  const rows = await prisma.salesTimeEntry.groupBy({
    by: ["category"],
    where: { date: { gte: period.start, lt: period.end }, ...(userId ? { userId } : { user: { role: "PARTNER" } }) },
    _sum: { hours: true },
  });
  return Object.fromEntries(rows.map((r) => [r.category, r._sum.hours ?? 0])) as Record<string, number>;
}
