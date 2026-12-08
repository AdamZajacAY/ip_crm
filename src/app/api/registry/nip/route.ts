import { ORG_TYPE_LABEL, SEGMENT_LABEL } from "@/lib/domain";
import { requireSalesWrite } from "@/server/access";
import { ApiError, ok, withAuth } from "@/server/api";
import { lookupNip, normalizeNip, RegistryError } from "@/server/registry/nip";

/**
 * Dane firmy po NIP (wykaz podatników VAT + KRS) do formularza klienta.
 * Zwraca `fields` — wartości pól formularza — i `details` do podglądu przed wstawieniem.
 * Nic nie zapisuje: dane trafiają do bazy dopiero, gdy użytkownik zapisze formularz.
 */
export const GET = withAuth("clients", async (user, req) => {
  requireSalesWrite(user);
  const raw = new URL(req.url).searchParams.get("nip") ?? "";
  const nip = normalizeNip(raw);
  if (!nip) throw new ApiError(422, "To nie jest poprawny NIP — sprawdź 10 cyfr.");
  let c;
  try {
    c = await lookupNip(nip);
  } catch (err) {
    if (err instanceof RegistryError) throw new ApiError(err.status, err.message);
    throw err;
  }
  const fields: Record<string, string> = { nip: c.nip, name: c.name };
  if (c.address) fields.address = c.address;
  if (c.city) fields.city = c.city;
  if (c.region) fields.region = c.region;
  if (c.website) fields.website = c.website;
  if (c.orgType) fields.orgType = c.orgType;
  if (c.segment) fields.segment = c.segment;
  // Czytelne nazwy kodów — formularz z ukrytym typem organizacji pokaże w podglądzie „Deweloper”, nie „DEWELOPER”.
  const labels: Record<string, string> = {};
  if (c.orgType) labels.orgType = ORG_TYPE_LABEL[c.orgType];
  if (c.segment) labels.segment = `${c.segment} — ${SEGMENT_LABEL[c.segment]}`;
  const title = c.source === "KRS" ? `Znaleziono w KRS (nr ${c.krs})` : "Znaleziono w wykazie podatników VAT (bez wpisu w KRS)";
  const note = [
    c.legalForm && `forma prawna: ${c.legalForm}`,
    c.regon && `REGON ${c.regon}`,
    c.vatStatus && `status VAT: ${c.vatStatus.toLocaleLowerCase("pl")}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return ok({ fields, labels, title, note, details: c });
});
