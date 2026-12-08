import { ORG_TYPE_SEGMENT, type OrgType, type Segment } from "@/lib/domain";

/**
 * Dane firmy po NIP z publicznych rejestrów, bez kluczy API:
 *  1. Wykaz podatników VAT Ministerstwa Finansów („biała lista”) — jedyne otwarte API,
 *     które szuka po NIP. Podaje nazwę, adres, REGON i numer KRS.
 *  2. API KRS Ministerstwa Sprawiedliwości — po numerze KRS pełny odpis: forma prawna,
 *     siedziba z województwem, adres, strona www.
 * Bez numeru KRS (gminy, jednoosobowe działalności) zostają dane z wykazu VAT.
 *
 * Wykaz VAT ma dzienny limit zapytań wyszukiwania na adres IP, więc wyniki trzymamy
 * w pamięci przez dobę — ten sam NIP drugi raz nie zużywa limitu.
 */

const WL_URL = "https://wl-api.mf.gov.pl/api/search/nip";
const KRS_URL = "https://api-krs.ms.gov.pl/api/krs/OdpisAktualny";
const TIMEOUT_MS = 10_000;
const CACHE_MS = 24 * 60 * 60 * 1000;

export class RegistryError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export type RegistryCompany = {
  nip: string;
  name: string;
  legalForm: string | null;
  regon: string | null;
  krs: string | null;
  address: string | null;
  city: string | null;
  region: string | null;
  website: string | null;
  vatStatus: string | null;
  /** Typ organizacji wynikający wprost z nazwy (TBS, gmina, uczelnia…); inaczej null */
  orgType: OrgType | null;
  segment: Segment | null;
  source: "KRS" | "VAT";
};

/** „PL 774-000-14-54” → „7740001454”; null, gdy to nie jest poprawny NIP (suma kontrolna). */
export function normalizeNip(raw: string): string | null {
  const digits = raw.replace(/^\s*PL/i, "").replace(/\D/g, "");
  if (!/^\d{10}$/.test(digits)) return null;
  const weights = [6, 5, 7, 2, 3, 4, 5, 6, 7];
  const sum = weights.reduce((s, w, i) => s + w * Number(digits[i]), 0);
  return sum % 11 === Number(digits[9]) ? digits : null;
}

// ── Porządkowanie zapisu z rejestru (wielkie litery → zwykły zapis) ──────────

const LEGAL_FORMS: [RegExp, string][] = [
  [/PROSTA SPÓŁKA AKCYJNA/, "P.S.A."],
  [/SPÓŁKA KOMANDYTOWO-AKCYJNA/, "S.K.A."],
  [/SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ/, "sp. z o.o."],
  [/SPÓŁKA AKCYJNA/, "S.A."],
  [/SPÓŁKA KOMANDYTOWA/, "sp.k."],
  [/SPÓŁKA JAWNA/, "sp.j."],
  [/SPÓŁKA PARTNERSKA/, "sp.p."],
];
const SMALL_WORDS = new Set(["w", "i", "z", "na", "do", "dla", "od", "pod", "nad", "przy", "im.", "ul.", "al.", "pl.", "os."]);

/** „GMINA WOŁOMIN” → „Gmina Wołomin”; krótkie skróty (TBS, YIT) zostają wielkimi literami. */
function tidy(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((word, i) => {
      const lower = word.toLocaleLowerCase("pl");
      if (SMALL_WORDS.has(lower) && (i > 0 || lower.endsWith("."))) return lower;
      const letters = word.replace(/[^\p{L}]/gu, "");
      if (letters.length > 0 && letters.length <= 3 && word === word.toLocaleUpperCase("pl") && !SMALL_WORDS.has(lower)) return word;
      return lower.replace(/(^|[-("„])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toLocaleUpperCase("pl"));
    })
    .join(" ");
}

/** Nazwa z rejestru z formą prawną jako skrótem: „ORLEN SPÓŁKA AKCYJNA” → „Orlen S.A.”. */
export function tidyCompanyName(raw: string): string {
  const upper = raw.toLocaleUpperCase("pl");
  for (const [re, abbr] of LEGAL_FORMS) {
    if (re.test(upper)) {
      const rest = raw.replace(new RegExp(re.source, "i"), " ").replace(/\s+/g, " ").trim();
      return `${tidy(rest)} ${abbr}`.trim();
    }
  }
  return tidy(raw);
}

/** Typ organizacji tylko wtedy, gdy wynika wprost z oficjalnej nazwy. */
export function orgTypeFromName(name: string): OrgType | null {
  const n = name.toLocaleUpperCase("pl");
  if (/TOWARZYSTWO BUDOWNICTWA SPOŁECZNEGO|\bTBS\b/.test(n)) return "TBS";
  if (/SPOŁECZN\p{L}* INICJATYW\p{L}* MIESZKANIOW|\bSIM\b/u.test(n)) return "SIM";
  if (/^GMINA\b/.test(n)) return "GMINA";
  if (/^MIASTO\b/.test(n)) return "MIASTO";
  if (/UNIWERSYTET|POLITECHNIKA|AKADEMIA|UCZELNIA|SZKOŁA WYŻSZA/.test(n)) return "UCZELNIA";
  if (/\bSZKOŁA|LICEUM|PRZEDSZKOLE|ZESPÓŁ SZKÓŁ/.test(n)) return "SZKOLA";
  if (/MUZEUM|TEATR|BIBLIOTEKA|FILHARMONIA|\bOPERA\b|(CENTRUM|DOM|OŚRODEK) KULTURY|GALERIA SZTUKI/.test(n)) return "INSTYTUCJA_KULTURY";
  return null;
}

function website(raw: string | undefined): string | null {
  const v = raw?.trim().toLowerCase();
  if (!v) return null;
  return /^https?:\/\//.test(v) ? v : `https://${v}`;
}

// ── Zapytania ────────────────────────────────────────────────────────────────

async function getJson(url: string): Promise<{ status: number; body: unknown }> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch {
    throw new RegistryError(502, "Rejestr nie odpowiada — spróbuj za chwilę albo wpisz dane ręcznie.");
  }
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

type WlSubject = { name?: string; nip?: string; regon?: string; krs?: string | null; statusVat?: string; workingAddress?: string | null; residenceAddress?: string | null };

async function fromVatList(nip: string): Promise<WlSubject | null> {
  const date = new Date().toISOString().slice(0, 10);
  const { status, body } = await getJson(`${WL_URL}/${nip}?date=${date}`);
  const b = body as { result?: { subject?: WlSubject | null }; message?: string; code?: string } | null;
  if (status === 200) return b?.result?.subject ?? null;
  if (status === 429 || /limit/i.test(b?.message ?? "")) {
    throw new RegistryError(429, "Wykaz podatników VAT: wyczerpany dzienny limit zapytań — spróbuj jutro albo wpisz dane ręcznie.");
  }
  if (status === 400) return null;
  throw new RegistryError(502, `Wykaz podatników VAT nie odpowiada poprawnie (${status}) — spróbuj za chwilę.`);
}

type KrsAddress = { ulica?: string; nrDomu?: string; nrLokalu?: string; miejscowosc?: string; kodPocztowy?: string };
type KrsDzial1 = {
  danePodmiotu?: { nazwa?: string; formaPrawna?: string };
  siedzibaIAdres?: { siedziba?: { wojewodztwo?: string; miejscowosc?: string }; adres?: KrsAddress; adresStronyInternetowej?: string };
};

async function fromKrs(krs: string): Promise<KrsDzial1 | null> {
  for (const register of ["P", "S"]) {
    const { status, body } = await getJson(`${KRS_URL}/${krs}?rejestr=${register}&format=json`);
    if (status === 200) return (body as { odpis?: { dane?: { dzial1?: KrsDzial1 } } } | null)?.odpis?.dane?.dzial1 ?? null;
    if (status !== 404) return null; // KRS niedostępny — zostają dane z wykazu VAT
  }
  return null;
}

function krsAddress(a: KrsAddress | undefined): string | null {
  if (!a?.miejscowosc) return null;
  const street = [a.ulica, a.nrDomu && (a.nrLokalu ? `${a.nrDomu}/${a.nrLokalu}` : a.nrDomu)].filter(Boolean).join(" ");
  const town = [a.kodPocztowy, a.miejscowosc].filter(Boolean).join(" ");
  return tidy([street, town].filter(Boolean).join(", "));
}

const cache = new Map<string, { at: number; data: RegistryCompany }>();

export async function lookupNip(nip: string): Promise<RegistryCompany> {
  const hit = cache.get(nip);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;

  const vat = await fromVatList(nip);
  if (!vat?.name) {
    throw new RegistryError(
      404,
      "Nie ma firmy o tym NIP w wykazie podatników VAT. Jeśli to podmiot spoza wykazu (np. fundacja bez VAT), wpisz dane ręcznie.",
    );
  }
  const krs = vat.krs ? await fromKrs(vat.krs) : null;
  const vatAddress = vat.workingAddress || vat.residenceAddress || null;
  const officialName = krs?.danePodmiotu?.nazwa || vat.name;
  const orgType = orgTypeFromName(officialName);
  const data: RegistryCompany = {
    nip,
    name: tidyCompanyName(officialName),
    legalForm: krs?.danePodmiotu?.formaPrawna ? krs.danePodmiotu.formaPrawna.toLocaleLowerCase("pl") : null,
    regon: vat.regon || null,
    krs: vat.krs || null,
    address: krsAddress(krs?.siedzibaIAdres?.adres) ?? (vatAddress ? tidy(vatAddress) : null),
    city: krs?.siedzibaIAdres?.siedziba?.miejscowosc
      ? tidy(krs.siedzibaIAdres.siedziba.miejscowosc)
      : vatAddress
        ? (/\d{2}-\d{3}\s+(.+)$/.exec(tidy(vatAddress))?.[1] ?? null)
        : null,
    region: krs?.siedzibaIAdres?.siedziba?.wojewodztwo ? krs.siedzibaIAdres.siedziba.wojewodztwo.toLocaleLowerCase("pl") : null,
    website: website(krs?.siedzibaIAdres?.adresStronyInternetowej),
    vatStatus: vat.statusVat || null,
    orgType,
    segment: orgType ? ORG_TYPE_SEGMENT[orgType] : null,
    source: krs ? "KRS" : "VAT",
  };
  if (cache.size > 500) cache.clear();
  cache.set(nip, { at: Date.now(), data });
  return data;
}
