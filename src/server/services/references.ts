/**
 * Daty prośby i otrzymania referencji ustawiają się same przy zmianie statusu —
 * raz ustawione nie są nadpisywane (historia się nie zmienia).
 */
export function referenceDates(
  status: string | undefined,
  existing: { referenceRequestedAt: Date | null; referenceReceivedAt: Date | null } | null,
) {
  if (!status) return {};
  const now = new Date();
  const out: { referenceRequestedAt?: Date; referenceReceivedAt?: Date } = {};
  if (status !== "DO_PROSBY" && !existing?.referenceRequestedAt) out.referenceRequestedAt = now;
  if (status === "OTRZYMANO" && !existing?.referenceReceivedAt) out.referenceReceivedAt = now;
  return out;
}
