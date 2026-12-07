import { prisma } from "@/lib/prisma";
import { ApiError, ok, parseBody, withAuth } from "@/server/api";
import { audit } from "@/server/services/audit";
import { resultAssumptionsSchema } from "@/server/validators/schemas";

/**
 * Założenia do rachunku wyników: amortyzacja, odsetki od kredytów i stawka CIT. Arkusz ich
 * zwykle nie ma, więc wpisuje je zarząd w CRM; import nadpisze je tylko wtedy, gdy plik
 * zawiera te wiersze w zakładce Założenia.
 */
export const PATCH = withAuth("finance", async (user, req) => {
  const body = await parseBody(req, resultAssumptionsSchema);
  const before = await prisma.financeBudget.findUnique({
    where: { year: body.year },
    select: { id: true, depreciationAnnual: true, loanInterestAnnual: true, citRate: true },
  });
  if (!before) throw new ApiError(404, `Nie ma budżetu ${body.year} — najpierw wczytaj arkusz.`);
  const after = {
    depreciationAnnual: body.depreciationAnnual,
    loanInterestAnnual: body.loanInterestAnnual,
    citRate: body.citPercent === null ? null : body.citPercent / 100,
  };
  await prisma.financeBudget.update({ where: { id: before.id }, data: after });
  await audit(user.id, "UPDATE", "finance_budget", String(body.year), {
    zalozenia: "wynik",
    przed: { amortyzacja: before.depreciationAnnual, odsetki: before.loanInterestAnnual, cit: before.citRate },
    po: { amortyzacja: after.depreciationAnnual, odsetki: after.loanInterestAnnual, cit: after.citRate },
  });
  return ok({ year: body.year });
});
