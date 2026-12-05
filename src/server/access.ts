import type { CurrentUser } from "@/server/session";
import { canWriteSales } from "@/lib/rbac";
import { ApiError } from "@/server/api";

/**
 * Dostęp do rekordu (druga warstwa kontroli po `rbac.ts`). Architekt pracuje
 * na tym, co jest jego: szansach, które prowadzi albo przygotowuje jako szef
 * zespołu, aktywnościach, które wykonuje, i odbiorach swoich projektów.
 */

export function canEditOpportunity(
  user: CurrentUser,
  opp: { ownerId: string | null; teamLeadId: string | null },
): boolean {
  return canWriteSales(user.role) || opp.ownerId === user.id || opp.teamLeadId === user.id;
}

export function canEditActivity(
  user: CurrentUser,
  activity: { ownerId: string; createdById: string | null },
): boolean {
  return canWriteSales(user.role) || activity.ownerId === user.id || activity.createdById === user.id;
}

export function canEditHandover(user: CurrentUser, handover: { projectManagerId: string | null }): boolean {
  return canWriteSales(user.role) || handover.projectManagerId === user.id;
}

/** Zakres listy aktywności: architekt widzi swoje, reszta zespołu sprzedaży — wszystkie. */
export function activityScopeWhere(user: CurrentUser) {
  if (canWriteSales(user.role)) return {};
  return { OR: [{ ownerId: user.id }, { createdById: user.id }] };
}

export function requireSalesWrite(user: CurrentUser) {
  if (!canWriteSales(user.role)) throw new ApiError(403, "Ta operacja wymaga roli wspólnika, COO albo administratora");
}
