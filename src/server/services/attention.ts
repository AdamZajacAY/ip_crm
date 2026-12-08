import { prisma } from "@/lib/prisma";
import { gateBand, gateDecision, gateTotal } from "@/lib/domain";
import { dayKey, formatDate, quarterOf, warsawMidnight } from "@/lib/format";
import { outreachNextStep } from "@/lib/outreach";
import { canDecideBoard, canWriteSales } from "@/lib/rbac";
import type { CurrentUser } from "@/server/session";

/**
 * „Wymaga uwagi" — przypomnienia liczone z danych przy każdym wejściu na pulpit,
 * bez osobnej tabeli powiadomień. To jest rola COO z prezentacji: CRM pilnuje
 * follow-upów, kart go/no-go i próśb o referencje.
 */

export type AttentionItem = {
  id: string;
  tone: "crit" | "warn" | "info";
  title: string;
  detail: string;
  href: string;
};

const DAY = 86_400_000;
const TERMINAL = ["UMOWA", "PRZEGRANA", "REZYGNACJA"];

export async function attentionFor(user: CurrentUser, now: Date = new Date()): Promise<AttentionItem[]> {
  // COO i administrator koordynują cały proces; wspólnik i architekt widzą swoje sprawy.
  const seesAll = user.role === "COO" || user.role === "ADMIN";
  const mine = seesAll ? {} : { ownerId: user.id };
  const todayStart = warsawMidnight(dayKey(now));
  const quarter = quarterOf(now);
  const items: AttentionItem[] = [];

  const [overdue, sequences, formalNoGate, gates, events, handovers, referrals, partners, stale, unconverted] = await Promise.all([
    prisma.activity.findMany({
      where: {
        ...mine,
        completedAt: null,
        archivedAt: null,
        OR: [
          { hasTime: true, dueAt: { lt: now } },
          { hasTime: false, dueAt: { lt: todayStart } },
        ],
      },
      orderBy: { dueAt: "asc" },
      take: 8,
      select: { id: true, title: true, kind: true, dueAt: true, client: { select: { name: true } } },
    }),
    prisma.outreachSequence.findMany({
      where: { outcome: "W_TOKU", ...(seesAll ? {} : { ownerId: user.id }) },
      select: {
        id: true,
        invitedAt: true,
        acceptedAt: true,
        valueSentAt: true,
        proposalSentAt: true,
        finalFollowUpAt: true,
        outcome: true,
        contact: { select: { fullName: true, client: { select: { name: true } } } },
      },
    }),
    canWriteSales(user.role)
      ? prisma.opportunity.findMany({
          where: { path: "FORMALNA", gate: null, stage: { notIn: TERMINAL } },
          select: { id: true, title: true, createdAt: true },
        })
      : Promise.resolve([]),
    prisma.goNoGoCard.findMany({
      where: { opportunity: { stage: { notIn: TERMINAL }, ...(seesAll || canDecideBoard(user.role) ? {} : mine) } },
      select: {
        scores: true,
        boardDecision: true,
        opportunity: { select: { id: true, title: true } },
      },
    }),
    canWriteSales(user.role)
      ? prisma.event.findMany({
          where: { status: { in: ["POTWIERDZONE", "ODBYTE"] }, followUpDoneAt: null, startDate: { lt: now } },
          select: { id: true, name: true, startDate: true, endDate: true },
        })
      : Promise.resolve([]),
    prisma.handover.findMany({
      where: {
        referenceStatus: "DO_PROSBY",
        handoverDate: { lte: now },
        ...(canWriteSales(user.role) ? {} : { projectManagerId: user.id }),
      },
      select: { id: true, projectName: true, handoverDate: true },
    }),
    canWriteSales(user.role)
      ? prisma.opportunity.findMany({
          where: {
            source: "REKOMENDACJE",
            OR: [{ referralThankedAt: null }, { stage: { in: TERMINAL }, referralFeedbackAt: null }],
          },
          select: {
            id: true,
            title: true,
            stage: true,
            referralThankedAt: true,
            referralPartner: { select: { fullName: true } },
            sourceDetail: true,
          },
        })
      : Promise.resolve([]),
    canWriteSales(user.role)
      ? prisma.referralPartner.count({
          where: {
            isActive: true,
            activities: { none: { completedAt: { not: null }, dueAt: { gte: quarter.start, lt: quarter.end } } },
          },
        })
      : Promise.resolve(0),
    prisma.opportunity.findMany({
      where: {
        ...mine,
        stage: { notIn: TERMINAL },
        activities: { none: { completedAt: null, archivedAt: null } },
      },
      select: { id: true, title: true },
      take: 6,
    }),
    // Lead to jeszcze nie klient — wygrana czeka na konwersję (opiekun, osoba główna, zadania startowe).
    prisma.opportunity.findMany({
      where: { ...mine, stage: "UMOWA", convertedAt: null },
      orderBy: { closedAt: "asc" },
      select: { id: true, title: true, closedAt: true, client: { select: { name: true, status: true } } },
    }),
  ]);

  for (const a of overdue) {
    items.push({
      id: `act-${a.id}`,
      tone: "crit",
      title: `Po terminie: ${a.title}`,
      detail: [a.client?.name, `termin ${formatDate(a.dueAt)}`].filter(Boolean).join(" · "),
      href: "/activities",
    });
  }

  // Wygrana bez konwersji — najwyżej wśród ostrzeżeń: zamyka proces sprzedaży i otwiera realizację.
  for (const o of unconverted) {
    const client = o.client.status === "KLIENT";
    items.push({
      id: `conv-${o.id}`,
      tone: "warn",
      title: client ? `Przekaż do realizacji: ${o.title}` : `Konwertuj na klienta: ${o.client.name}`,
      detail: `Umowa ${formatDate(o.closedAt)} — opiekun, osoba główna i zadania startowe`,
      href: `/pipeline/${o.id}`,
    });
  }

  for (const s of sequences) {
    const next = outreachNextStep(s);
    if (!next || next.step === "AKCEPTACJA") {
      // Zaproszenie bez odpowiedzi po 20 dniach — czas zamknąć sekwencję.
      if (next && next.due < now) {
        items.push({
          id: `seq-${s.id}`,
          tone: "info",
          title: `Outreach: ${s.contact.fullName} nie przyjął zaproszenia`,
          detail: `${s.contact.client.name} · minęło 20 dni — zamknij sekwencję`,
          href: "/sources/outreach",
        });
      }
      continue;
    }
    if (next.due.getTime() - now.getTime() > DAY) continue;
    items.push({
      id: `seq-${s.id}`,
      tone: next.due < todayStart ? "crit" : "warn",
      title: `Outreach: ${next.label.toLowerCase()} — ${s.contact.fullName}`,
      detail: `${s.contact.client.name} · termin ${formatDate(next.due)}`,
      href: "/sources/outreach",
    });
  }

  for (const o of formalNoGate) {
    const late = now.getTime() - o.createdAt.getTime() > 3 * DAY;
    items.push({
      id: `gate-${o.id}`,
      tone: late ? "crit" : "warn",
      title: `Karta go/no-go: ${o.title}`,
      detail: late ? "Minęły 3 dni od rejestracji ogłoszenia" : `Ogłoszenie z ${formatDate(o.createdAt)} — karta w 3 dni`,
      href: `/pipeline/${o.id}`,
    });
  }

  for (const g of gates) {
    const decision = gateDecision(g);
    if (decision === "ZARZAD" && canDecideBoard(user.role)) {
      items.push({
        id: `board-${g.opportunity.id}`,
        tone: "warn",
        title: `Decyzja zarządu: ${g.opportunity.title}`,
        detail: `Karta go/no-go: ${gateTotal(g.scores)} pkt (pasmo 8–11)`,
        href: `/pipeline/${g.opportunity.id}`,
      });
    }
    if (decision === "NO_GO") {
      const total = gateTotal(g.scores);
      items.push({
        id: `nogo-${g.opportunity.id}`,
        tone: "warn",
        title: `Rezygnacja do zapisania: ${g.opportunity.title}`,
        detail:
          gateBand(total) === "NO_GO"
            ? `Karta: ${total} pkt — zamknij z powodem w CRM`
            : "Zarząd zdecydował NO-GO — zamknij z powodem w CRM",
        href: `/pipeline/${g.opportunity.id}`,
      });
    }
  }

  for (const e of events) {
    const deadline = (e.endDate ?? e.startDate).getTime() + 2 * DAY;
    items.push({
      id: `event-${e.id}`,
      tone: now.getTime() > deadline ? "crit" : "warn",
      title: `Follow-up po wydarzeniu: ${e.name}`,
      detail:
        now.getTime() > deadline
          ? "Minęło 48 godzin — zaproszenia na LinkedIn i do newslettera"
          : "Follow-up w 48 godzin: LinkedIn i newsletter",
      href: "/sources/konferencje",
    });
  }

  for (const h of handovers) {
    items.push({
      id: `ho-${h.id}`,
      tone: "warn",
      title: `Prośba o referencję: ${h.projectName}`,
      detail: `Odbiór ${formatDate(h.handoverDate)} — poproś inwestora o referencję i zgodę na publikację`,
      href: "/sources/rekomendacje",
    });
  }

  for (const r of referrals) {
    const who = r.referralPartner?.fullName ?? r.sourceDetail ?? "polecającemu";
    const closed = TERMINAL.includes(r.stage);
    items.push({
      id: `ref-${r.id}`,
      tone: "info",
      title: closed && r.referralThankedAt ? `Informacja zwrotna: ${r.title}` : `Podziękowanie za polecenie: ${r.title}`,
      detail: closed && r.referralThankedAt ? `Powiedz ${who}, jak się skończyło` : `Podziękuj: ${who}`,
      href: `/pipeline/${r.id}`,
    });
  }

  if (partners > 0) {
    items.push({
      id: "partners-quarter",
      tone: "info",
      title: `${partners} partnerów polecających bez kontaktu w tym kwartale`,
      detail: "Jedno pytanie: kto szuka teraz projektanta?",
      href: "/sources/rekomendacje",
    });
  }

  for (const o of stale) {
    items.push({
      id: `stale-${o.id}`,
      tone: "info",
      title: `Brak następnego kroku: ${o.title}`,
      detail: "Zaplanuj spotkanie, rozmowę albo follow-up",
      href: `/pipeline/${o.id}`,
    });
  }

  const order = { crit: 0, warn: 1, info: 2 };
  return items.sort((a, b) => order[a.tone] - order[b.tone]);
}
