import { sha256 } from "./crypto";

/**
 * Skrót adresu na liście wykluczeń. Osobny moduł bez zależności od Next.js —
 * używa go też seed danych demonstracyjnych.
 */
export function emailHash(email: string): string {
  return sha256(`ip-crm-suppression:${email.trim().toLowerCase()}`);
}
