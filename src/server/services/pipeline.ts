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
import { dateOnlyUtc, dayKey } from "@/lib/format";
import { addInlinePerson, resolveCompany, type ResolvedCompany } from "@/server/services/company";
import { assertNotSuppressed } from "@/server/services/privacy";
import { ensureLeadLink } from "@/server/services/leadPeople";
import type {
  boardDecisionSchema,
  closeSchema,
  convertSchema,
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
type CreateInput = Partial<CreateOutput> & Pick<CreateOutput, "path">;
type PatchInput = z.output<typeof opportunityPatchSchema>;

async function loadForWrite(user: CurrentUser, id: string) {
  const opp = await prisma.opportunity.findUnique({ where: { id }, include: { gate: true } });
  if (!opp) throw new ApiError(404, "Nie znaleziono leada");
  if (!canEditOpportunity(user, opp)) {
    throw new ApiError(403, "Leada zmienia jego prowadzący, szef zespołu albo zespół sprzedaży");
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
    if (!contact || contact.clientId !== clientId) throw new ApiError(422, "Osoba kontaktowa nie należy do tej firmy");
  }
}

/**
 * Nowy lead. W pipeline pracujemy na leadach, więc firmy nie trzeba wcześniej zakładać ani wybierać
 * z listy klientów: wpisana nazwa (albo NIP z danymi z KRS) trafia do istniejącej firmy — po NIP-ie,
 * potem po nazwie — a nowa zakłada firmę jako lead („Pierwszy kontakt”). Klientem firma zostaje
 * dopiero po konwersji wygranego leada.
 */
export async function createOpportunity(user: CurrentUser, input: CreateInput) {
  const { clientId: pickedId, company, title, source, nip, address, city, region, website, orgType, segment, ...withPerson } = input;
  const { personName, personRole, personPhone, personEmail, ...rest } = withPerson;
  const person = rest.contactId ? null : { personName, personRole, personPhone, personEmail };
  // Osoba, która wniosła sprzeciw albo zażądała usunięcia danych, nie wraca do bazy.
  if (person?.personName?.trim()) await assertNotSuppressed(personEmail);
  const leadSource = source ?? (input.path === "FORMALNA" ? "KONKURSY_PRZETARGI" : null);
  if (!leadSource) throw new ApiError(422, "Wybierz źródło leada — liczą go wskaźniki źródeł");
  const ownerId = rest.ownerId === undefined ? user.id : rest.ownerId;

  let picked: ResolvedCompany | null = null;
  if (pickedId) {
    const found = await prisma.client.findUnique({ where: { id: pickedId }, select: { id: true, name: true, status: true } });
    if (!found) throw new ApiError(422, "Nie znaleziono firmy");
    picked = { ...found, created: false };
  } else if (!company?.trim()) {
    throw new ApiError(422, "Wpisz nazwę firmy");
  }

  const data = stripFinancials(user, rest);
  const firstStage = stagesForPath(input.path)[0];

  const { opp, firm, newPerson } = await prisma.$transaction(async (tx) => {
    const firm =
      picked ??
      (await resolveCompany(
        tx,
        { name: company ?? "", nip, address, city, region, website, orgType, segment },
        { status: "KONTAKT", ownerId },
      ));
    await assertRefs(firm.id, rest);
    // Porzucony lead wraca do pozyskania.
    if (firm.status === "NIEAKTYWNY") await tx.client.update({ where: { id: firm.id }, data: { status: "KONTAKT" } });
    // Osoba wpisana w formularzu leada zostaje jego osobą główną.
    const newPerson = person ? await addInlinePerson(tx, firm.id, person, { primary: firm.created }) : null;
    const contactId = data.contactId ?? newPerson?.id;
    const opp = await tx.opportunity.create({
      data: {
        ...data,
        contactId,
        title: title?.trim() || firm.name,
        source: leadSource,
        clientId: firm.id,
        leadDate: data.leadDate ?? undefined,
        ownerId,
        stage: firstStage,
        stageChanges: { create: { toStage: firstStage, changedById: user.id } },
        ...(contactId ? { people: { create: { contactId } } } : {}),
      },
    });
    return { opp, firm, newPerson };
  });
  if (newPerson?.created) await audit(user.id, "CREATE", "contact", newPerson.id, { clientId: firm.id, via: "lead" });
  if (firm.created) await audit(user.id, "CREATE", "client", firm.id, { via: "lead" });
  else await promoteClientStatus(firm.id, "KONTAKT");
  await audit(user.id, "CREATE", "opportunity", opp.id, { title: opp.title, path: opp.path, source: opp.source });
  return opp;
}

export async function updateOpportunity(user: CurrentUser, id: string, input: PatchInput) {
  const opp = await loadForWrite(user, id);
  const { referralThanked, referralFeedback, ...rest } = stripFinancials(user, input);
  if (rest.contactId) await assertRefs(opp.clientId, rest);

  if (rest.contactId) await ensureLeadLink(prisma, id, rest.contactId);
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

  if (isTerminalStage(opp.stage)) throw new ApiError(409, "Lead jest zamknięty");
  if (isTerminalStage(toStage)) throw new ApiError(422, "Zamknięcie leada idzie przez okno „Zamknij”");
  if (!isStageOfPath(path, toStage)) throw new ApiError(422, "Ten etap nie należy do ścieżki leada");
  if (opp.stage === toStage) return opp;

  if (isPastGate(path, toStage)) {
    const decision = gateDecision(opp.gate);
    if (decision !== "GO") {
      const why =
        decision === null
          ? "Najpierw wypełnij kartę go/no-go."
          : decision === "ZARZAD"
            ? "Wynik 8–11 pkt — czeka na decyzję zarządu."
            : "Karta go/no-go wskazuje rezygnację — zamknij leada z powodem.";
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
  if (isTerminalStage(opp.stage)) throw new ApiError(409, "Lead jest już zamknięty");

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

  // Umowa nie robi z firmy klienta automatycznie — to osobny krok „Konwertuj na klienta”
  // (opiekun, osoba główna, zadania startowe). Do tego czasu firma zostaje w leadach.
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
  if (isTerminalStage(opp.stage)) throw new ApiError(409, "Lead jest zamknięty");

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
  if (!opp?.gate) throw new ApiError(409, "Lead nie ma karty go/no-go");
  if (isTerminalStage(opp.stage)) throw new ApiError(409, "Lead jest zamknięty");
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

/** Dzień roboczy `n` dni po `key` (sobota i niedziela przechodzą na poniedziałek). */
function workdayAfter(key: string, n: number): Date {
  const [y, m, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  while (t.getUTCDay() === 0 || t.getUTCDay() === 6) t.setUTCDate(t.getUTCDate() + 1);
  return dateOnlyUtc(t.toISOString().slice(0, 10));
}

/**
 * Konwersja wygranej szansy na klienta: firma dostaje status „Klient”, opiekuna i osobę główną,
 * a opiekun — zadania startowe (spotkanie startowe, faktura zaliczkowa, Karta Projektu,
 * harmonogram płatności do budżetu). Jednorazowa: drugi raz zwraca 409.
 */
export async function convertOpportunity(user: CurrentUser, id: string, input: z.output<typeof convertSchema>) {
  const opp = await loadForWrite(user, id);
  if (opp.stage !== "UMOWA") throw new ApiError(409, "Na klienta konwertuje się wygranego leada (etap „Umowa”)");
  if (opp.convertedAt) throw new ApiError(409, "Ten lead jest już skonwertowany na klienta");

  const ownerId = input.ownerId || opp.ownerId || user.id;
  const owner = await prisma.user.findUnique({ where: { id: ownerId }, select: { isActive: true } });
  if (!owner?.isActive) throw new ApiError(422, "Opiekun klienta musi mieć aktywne konto");
  const contactId = input.contactId ?? opp.contactId;
  if (contactId) {
    const contact = await prisma.contact.findUnique({ where: { id: contactId }, select: { clientId: true, isActive: true } });
    if (!contact || contact.clientId !== opp.clientId) throw new ApiError(422, "Osoba główna musi należeć do tej firmy");
  }

  const start = input.startDate || dayKey(new Date());
  const task = (title: string, days: number) => ({
    kind: "ZADANIE",
    title,
    clientId: opp.clientId,
    contactId: contactId ?? null,
    opportunityId: opp.id,
    ownerId,
    createdById: user.id,
    dueAt: workdayAfter(start, days),
  });
  const tasks =
    input.starterTasks === false
      ? []
      : [
          task("Umówić spotkanie startowe z inwestorem", 2),
          ...(opp.hasAdvance ? [task("Wystawić fakturę zaliczkową", 3)] : []),
          ...(opp.projectCardDone ? [] : [task("Uzupełnić Kartę Projektu", 5)]),
          task("Przekazać zarządowi umowę i harmonogram płatności do budżetu", 5),
        ];

  await prisma.$transaction([
    prisma.client.update({ where: { id: opp.clientId }, data: { status: "KLIENT", ownerId } }),
    ...(contactId
      ? [
          prisma.contact.updateMany({ where: { clientId: opp.clientId, id: { not: contactId } }, data: { isPrimary: false } }),
          prisma.contact.update({ where: { id: contactId }, data: { isPrimary: true } }),
        ]
      : []),
    prisma.opportunity.update({
      where: { id },
      data: {
        convertedAt: new Date(),
        convertedById: user.id,
        ...(contactId ? { contactId, people: { connectOrCreate: { where: { opportunityId_contactId: { opportunityId: id, contactId } }, create: { contactId } } } } : {}),
      },
    }),
    ...tasks.map((data) => prisma.activity.create({ data })),
  ]);
  await audit(user.id, "CONVERT", "opportunity", id, { clientId: opp.clientId, tasks: tasks.length });
  return { clientId: opp.clientId, tasks: tasks.length };
}
