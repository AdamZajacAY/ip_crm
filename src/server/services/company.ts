import type { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ORG_TYPE_SEGMENT, type OrgType, type Segment } from "@/lib/domain";
import { normalizeText } from "@/lib/text";
import { ApiError } from "@/server/api";
import { orgTypeFromName } from "@/server/registry/nip";

type Db = Prisma.TransactionClient | typeof prisma;

/** Firma wpisana w formularzu (leada albo osoby) — nazwa i, gdy był NIP, dane z rejestru. */
export type CompanyInput = {
  name: string;
  nip?: string | null;
  address?: string | null;
  city?: string | null;
  region?: string | null;
  website?: string | null;
  orgType?: OrgType | null;
  segment?: Segment | null;
};

export type ResolvedCompany = { id: string; name: string; status: string; created: boolean };

/** „PL 774-000-14-54” i „7740001454” to ten sam NIP. */
const nipDigits = (v: string | null | undefined) => (v ?? "").replace(/^\s*PL/i, "").replace(/\D/g, "");

const REGISTRY_FIELDS = ["nip", "address", "city", "region", "website"] as const;

/**
 * Firma dla wpisanej nazwy: najpierw ta o tym samym NIP-ie, potem o tej samej nazwie (bez względu
 * na wielkość liter i polskie znaki). Istniejąca dostaje z rejestru tylko to, czego jej brakuje —
 * niczego nie nadpisujemy. Nowa powstaje jako lead o podanym statusie (klientem zostaje dopiero
 * po konwersji wygranego leada).
 */
export async function resolveCompany(
  db: Db,
  input: CompanyInput,
  { status, ownerId }: { status: "CEL" | "KONTAKT"; ownerId: string | null },
): Promise<ResolvedCompany> {
  const name = input.name.replace(/\s+/g, " ").trim();
  if (!name) throw new ApiError(422, "Wpisz nazwę firmy");
  const registry: Partial<Record<(typeof REGISTRY_FIELDS)[number], string>> = {};
  for (const key of REGISTRY_FIELDS) {
    const value = input[key]?.trim();
    if (value) registry[key] = value;
  }

  const all = await db.client.findMany({
    select: { id: true, name: true, status: true, nip: true, address: true, city: true, region: true, website: true },
  });
  const nip = nipDigits(input.nip);
  const key = normalizeText(name);
  const existing =
    (nip.length === 10 ? all.find((c) => nipDigits(c.nip) === nip) : undefined) ??
    all.find((c) => normalizeText(c.name) === key);

  if (existing) {
    const missing = Object.fromEntries(Object.entries(registry).filter(([k]) => !existing[k as keyof typeof registry]));
    if (Object.keys(missing).length) await db.client.update({ where: { id: existing.id }, data: missing });
    return { id: existing.id, name: existing.name, status: existing.status, created: false };
  }

  const orgType = input.orgType ?? orgTypeFromName(name) ?? "INNY";
  const created = await db.client.create({
    data: { name, orgType, segment: input.segment ?? ORG_TYPE_SEGMENT[orgType], status, ownerId, ...registry },
  });
  return { id: created.id, name: created.name, status: created.status, created: true };
}

/** Osoba wpisana razem z nowym leadem albo klientem. */
export type InlinePerson = {
  personName?: string | null;
  personRole?: string | null;
  personPhone?: string | null;
  personEmail?: string | null;
};

/**
 * Osoba kontaktowa z formularza leada / klienta: ta sama osoba w firmie (po imieniu i nazwisku)
 * nie dubluje się, nowa powstaje w tej firmie. W nowej firmie zostaje kontaktem głównym.
 * Listę wykluczeń (RODO) sprawdza wywołujący — przed transakcją.
 */
export async function addInlinePerson(
  db: Db,
  clientId: string,
  person: InlinePerson,
  { primary }: { primary: boolean },
): Promise<{ id: string; created: boolean } | null> {
  const fullName = person.personName?.replace(/\s+/g, " ").trim();
  if (!fullName) return null;
  const key = normalizeText(fullName);
  const same = (await db.contact.findMany({ where: { clientId, anonymizedAt: null }, select: { id: true, fullName: true } })).find(
    (c) => normalizeText(c.fullName) === key,
  );
  if (same) return { id: same.id, created: false };
  const created = await db.contact.create({
    data: {
      clientId,
      fullName,
      decisionRole: person.personRole ?? "INNY",
      phone: person.personPhone?.trim() || null,
      email: person.personEmail?.trim() || null,
      isPrimary: primary,
    },
  });
  return { id: created.id, created: true };
}
