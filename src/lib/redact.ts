import type { Role } from "@/lib/domain";
import { canSeeFinancials } from "@/lib/rbac";

/**
 * Redakcja pól finansowych na granicy odpowiedzi serwera — nie w komponencie
 * (zasada ELEVATE OS). Każda strona i trasa zwracająca szansę przepuszcza ją tutaj.
 */
const FINANCIAL_FIELDS = {
  opportunity: ["value", "investorBudget"],
} as const;

export type FinancialEntity = keyof typeof FINANCIAL_FIELDS;

export function redact<T extends object>(entity: FinancialEntity, role: Role, data: T): T {
  if (canSeeFinancials(role)) return data;
  const out = { ...data } as Record<string, unknown>;
  for (const field of FINANCIAL_FIELDS[entity]) {
    if (field in out) out[field] = null;
  }
  return out as T;
}

export function redactMany<T extends object>(entity: FinancialEntity, role: Role, rows: T[]): T[] {
  if (canSeeFinancials(role)) return rows;
  return rows.map((row) => redact(entity, role, row));
}
