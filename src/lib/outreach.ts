import { OUTREACH_STEP_DUE_DAY, type OutreachStep } from "@/lib/domain";

/**
 * Sekwencja LinkedIn outreach: Dzień 0 zaproszenie → 3–5 wartość → 10 propozycja
 * → 20 ostatni follow-up. Zapisujemy daty kroków; fazę, następny krok i jego termin
 * liczymy z nich przy każdym odczycie.
 */

export type OutreachLike = {
  invitedAt: Date | string;
  acceptedAt: Date | string | null;
  valueSentAt: Date | string | null;
  proposalSentAt: Date | string | null;
  finalFollowUpAt: Date | string | null;
  outcome: string;
  outcomeAt?: Date | string | null;
};

export const OUTREACH_PHASES = ["ZAPROSZONO", "PRZYJETE", "WARTOSC", "PROPOZYCJA", "FOLLOW_UP"] as const;
export type OutreachPhase = (typeof OUTREACH_PHASES)[number];

export const OUTREACH_PHASE_LABEL: Record<OutreachPhase, string> = {
  ZAPROSZONO: "Dzień 0 · zaproszenie wysłane",
  PRZYJETE: "Zaproszenie przyjęte",
  WARTOSC: "Dzień 3–5 · wartość wysłana",
  PROPOZYCJA: "Dzień 10 · propozycja wysłana",
  FOLLOW_UP: "Dzień 20 · ostatni follow-up",
};

const DAY = 86_400_000;

function at(value: Date | string | null | undefined): Date | null {
  return value ? new Date(value) : null;
}

export function dueFor(seq: OutreachLike, step: Exclude<OutreachStep, "ZAPROSZENIE">): Date {
  return new Date(new Date(seq.invitedAt).getTime() + OUTREACH_STEP_DUE_DAY[step] * DAY);
}

/** Na którym kroku jest sekwencja (dla sekwencji w toku). */
export function outreachPhase(seq: OutreachLike): OutreachPhase {
  if (seq.finalFollowUpAt) return "FOLLOW_UP";
  if (seq.proposalSentAt) return "PROPOZYCJA";
  if (seq.valueSentAt) return "WARTOSC";
  if (seq.acceptedAt) return "PRZYJETE";
  return "ZAPROSZONO";
}

export type NextStep = {
  step: "AKCEPTACJA" | Exclude<OutreachStep, "ZAPROSZENIE"> | "DECYZJA";
  label: string;
  due: Date;
};

/** Następny krok i jego termin; null dla sekwencji zamkniętej. */
export function outreachNextStep(seq: OutreachLike): NextStep | null {
  if (seq.outcome !== "W_TOKU") return null;
  const invited = new Date(seq.invitedAt).getTime();
  switch (outreachPhase(seq)) {
    case "ZAPROSZONO":
      // Bez przyjęcia zaproszenia nie wyślemy wiadomości — czekamy do dnia 20.
      return { step: "AKCEPTACJA", label: "Czekamy na przyjęcie zaproszenia", due: new Date(invited + 20 * DAY) };
    case "PRZYJETE":
      return { step: "WARTOSC", label: "Wyślij case study albo poradnik", due: dueFor(seq, "WARTOSC") };
    case "WARTOSC":
      return { step: "PROPOZYCJA", label: "Zaproponuj analizę chłonności lub 30 min", due: dueFor(seq, "PROPOZYCJA") };
    case "PROPOZYCJA":
      return { step: "FOLLOW_UP", label: "Ostatni follow-up", due: dueFor(seq, "FOLLOW_UP") };
    case "FOLLOW_UP":
      return { step: "DECYZJA", label: "Zamknij: spotkanie albo newsletter", due: new Date(invited + 22 * DAY) };
  }
}

export type Obligation = { step: Exclude<OutreachStep, "ZAPROSZENIE">; due: Date; doneAt: Date | null };

/**
 * Kroki z terminem — podstawa wskaźnika „follow-upy w terminie".
 * Krok wiadomości istnieje dopiero po przyjęciu zaproszenia; sekwencja zamknięta
 * wcześniej (spotkanie, odmowa) nie zostawia zaległych zobowiązań.
 */
export function outreachObligations(seq: OutreachLike): Obligation[] {
  const accepted = at(seq.acceptedAt);
  const closedAt = seq.outcome !== "W_TOKU" ? at(seq.outcomeAt) : null;
  const out: Obligation[] = [];
  const steps: { step: Obligation["step"]; doneAt: Date | null }[] = [
    { step: "WARTOSC", doneAt: at(seq.valueSentAt) },
    { step: "PROPOZYCJA", doneAt: at(seq.proposalSentAt) },
    { step: "FOLLOW_UP", doneAt: at(seq.finalFollowUpAt) },
  ];
  for (const s of steps) {
    const due = dueFor(seq, s.step);
    if (!accepted && !s.doneAt) continue;
    if (closedAt && closedAt <= due && !s.doneAt) continue;
    out.push({ step: s.step, due, doneAt: s.doneAt });
  }
  return out;
}

/** Krok zrobiony w terminie = najpóźniej do końca dnia terminu. */
export function doneOnTime(doneAt: Date | null, due: Date): boolean {
  if (!doneAt) return false;
  return doneAt.getTime() <= due.getTime() + DAY - 1;
}
