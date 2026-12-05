import type { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  GATE_DECISION_LABEL,
  gateBand,
  gateDecision,
  gateTotal,
  isPastGate,
  isStageOfPath,
  isTerminalStage,
  stagesForPath,
  type SalesPath,
} from "@/lib/domain";
import { canDecideBoard, canSeeFinancials } from "@/lib/rbac";
import { ApiError } from "@/server/api";
import { canEditOpportunity } from "@/server/access";
import { audit } from "@/server/services/audit";
import { promoteClientStatus } from "@/server/services/contact";
import type { CurrentUser } from "@/server/session";
import type {
  boardDecisionSchema,
  closeSchema,
  gateSchema,
  opportunityCreateSchema,
  opportunityPatchSchema,
} from "@/server/validators/schemas";

/**
 * Proces sprzedaży: dwie ścieżki, jedna bramka przed ofertą (slajd 10).
 * Reguły procesu są tutaj, po stronie serwera — przeciągnięcie karty w interfejsie
 * niczego nie omija.
 */

type CreateOutput = z.output<typeof opportunityCreateSchema>;
/** Pola wymagane + dowolny podzbiór pozostałych (szansę zakłada też sekwencja outreach). */
type CreateInput = Partial<CreateOutput> & Pick<CreateOutput, "title" | "clientId" | "path" | "source">;
type PatchInput = z.output<typeof opportunityPatchSchema>;

async function loadForWrite(user: CurrentUser, id: string) {
  const opp = await prisma.opportunity.findUnique({ where: { id }, include: { gate: true } });
  if (!opp) throw new ApiError(404, "Nie znaleziono szansy");
  if (!canEditOpportunity(user, opp)) {
    throw new ApiError(403, "Szansę zmienia jej prowadzący, szef zespołu albo zespół sprzedaży");
  }
  return opp;
}

/** Kwoty zapisuje tylko rola, która je widzi — inaczej zapis „w ciemno" nadpisałby honorarium. */
function stripFinancials<T extends { value?: unknown; investorBudget?: unknown }>(user: CurrentUser, data: T): T {
  if (canSeeFinancials(user.role)) return data;
  const out = { ...data };
  delete out.value;
  delete out.investorBudget;
  return out;
}

async function assertRefs(clientId: string, refs: { contactId?: string | null }) {
  if (refs.contactId) {
    const contact = await prisma.contact.findUnique({ where: { id: refs.contactId }, select: { clientId: true } });
    if (!contact || contact.clientId !== clientId) throw new ApiError(422, "Osoba kontaktowa nie należy do tego klienta");
  }
}

export async function createOpportunity(user: CurrentUser, input: CreateInput) {
  const client = await prisma.client.findUnique({ where: { id: input.clientId }, select: { id: true } });
  if (!client) throw new ApiError(422, "Nie znaleziono klienta");
  await assertRefs(input.clientId, input);

  const data = stripFinancials(user, input);
  const firstStage = stagesForPath(input.path)[0];

  const opp = await prisma.opportunity.create({
    data: {
      ...data,
      leadDate: data.leadDate ?? undefined,
      ownerId: data.ownerId === undefined ? user.id : data.ownerId,
      stage: firstStage,
      stageChanges: { create: { toStage: firstStage, changedById: user.id } },
    },
  });
  await promoteClientStatus(input.clientId, "KONTAKT");
  await audit(user.id, "CREATE", "opportunity", opp.id, { title: opp.title, path: opp.path, source: opp.source });
  return opp;
}

export async function updateOpportunity(user: CurrentUser, id: string, input: PatchInput) {
  const opp = await loadForWrite(user, id);
  const { referralThanked, referralFeedback, ...rest } = stripFinancials(user, input);
  if (rest.contactId) await assertRefs(opp.clientId, rest);

  const updated = await prisma.opportunity.update({
    where: { id },
    data: {
      ...rest,
      leadDate: rest.leadDate === null ? undefined : rest.leadDate,
      ...(referralThanked === undefined ? {} : { referralThankedAt: referralThanked ? new Date() : null }),
      ...(referralFeedback === undefined ? {} : { referralFeedbackAt: referralFeedback ? new Date() : null }),
    },
  });
  await audit(user.id, "UPDATE", "opportunity", id, Object.keys(input));
  return updated;
}

export async function moveStage(user: CurrentUser, id: string, toStage: string) {
  const opp = await loadForWrite(user, id);
  const path = opp.path as SalesPath;

  if (isTerminalStage(opp.stage)) throw new ApiError(409, "Szansa jest zamknięta");
  if (isTerminalStage(toStage)) throw new ApiError(422, "Zamknięcie szansy idzie przez okno „Zamknij”");
  if (!isStageOfPath(path, toStage)) throw new ApiError(422, "Ten etap nie należy do ścieżki szansy");
  if (opp.stage === toStage) return opp;

  if (isPastGate(path, toStage)) {
    const decision = gateDecision(opp.gate);
    if (decision !== "GO") {
      const why =
        decision === null
          ? "Najpierw wypełnij kartę go/no-go."
          : decision === "ZARZAD"
            ? "Wynik 8–11 pkt — czeka na decyzję zarządu."
            : "Karta go/no-go wskazuje rezygnację — zamknij szansę z powodem.";
      throw new ApiError(409, `Bramka przed ofertą: ${why}`);
    }
  }

  const updated = await prisma.opportunity.update({
    where: { id },
    data: {
      stage: toStage,
      stageChanges: { create: { fromStage: opp.stage, toStage, changedById: user.id } },
    },
  });
  if (toStage === "ROZMOWA" || isPastGate(path, toStage)) await promoteClientStatus(opp.clientId, "ROZMOWY");
  await audit(user.id, "STAGE", "opportunity", id, { from: opp.stage, to: toStage });
  return updated;
}

export async function closeOpportunity(user: CurrentUser, id: string, input: z.output<typeof closeSchema>) {
  const opp = await loadForWrite(user, id);
  if (isTerminalStage(opp.stage)) throw new ApiError(409, "Szansa jest już zamknięta");

  const note = input.decisionNote?.trim() || null;
  if (input.outcome === "UMOWA" && gateDecision(opp.gate) !== "GO") {
    throw new ApiError(409, "Umowa bez przejścia bramki go/no-go nie jest możliwa — uzupełnij kartę.");
  }
  if (input.outcome === "PRZEGRANA" && !input.lossFactors?.length && !note) {
    throw new ApiError(422, "Przy przegranej zapisz czynniki albo wnioski.");
  }
  if (input.outcome === "REZYGNACJA" && !note) {
    throw new ApiError(422, "Rezygnacja wymaga powodu w CRM.");
  }

  const updated = await prisma.opportunity.update({
    where: { id },
    data: {
      stage: input.outcome,
      closedAt: new Date(),
      decisionNote: note,
      winFactors: input.outcome === "UMOWA" ? (input.winFactors ?? []) : [],
      lossFactors: input.outcome === "UMOWA" ? [] : (input.lossFactors ?? []),
      ...(input.outcome === "UMOWA" && canSeeFinancials(user.role) && input.value !== undefined
        ? { value: input.value }
        : {}),
      ...(input.outcome === "UMOWA"
        ? {
            hasAdvance: input.hasAdvance ?? false,
            hasStagedPayments: input.hasStagedPayments ?? false,
            projectCardDone: input.projectCardDone ?? false,
          }
        : {}),
      stageChanges: { create: { fromStage: opp.stage, toStage: input.outcome, changedById: user.id } },
    },
  });

  if (input.outcome === "UMOWA") {
    await prisma.client.update({ where: { id: opp.clientId }, data: { status: "KLIENT" } });
  }
  await audit(user.id, "CLOSE", "opportunity", id, { outcome: input.outcome });
  return updated;
}

/**
 * Zapis karty go/no-go. Ocena przenosi szansę na etap bramki, jeśli była przed nim.
 * Zmiana sumy punktów kasuje wcześniejszą decyzję zarządu — zapadła przy innym wyniku.
 * `assessedAt` zostaje z pierwszej oceny: mierzymy nim „kartę w 3 dni".
 */
export async function saveGate(user: CurrentUser, id: string, input: z.output<typeof gateSchema>) {
  const opp = await loadForWrite(user, id);
  if (isTerminalStage(opp.stage)) throw new ApiError(409, "Szansa jest zamknięta");

  const newTotal = gateTotal(input.scores);
  const totalChanged = !opp.gate || gateTotal(opp.gate.scores) !== newTotal;

  await prisma.goNoGoCard.upsert({
    where: { opportunityId: id },
    create: { opportunityId: id, scores: input.scores, notes: input.notes ?? null, assessedById: user.id },
    update: {
      scores: input.scores,
      notes: input.notes,
      ...(totalChanged ? { boardDecision: null, boardNote: null, boardDecidedById: null, boardDecidedAt: null } : {}),
    },
  });

  const stages = stagesForPath(opp.path as SalesPath) as readonly string[];
  if (stages.indexOf(opp.stage) < stages.indexOf("GO_NO_GO")) {
    await prisma.opportunity.update({
      where: { id },
      data: {
        stage: "GO_NO_GO",
        stageChanges: { create: { fromStage: opp.stage, toStage: "GO_NO_GO", changedById: user.id } },
      },
    });
  }

  await audit(user.id, "GATE", "opportunity", id, { total: newTotal, band: gateBand(newTotal) });
  return { total: newTotal, band: gateBand(newTotal) };
}

export async function decideBoard(user: CurrentUser, id: string, input: z.output<typeof boardDecisionSchema>) {
  if (!canDecideBoard(user.role)) throw new ApiError(403, "Decyzję w paśmie 8–11 pkt podejmuje zarząd");
  const opp = await prisma.opportunity.findUnique({ where: { id }, include: { gate: true } });
  if (!opp?.gate) throw new ApiError(409, "Szansa nie ma karty go/no-go");
  if (isTerminalStage(opp.stage)) throw new ApiError(409, "Szansa jest zamknięta");
  const band = gateBand(gateTotal(opp.gate.scores));
  if (band !== "ZARZAD") {
    throw new ApiError(409, `Wynik karty to „${GATE_DECISION_LABEL[band]}” — decyzja zarządu nie jest potrzebna`);
  }

  await prisma.goNoGoCard.update({
    where: { opportunityId: id },
    data: {
      boardDecision: input.decision,
      boardNote: input.note ?? null,
      boardDecidedById: user.id,
      boardDecidedAt: new Date(),
    },
  });
  await audit(user.id, "BOARD_DECISION", "opportunity", id, { decision: input.decision });
}
