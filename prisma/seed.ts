import "dotenv/config";
import bcrypt from "bcryptjs";
// Wspólny klient — konfiguracja SSL dla zdalnych baz w jednym miejscu.
import { prisma } from "../src/lib/prisma";
import { addDays, dateOnlyUtc, dayKey, fromDateTimeInput } from "../src/lib/format";
import { emailHash } from "../src/server/services/suppressionHash";

/**
 * Dane demonstracyjne IP CRM. Wszystkie firmy, osoby i kwoty są FIKCYJNE.
 * Daty liczone względem dnia uruchomienia — pulpit i rytm tygodniowy zawsze
 * mają świeże dane („pilotaż" ostatnich ~10 tygodni).
 *
 * Seed czyści bazę. Na produkcji odmawia pracy, chyba że ustawisz ALLOW_DEMO_SEED=1.
 */

if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "1") {
  console.error("Seed czyści bazę i wsypuje dane demo — na produkcji wymaga ALLOW_DEMO_SEED=1.");
  process.exit(1);
}

const NOW = new Date();
const PASSWORD = "demo-ip-2027";

// ── Pomocnicze: daty względem dziś (d < 0 = przeszłość), czas warszawski ──
const key = (d: number) => dayKey(addDays(NOW, d));
const D = (d: number) => dateOnlyUtc(key(d));
const T = (d: number, hhmm: string) => fromDateTimeInput(`${key(d)}T${hhmm}`);
const isWeekend = (d: number) => {
  const w = new Date(`${key(d)}T12:00:00Z`).getUTCDay();
  return w === 0 || w === 6;
};
/** Najbliższy dzień roboczy wstecz (dla przeszłości) albo w przód (dla przyszłości). */
const wd = (d: number) => {
  let x = d;
  const step = d > 0 ? 1 : -1;
  while (isWeekend(x)) x += step;
  return x;
};
/** Poniedziałek bieżącego tygodnia jako przesunięcie w dniach (≤ 0). */
const mondayOffset = (() => {
  for (let i = 0; i > -7; i--) if (new Date(`${key(i)}T12:00:00Z`).getUTCDay() === 1) return i;
  return 0;
})();

// Deterministyczny generator — te same dane przy każdym uruchomieniu.
let seed = 2027;
const rnd = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];
const between = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

const FIRST_F = ["Agnieszka", "Beata", "Celina", "Dorota", "Elżbieta", "Izabela", "Justyna", "Kinga", "Magdalena", "Olga", "Patrycja", "Renata", "Tamara", "Zofia", "Marta", "Ewelina"];
const FIRST_M = ["Bartosz", "Cezary", "Dawid", "Emil", "Filip", "Hubert", "Jakub", "Łukasz", "Mikołaj", "Norbert", "Paweł", "Rafał", "Sebastian", "Wojciech", "Adrian", "Grzegorz"];
const LAST = ["Adamczyk", "Borowski", "Cieślak", "Dąbrowski", "Frączek", "Górski", "Jabłoński", "Kaczmarek", "Laskowski", "Michalak", "Nowicki", "Ostrowski", "Pawlak", "Rutkowski", "Szymański", "Tomczak", "Wasilewski", "Zawadzki", "Kowalczyk", "Leśniak", "Bednarz", "Sikora", "Wilk", "Krawczyk", "Baran", "Mazur", "Wróblewski", "Kubiak", "Sobczak", "Czarnecki"];
const feminine = (last: string) => last.replace(/ski$/, "ska").replace(/cki$/, "cka").replace(/dzki$/, "dzka");
const personName = () => {
  const female = rnd() < 0.5;
  const last = pick(LAST);
  return female ? `${pick(FIRST_F)} ${feminine(last)}` : `${pick(FIRST_M)} ${last}`;
};
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z]+/g, ".")
    .replace(/^\.|\.$/g, "");

/** Karta go/no-go: sześć ocen 0–3 w kolejności kryteriów. */
const gate = (s: [number, number, number, number, number, number]) => ({
  dopasowanie: s[0],
  honorarium: s[1],
  szansa: s[2],
  zespol: s[3],
  referencje: s[4],
  ryzyko: s[5],
});

async function wipe() {
  // Finanse: budżety (projekty, zespół, koszty i wykonanie usuwają się kaskadowo) i powiązanie z Dyskiem.
  // Dane demo nie zawierają budżetu — prawdziwy wczytuje się importem, nigdy z seeda.
  await prisma.financeBudget.deleteMany();
  await prisma.financeDriveSource.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.loginAttempt.deleteMany();
  await prisma.privacyRequest.deleteMany();
  await prisma.suppression.deleteMany();
  await prisma.kpiTarget.deleteMany();
  await prisma.salesTimeEntry.deleteMany();
  await prisma.stageChange.deleteMany();
  await prisma.goNoGoCard.deleteMany();
  await prisma.activity.deleteMany();
  await prisma.outreachSequence.deleteMany();
  await prisma.opportunity.deleteMany();
  await prisma.handover.deleteMany();
  await prisma.publication.deleteMany();
  await prisma.newsletterIssue.deleteMany();
  await prisma.event.deleteMany();
  await prisma.contact.deleteMany();
  await prisma.referralPartner.deleteMany();
  await prisma.client.deleteMany();
  await prisma.user.deleteMany();
}

async function main() {
  await wipe();
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  // ── Zespół (fikcyjny) ──────────────────────────────────────────────────────
  const mkUser = (email: string, fullName: string, role: string, position: string) =>
    prisma.user.create({ data: { email, fullName, role, position, passwordHash } });
  const admin = await mkUser("admin@ip.local", "Administrator CRM", "ADMIN", "Administrator systemu");
  const partner = await mkUser("wspolnik@ip.local", "Marek Zieliński", "PARTNER", "Wspólnik ds. komercji");
  const coo = await mkUser("coo@ip.local", "Anna Wróbel", "COO", "COO — koordynacja procesu");
  const arch1 = await mkUser("architekt@ip.local", "Piotr Sadowski", "ARCHITEKT", "Szef zespołu projektowego");
  const arch2 = await mkUser("kierownik@ip.local", "Karolina Nowak", "ARCHITEKT", "Kierowniczka projektu");

  // ── Klienci w czterech segmentach (nazwy fikcyjne) ────────────────────────
  type C = { name: string; segment: string; orgType: string; city: string; region: string; list?: boolean; inv?: number; status?: string };
  const DEV: C[] = [
    "Lumena Development", "Nowy Kwartał Inwestycje", "Verso Habitat", "Modrzew Development", "Arkada Residence",
    "Dom nad Wartą Inwestycje", "Brzozowy Dom", "Osiedla Kasztelańskie", "Cegielnia Park", "Zielona Oś Development",
    "Kamienica Plus", "Horyzont Mieszkania", "Grafit Development", "Przystań Inwestycje", "Lipowy Gaj",
    "Altana Development", "Modular Living", "Ostoja Inwestycje", "Kwadrat Mieszkania", "Fabryczna 7 Development",
    "Arkusz Development", "Sadowa Inwestycje",
  ].map((name, i) => ({
    name,
    segment: "C",
    orgType: "DEWELOPER",
    city: ["Warszawa", "Łódź", "Gdańsk", "Gdynia", "Pruszków"][i % 5],
    region: ["mazowieckie", "łódzkie", "pomorskie", "pomorskie", "mazowieckie"][i % 5],
    list: true,
    inv: 1 + (i % 5),
  }));
  const SIM: C[] = [
    ["SIM Mazowsze Północ", "SIM"], ["SIM Pomorze Zachód", "SIM"], ["TBS Wisła Południe", "TBS"], ["TBS Lipowo", "TBS"],
    ["SIM Kujawy Centrum", "SIM"], ["Spółdzielnia Mieszkaniowa Jutrzenka", "SPOLKA_MIESZKANIOWA"], ["SIM Dolina Bugu", "SIM"],
    ["TBS Nowe Brzegi", "TBS"], ["SIM Łódzkie Śródmieście", "SIM"], ["Miejska Spółka Mieszkaniowa Brzozów", "SPOLKA_MIESZKANIOWA"],
    ["SIM Trójmiasto Zachód", "SIM"],
  ].map(([name, orgType], i) => ({
    name,
    segment: "B",
    orgType,
    city: ["Warszawa", "Gdańsk", "Łódź", "Lipowo", "Toruń"][i % 5],
    region: ["mazowieckie", "pomorskie", "łódzkie", "mazowieckie", "pomorskie"][i % 5],
    list: true,
  }));
  const PUB: C[] = [
    { name: "Miasto Nowe Brzegi", segment: "A", orgType: "MIASTO", city: "Nowe Brzegi", region: "mazowieckie" },
    { name: "Gmina Lipowo", segment: "A", orgType: "GMINA", city: "Lipowo", region: "mazowieckie" },
    { name: "Gmina Brzozów", segment: "A", orgType: "GMINA", city: "Brzozów", region: "łódzkie" },
    { name: "Zarząd Inwestycji Miejskich Nowe Brzegi", segment: "A", orgType: "INSTYTUCJA", city: "Nowe Brzegi", region: "mazowieckie" },
    { name: "Centrum Kultury Lipowo", segment: "A", orgType: "INSTYTUCJA_KULTURY", city: "Lipowo", region: "mazowieckie" },
    { name: "Zespół Szkół nr 2 w Brzozowie", segment: "A", orgType: "SZKOLA", city: "Brzozów", region: "łódzkie" },
  ];
  const CORP: C[] = [
    { name: "Fundacja Kultury Miejskiej", segment: "D", orgType: "INSTYTUCJA", city: "Warszawa", region: "mazowieckie" },
    { name: "Akademia Techniczno-Artystyczna w Brzozowie", segment: "D", orgType: "UCZELNIA", city: "Brzozów", region: "łódzkie" },
    { name: "Logis Biura sp. z o.o.", segment: "D", orgType: "FIRMA", city: "Gdańsk", region: "pomorskie" },
    { name: "Instytut Badań Przestrzeni", segment: "D", orgType: "INSTYTUCJA", city: "Łódź", region: "łódzkie" },
  ];

  const clients: Record<string, { id: string; segment: string; list: boolean }> = {};
  for (const c of [...DEV, ...SIM, ...PUB, ...CORP]) {
    const row = await prisma.client.create({
      data: {
        name: c.name,
        segment: c.segment,
        orgType: c.orgType,
        status: c.status ?? (c.segment === "A" ? "KLIENT" : "CEL"),
        onTargetList: !!c.list,
        city: c.city,
        region: c.region,
        investmentsPerYear: c.inv ?? null,
        ownerId: c.segment === "A" ? coo.id : partner.id,
        website: `${slug(c.name).replace(/\./g, "-")}.example`,
      },
    });
    clients[c.name] = { id: row.id, segment: c.segment, list: !!c.list };
  }
  const cl = (name: string) => clients[name].id;

  // ── Osoby kontaktowe ───────────────────────────────────────────────────────
  const POS = {
    DECYDENT: ["Prezes zarządu", "Członek zarządu", "Dyrektor ds. inwestycji", "Właściciel"],
    PRZYGOTOWANIE_INWESTYCJI: ["Kierownik przygotowania inwestycji", "Project manager", "Dyrektor techniczny"],
    WPLYWOWY: ["Kierownik sprzedaży", "Dyrektor finansowy", "Główny specjalista ds. rozwoju"],
    PUBLIC_DEC: ["Zastępca burmistrza", "Dyrektor", "Naczelnik Wydziału Inwestycji"],
  };
  const contactsByClient: Record<string, string[]> = {};
  const spareContacts: { id: string; clientName: string }[] = [];
  const mkContact = async (clientName: string, decisionRole: string, position: string, extra: Record<string, unknown> = {}) => {
    const fullName = personName();
    const domain = `${slug(clientName).replace(/\./g, "-")}.example`;
    const row = await prisma.contact.create({
      data: {
        clientId: cl(clientName),
        fullName,
        position,
        decisionRole,
        email: `${slug(fullName)}@${domain}`,
        phone: `+48 600 ${between(100, 999)} ${between(100, 999)}`,
        linkedinUrl: `https://www.linkedin.com/in/${slug(fullName).replace(/\./g, "-")}-demo`,
        ...extra,
      },
    });
    (contactsByClient[clientName] ??= []).push(row.id);
    return row.id;
  };

  for (const c of [...DEV, ...SIM]) {
    // Na liście docelowej: decydent i osoba od przygotowania inwestycji (kilku klientom brakuje drugiej).
    await mkContact(c.name, "DECYDENT", pick(POS.DECYDENT), { isPrimary: true });
    if (rnd() > 0.18) await mkContact(c.name, "PRZYGOTOWANIE_INWESTYCJI", pick(POS.PRZYGOTOWANIE_INWESTYCJI));
    for (let i = 0; i < 5; i++) {
      const id = await mkContact(c.name, pick(["WPLYWOWY", "PRZYGOTOWANIE_INWESTYCJI", "INNY"]), pick(POS.WPLYWOWY));
      spareContacts.push({ id, clientName: c.name });
    }
  }
  for (const c of [...PUB, ...CORP]) {
    await mkContact(c.name, "DECYDENT", c.segment === "A" ? pick(POS.PUBLIC_DEC) : pick(POS.DECYDENT), { isPrimary: true });
    await mkContact(c.name, "PRZYGOTOWANIE_INWESTYCJI", pick(POS.PRZYGOTOWANIE_INWESTYCJI));
  }
  const primary = (name: string) => contactsByClient[name][0];

  // Newsletter: subskrybenci wyłącznie ze zgodą (data zgody obowiązkowa).
  const allContacts = await prisma.contact.findMany({ select: { id: true }, orderBy: { createdAt: "asc" } });
  const consentSources = ["KONFERENCJA", "KONFERENCJA", "KLIENT", "PORADNIK", "OUTREACH", "INNE"];
  for (const [i, c] of allContacts.entries()) {
    if (i % 4 !== 1) continue;
    await prisma.contact.update({
      where: { id: c.id },
      data: { newsletter: "ZAPISANY", newsletterConsentAt: T(-between(10, 300), "09:00"), newsletterConsentSource: pick(consentSources) },
    });
  }

  // ── Partnerzy polecający ───────────────────────────────────────────────────
  const PARTNERS: [string, string, string][] = [
    ["Biuro Konstrukcyjne Statyka", "BRANZYSTA", "Konstruktor"],
    ["Kancelaria Nieruchomości Lex Terra", "KANCELARIA", ""],
    ["Pracownia Zieleni Ogród Miejski", "BRANZYSTA", "Architekt krajobrazu"],
    ["Wyceny i Analizy Rynku", "RZECZOZNAWCA", ""],
    ["Fundament Generalny Wykonawca", "GENERALNY_WYKONAWCA", ""],
    ["Instalacje Plus Projekt", "BRANZYSTA", "Projektant instalacji"],
    ["Doradztwo Inwestycyjne Kompas", "INNY", "Doradca inwestorów"],
    ["Kancelaria Prawa Budowlanego Ratio", "KANCELARIA", ""],
    ["Geodezja i Mapy Precyzja", "BRANZYSTA", "Geodeta"],
  ];
  const partners: string[] = [];
  for (const [company, type, note] of PARTNERS) {
    const p = await prisma.referralPartner.create({
      data: { fullName: personName(), company, type, ownerId: partner.id, notes: note || null, email: `kontakt@${slug(company).replace(/\./g, "-")}.example` },
    });
    partners.push(p.id);
  }

  // ── Wydarzenia ─────────────────────────────────────────────────────────────
  const ev1 = await prisma.event.create({
    data: {
      name: "Forum Mieszkalnictwa Społecznego",
      organizer: "Organizator branżowy (demo)",
      city: "Warszawa",
      startDate: D(wd(-51)),
      endDate: D(wd(-51) + 1),
      segments: ["A", "B"],
      status: "ODBYTE",
      hasTalk: true,
      talkTitle: "Mieszkania czynszowe w tkance śródmiejskiej",
      meetingsPlanned: 4,
      followUpDoneAt: T(wd(-51) + 2, "16:00"),
    },
  });
  const ev2 = await prisma.event.create({
    data: {
      name: "Targi Inwestycji Miejskich",
      organizer: "Organizator targów (demo)",
      city: "Łódź",
      startDate: D(wd(-13)),
      endDate: D(wd(-13)),
      segments: ["A", "C"],
      status: "ODBYTE",
      hasTalk: false,
      meetingsPlanned: 2,
      notes: "Bez wystąpienia — w przyszłym roku tylko z panelem.",
    },
  });
  await prisma.event.createMany({
    data: [
      { name: "Kongres Rewitalizacji Miast 2027", city: "Gdańsk", startDate: D(wd(110)), endDate: D(wd(110) + 1), segments: ["A", "B"], status: "POTWIERDZONE", hasTalk: true, talkTitle: "Rewitalizacja bez wypierania mieszkańców", meetingsPlanned: 2 },
      { name: "Forum Deweloperów Regionalnych", city: "Warszawa", startDate: D(wd(145)), segments: ["C"], status: "PLANOWANE" },
      { name: "Konferencja Polityki Mieszkaniowej", city: "Łódź", startDate: D(wd(200)), segments: ["B"], status: "PLANOWANE" },
    ],
  });

  // ── Szanse: obie ścieżki, karty go/no-go, historia etapów ──────────────────
  type Opp = {
    title: string;
    client: string;
    path: "RELACYJNA" | "FORMALNA";
    source: string;
    history: [string, number][]; // [etap, dzień]
    gate?: { s: [number, number, number, number, number, number]; day: number; board?: "GO" | "NO_GO"; notes?: string };
    value?: number | null;
    budget?: number;
    teamLead?: string;
    partnerIdx?: number;
    eventId?: string;
    thanked?: number;
    feedback?: number;
    win?: string[];
    loss?: string[];
    note?: string;
    projectType?: string;
    location?: string;
    plotArea?: number;
    needs?: string;
    procedure?: string;
    announcementSource?: string;
    deadline?: number;
    conditions?: string;
    contract?: boolean;
    sourceDetail?: string;
  };

  const OPPS: Opp[] = [
    {
      title: "Osiedle przy Parku Lipowym — 120 mieszkań",
      client: "Lumena Development",
      path: "RELACYJNA",
      source: "LINKEDIN_OUTREACH",
      history: [["LEAD", -46], ["ROZMOWA", -40], ["GO_NO_GO", -33], ["ANALIZA_CHLONNOSCI", -32]],
      gate: { s: [3, 2, 2, 3, 2, 2], day: -33, notes: "Typologia i skala zgodne z naszym portfolio, inwestor zna Nowa Pragę." },
      value: 480_000,
      budget: 42_000_000,
      teamLead: arch1.id,
      projectType: "MIESZKANIOWY",
      location: "Pruszków, działka przy parku",
      plotArea: 8400,
      needs: "Program: 120 mieszkań, usługi w parterze. Decyzja o zakupie działki zależy od analizy chłonności.",
      sourceDetail: "Sekwencja LinkedIn — dyrektor ds. inwestycji",
    },
    {
      title: "Budynek czynszowy — 80 lokali",
      client: "SIM Mazowsze Północ",
      path: "RELACYJNA",
      source: "KONFERENCJE",
      eventId: ev1.id,
      history: [["LEAD", -50], ["ROZMOWA", -30], ["GO_NO_GO", -6]],
      gate: { s: [3, 1, 2, 1, 2, 1], day: -6, notes: "Honorarium niskie wobec zakresu; termin koliduje z konkursem w Nowych Brzegach." },
      value: 310_000,
      teamLead: arch2.id,
      projectType: "MIESZKANIOWY",
      location: "Nowe Brzegi",
      needs: "Finansowanie BGK, wniosek w Q2. Potrzebna koncepcja do programu funkcjonalno-użytkowego.",
    },
    {
      title: "Kwartał Nadrzeczny — etap II",
      client: "Nowy Kwartał Inwestycje",
      path: "RELACYJNA",
      source: "REKOMENDACJE",
      partnerIdx: 0,
      history: [["LEAD", -9], ["ROZMOWA", -4]],
      value: null,
      projectType: "MIESZKANIOWY",
      location: "Łódź, Widzew",
      sourceDetail: "Polecenie konstruktora po wspólnym projekcie",
    },
    {
      title: "Plomba ul. Ogrodowa — 24 mieszkania",
      client: "Kamienica Plus",
      path: "RELACYJNA",
      source: "LINKEDIN_PUBLIKACJE",
      history: [["LEAD", -3]],
      projectType: "MIESZKANIOWY",
      sourceDetail: "Komentarz pod postem o plombach w zabudowie śródmiejskiej",
    },
    {
      title: "Rewitalizacja kamienic przy rynku",
      client: "TBS Wisła Południe",
      path: "RELACYJNA",
      source: "NEWSLETTER",
      history: [["LEAD", -80], ["ROZMOWA", -70], ["GO_NO_GO", -62], ["ANALIZA_CHLONNOSCI", -60], ["OFERTA_NEGOCJACJE", -18]],
      gate: { s: [3, 2, 2, 2, 2, 2], day: -62 },
      value: 560_000,
      budget: 38_000_000,
      teamLead: arch1.id,
      projectType: "REWITALIZACJA",
      location: "Łódź, śródmieście",
      needs: "Trzy kamienice, uzgodnienia z konserwatorem, etapowanie robót bez wykwaterowania.",
    },
    {
      title: "Domy szeregowe — 36 segmentów",
      client: "Verso Habitat",
      path: "RELACYJNA",
      source: "REKOMENDACJE",
      partnerIdx: 1,
      history: [["LEAD", -150], ["ROZMOWA", -140], ["GO_NO_GO", -128], ["ANALIZA_CHLONNOSCI", -125], ["OFERTA_NEGOCJACJE", -80], ["UMOWA", -40]],
      gate: { s: [3, 3, 3, 2, 2, 2], day: -128 },
      value: 390_000,
      teamLead: arch2.id,
      thanked: -38,
      feedback: -37,
      win: ["REKOMENDACJA", "ANALIZA_CHLONNOSCI", "TERMIN"],
      contract: true,
      projectType: "MIESZKANIOWY",
    },
    {
      title: "Osiedle 60 lokali przy lesie",
      client: "Modrzew Development",
      path: "RELACYJNA",
      source: "LINKEDIN_OUTREACH",
      history: [["LEAD", -110], ["ROZMOWA", -100], ["GO_NO_GO", -92], ["ANALIZA_CHLONNOSCI", -90], ["OFERTA_NEGOCJACJE", -60], ["PRZEGRANA", -25]],
      gate: { s: [2, 2, 2, 2, 2, 2], day: -92 },
      value: 340_000,
      loss: ["CENA", "KONKURENCJA"],
      note: "Inwestor wybrał tańsze biuro z regionu. Wniosek: analiza chłonności przekonała, oferta za mało etapowana.",
      projectType: "MIESZKANIOWY",
    },
    {
      title: "Adaptacja hali na centrum kultury",
      client: "Fundacja Kultury Miejskiej",
      path: "RELACYJNA",
      source: "KONFERENCJE",
      eventId: ev1.id,
      history: [["LEAD", -48], ["ROZMOWA", -35], ["GO_NO_GO", -28], ["REZYGNACJA", -27]],
      gate: { s: [1, 0, 1, 2, 2, 0], day: -28 },
      note: "Karta 6 pkt: brak finansowania i ryzykowne warunki umowy. Wracamy, gdy fundacja dostanie grant.",
      loss: ["BRAK_FINANSOWANIA"],
      projectType: "UZYTECZNOSC_PUBLICZNA",
    },
    {
      title: "Budynek 40 lokali — rozmowa z outreachu",
      client: "Arkada Residence",
      path: "RELACYJNA",
      source: "LINKEDIN_OUTREACH",
      history: [["LEAD", -12], ["ROZMOWA", -7]],
      projectType: "MIESZKANIOWY",
      sourceDetail: "Sekwencja LinkedIn — propozycja analizy chłonności",
    },
    {
      title: "Trzy budynki czynszowe",
      client: "SIM Pomorze Zachód",
      path: "RELACYJNA",
      source: "KONFERENCJE",
      eventId: ev1.id,
      history: [["LEAD", -45]],
      projectType: "MIESZKANIOWY",
    },
    {
      title: "Przebudowa biurowca na kampus",
      client: "Logis Biura sp. z o.o.",
      path: "RELACYJNA",
      source: "INNE",
      history: [["LEAD", -30], ["ROZMOWA", -21]],
      value: 220_000,
      projectType: "BIUROWY_KOMERCYJNY",
    },
    {
      title: "Analiza chłonności działki nad rzeką",
      client: "Dom nad Wartą Inwestycje",
      path: "RELACYJNA",
      source: "REKOMENDACJE",
      partnerIdx: 2,
      history: [["LEAD", -26], ["ROZMOWA", -20], ["GO_NO_GO", -14], ["ANALIZA_CHLONNOSCI", -13]],
      gate: { s: [2, 2, 2, 2, 2, 2], day: -14 },
      value: null,
      thanked: -24,
      teamLead: arch1.id,
      projectType: "MIESZKANIOWY",
    },
    {
      title: "Budynek 48 lokali dla SIM",
      client: "SIM Kujawy Centrum",
      path: "RELACYJNA",
      source: "KONFERENCJE",
      history: [["LEAD", -230], ["ROZMOWA", -215], ["GO_NO_GO", -200], ["ANALIZA_CHLONNOSCI", -198], ["OFERTA_NEGOCJACJE", -150], ["UMOWA", -95]],
      gate: { s: [3, 2, 3, 2, 3, 2], day: -200 },
      value: 420_000,
      win: ["PORTFOLIO_REFERENCJE", "ZNAJOMOSC_KONTEKSTU"],
      contract: true,
      projectType: "MIESZKANIOWY",
    },
    // ── ścieżka formalna ──
    {
      title: "Konkurs SARP — szkoła podstawowa",
      client: "Gmina Brzozów",
      path: "FORMALNA",
      source: "KONKURSY_PRZETARGI",
      history: [["MONITORING", -1]],
      procedure: "KONKURS",
      announcementSource: "SARP",
      deadline: 48,
      projectType: "UZYTECZNOSC_PUBLICZNA",
    },
    {
      title: "Przetarg — przebudowa ratusza",
      client: "Gmina Lipowo",
      path: "FORMALNA",
      source: "KONKURSY_PRZETARGI",
      history: [["MONITORING", -5], ["ANALIZA_WARUNKOW", -4]],
      procedure: "PRZETARG",
      announcementSource: "BZP",
      deadline: 21,
      teamLead: arch2.id,
      conditions: "Kryteria: cena 60%, doświadczenie 40%. Wymagany obiekt zabytkowy w referencjach.",
      projectType: "UZYTECZNOSC_PUBLICZNA",
    },
    {
      title: "Konkurs — Centrum Usług Społecznych",
      client: "Miasto Nowe Brzegi",
      path: "FORMALNA",
      source: "KONKURSY_PRZETARGI",
      history: [["MONITORING", -30], ["ANALIZA_WARUNKOW", -29], ["GO_NO_GO", -28], ["OFERTA_KONKURS", -27]],
      gate: { s: [3, 2, 2, 2, 3, 2], day: -28 },
      value: 650_000,
      procedure: "KONKURS",
      announcementSource: "SARP",
      deadline: 12,
      teamLead: arch1.id,
      projectType: "UZYTECZNOSC_PUBLICZNA",
    },
    {
      title: "Przetarg — termomodernizacja przedszkola",
      client: "Zarząd Inwestycji Miejskich Nowe Brzegi",
      path: "FORMALNA",
      source: "KONKURSY_PRZETARGI",
      history: [["MONITORING", -10], ["ANALIZA_WARUNKOW", -10], ["GO_NO_GO", -9]],
      gate: { s: [1, 0, 1, 2, 0, 2], day: -9, notes: "Kryterium ceny 100%, mały zakres architektoniczny." },
      procedure: "PRZETARG",
      announcementSource: "BZP",
      deadline: 9,
      projectType: "UZYTECZNOSC_PUBLICZNA",
    },
    {
      title: "Konkurs — mieszkania komunalne",
      client: "TBS Lipowo",
      path: "FORMALNA",
      source: "KONKURSY_PRZETARGI",
      history: [["MONITORING", -62], ["ANALIZA_WARUNKOW", -60], ["GO_NO_GO", -55], ["OFERTA_KONKURS", -54], ["WYNIK", -8]],
      gate: { s: [3, 2, 2, 2, 2, 2], day: -55 },
      value: 520_000,
      procedure: "KONKURS",
      announcementSource: "SARP",
      deadline: -8,
      teamLead: arch2.id,
      projectType: "MIESZKANIOWY",
    },
    {
      title: "Przetarg — filia biblioteki",
      client: "Centrum Kultury Lipowo",
      path: "FORMALNA",
      source: "KONKURSY_PRZETARGI",
      history: [["MONITORING", -75], ["ANALIZA_WARUNKOW", -74], ["GO_NO_GO", -73], ["OFERTA_KONKURS", -72], ["WYNIK", -40], ["PRZEGRANA", -20]],
      gate: { s: [2, 2, 2, 2, 2, 2], day: -73 },
      value: 280_000,
      loss: ["KRYTERIA_CENOWE"],
      note: "Wygrała najniższa cena. Przy kryterium ceny > 60% — karta powinna dawać mniej punktów za szansę.",
      procedure: "PRZETARG",
      announcementSource: "BZP",
      deadline: -45,
      projectType: "UZYTECZNOSC_PUBLICZNA",
    },
  ];

  const oppIds: Record<string, string> = {};
  for (const o of OPPS) {
    const last = o.history[o.history.length - 1];
    const terminal = ["UMOWA", "PRZEGRANA", "REZYGNACJA"].includes(last[0]);
    const created = o.history[0][1];
    const row = await prisma.opportunity.create({
      data: {
        title: o.title,
        clientId: cl(o.client),
        contactId: primary(o.client),
        path: o.path,
        stage: last[0],
        source: o.source,
        sourceDetail: o.sourceDetail ?? null,
        referralPartnerId: o.partnerIdx !== undefined ? partners[o.partnerIdx] : null,
        eventId: o.eventId ?? null,
        leadDate: D(created),
        ownerId: o.path === "FORMALNA" ? coo.id : partner.id,
        teamLeadId: o.teamLead ?? null,
        projectType: o.projectType ?? null,
        location: o.location ?? null,
        plotArea: o.plotArea ?? null,
        needs: o.needs ?? null,
        value: o.value === undefined ? null : o.value,
        investorBudget: o.budget ?? null,
        expectedCloseDate: terminal ? null : D(between(30, 120)),
        procedure: o.procedure ?? null,
        announcementSource: o.announcementSource ?? null,
        announcementUrl: o.announcementSource ? "https://example.org/ogloszenie-demo" : null,
        submissionDeadline: o.deadline !== undefined ? D(o.deadline) : null,
        conditions: o.conditions ?? null,
        referralThankedAt: o.thanked !== undefined ? T(o.thanked, "12:00") : null,
        referralFeedbackAt: o.feedback !== undefined ? T(o.feedback, "12:00") : null,
        winFactors: last[0] === "UMOWA" ? (o.win ?? []) : [],
        lossFactors: last[0] !== "UMOWA" && terminal ? (o.loss ?? []) : [],
        decisionNote: o.note ?? null,
        closedAt: terminal ? T(last[1], "15:00") : null,
        hasAdvance: !!o.contract,
        hasStagedPayments: !!o.contract,
        projectCardDone: !!o.contract && rnd() > 0.5,
        createdAt: T(created, "09:30"),
        stageChanges: {
          create: o.history.map(([stage, day], i) => ({
            fromStage: i === 0 ? null : o.history[i - 1][0],
            toStage: stage,
            changedAt: T(day, i === 0 ? "09:30" : "14:00"),
            changedById: o.path === "FORMALNA" ? coo.id : partner.id,
          })),
        },
        ...(o.gate
          ? {
              gate: {
                create: {
                  scores: gate(o.gate.s),
                  notes: o.gate.notes ?? null,
                  assessedAt: T(o.gate.day, "11:00"),
                  assessedById: o.path === "FORMALNA" ? coo.id : partner.id,
                  ...(o.gate.board ? { boardDecision: o.gate.board, boardDecidedAt: T(o.gate.day + 1, "10:00"), boardDecidedById: partner.id } : {}),
                },
              },
            }
          : {}),
      },
    });
    oppIds[o.title] = row.id;
  }
  const opp = (title: string) => oppIds[title];

  // ── Aktywności ─────────────────────────────────────────────────────────────
  type A = {
    kind: string;
    title: string;
    day: number;
    time?: [string, string?];
    client?: string;
    opp?: string;
    owner?: string;
    done?: boolean | number; // true = w terminie; liczba = dzień wykonania
    newContact?: boolean;
    outcome?: string;
    partnerId?: string;
    eventId?: string;
    location?: string;
  };
  const acts: A[] = [];

  // Spotkania z B i C w ostatnich 10 tygodniach (lejek: spotkania).
  const meetingClients = ["Lumena Development", "SIM Mazowsze Północ", "Nowy Kwartał Inwestycje", "TBS Wisła Południe", "Arkada Residence", "Dom nad Wartą Inwestycje", "Kamienica Plus", "Horyzont Mieszkania", "SIM Trójmiasto Zachód", "Grafit Development", "Lipowy Gaj", "SIM Dolina Bugu", "Cegielnia Park", "Przystań Inwestycje"];
  const meetingDays = [-68, -61, -55, -47, -41, -36, -31, -26, -20, -15, -11, -7, -3, -2];
  meetingDays.forEach((d, i) => {
    const client = meetingClients[i % meetingClients.length];
    acts.push({
      kind: "SPOTKANIE",
      title: `Spotkanie — ${client}`,
      day: wd(d),
      time: ["10:00", "11:30"],
      client,
      opp: OPPS.find((o) => o.client === client && o.path === "RELACYJNA" && o.history[0][1] <= d)?.title,
      done: true,
      newContact: i % 3 !== 2,
      outcome: pick(["Inwestor szuka biura do 2 inwestycji w 2027.", "Umówiona analiza chłonności.", "Prośba o portfolio mieszkaniowe.", "Decyzja po zakupie działki w Q1."]),
      location: "u klienta",
    });
  });

  // Rozmowy z nowymi kontaktami i follow-upy w ostatnich 8 tygodniach.
  for (let w = 7; w >= 0; w--) {
    const base = mondayOffset - 7 * w;
    const talks = w === 0 ? 2 : between(2, 4);
    for (let i = 0; i < talks; i++) {
      const d = base + between(0, w === 0 ? Math.max(0, -mondayOffset) : 4);
      if (d > 0) continue;
      const client = pick([...DEV, ...SIM]).name;
      acts.push({ kind: "ROZMOWA", title: `Rozmowa telefoniczna — ${client}`, day: d, time: ["15:00", "15:30"], client, done: true, newContact: true });
    }
    const fus = between(2, 4);
    for (let i = 0; i < fus; i++) {
      const d = base + between(0, 4);
      if (d > 0) continue;
      const client = pick([...DEV, ...SIM]).name;
      const r = rnd();
      acts.push({
        kind: "FOLLOW_UP",
        title: `Follow-up po rozmowie — ${client}`,
        day: d,
        client,
        done: d === 0 ? false : r < 0.82 ? true : Math.min(d + between(2, 4), 0),
      });
    }
  }

  // Najbliższe sprawy i zaległości.
  acts.push(
    { kind: "SPOTKANIE", title: "Prezentacja analizy chłonności", day: wd(3), time: ["11:00", "12:30"], client: "Lumena Development", opp: "Osiedle przy Parku Lipowym — 120 mieszkań", location: "biuro IP" },
    { kind: "SPOTKANIE", title: "Rozmowa wstępna: potrzeby, działka, terminy", day: wd(5), time: ["10:00", "11:00"], client: "Nowy Kwartał Inwestycje", opp: "Kwartał Nadrzeczny — etap II", newContact: true },
    { kind: "SPOTKANIE", title: "Negocjacje: zakres i płatności etapowe", day: wd(6), time: ["13:00", "14:30"], client: "TBS Wisła Południe", opp: "Rewitalizacja kamienic przy rynku" },
    { kind: "FOLLOW_UP", title: "Wysłać portfolio mieszkaniowe", day: wd(-3), client: "Arkada Residence", opp: "Budynek 40 lokali — rozmowa z outreachu", done: false },
    { kind: "FOLLOW_UP", title: "Zapytać o termin decyzji zarządu SIM", day: wd(2), client: "SIM Mazowsze Północ", opp: "Budynek czynszowy — 80 lokali" },
    { kind: "ZADANIE", title: "Przygotować analizę chłonności — warianty A/B", day: wd(8), client: "Dom nad Wartą Inwestycje", opp: "Analiza chłonności działki nad rzeką", owner: arch1.id },
    { kind: "ZADANIE", title: "Praca konkursowa: plansze i model", day: wd(10), client: "Miasto Nowe Brzegi", opp: "Konkurs — Centrum Usług Społecznych", owner: arch1.id },
    { kind: "FOLLOW_UP", title: "Sprawdzić wyniki konkursu", day: wd(1), client: "TBS Lipowo", opp: "Konkurs — mieszkania komunalne", owner: coo.id },
    { kind: "ZADANIE", title: "Analiza regulaminu i kryteriów", day: wd(1), client: "Gmina Brzozów", opp: "Konkurs SARP — szkoła podstawowa", owner: coo.id },
    { kind: "ZADANIE", title: "Analiza warunków przetargu", day: wd(-2), client: "Gmina Lipowo", opp: "Przetarg — przebudowa ratusza", owner: coo.id, done: true },
    { kind: "FOLLOW_UP", title: "Kontakt po pierwszym leadzie", day: wd(4), client: "SIM Pomorze Zachód", opp: "Trzy budynki czynszowe" },
    { kind: "FOLLOW_UP", title: "Odpowiedź na komentarz pod postem", day: wd(1), client: "Kamienica Plus", opp: "Plomba ul. Ogrodowa — 24 mieszkania" },
    { kind: "ZADANIE", title: "Oferta: zakres i harmonogram", day: wd(2), client: "Przystań Inwestycje" },
  );

  // Kwartalny kontakt z partnerami polecającymi (5 z 9 w tym kwartale).
  partners.slice(0, 5).forEach((pid, i) =>
    acts.push({ kind: "ROZMOWA", title: "Kontakt kwartalny z partnerem", day: wd(-6 - i * 9), time: ["12:00", "12:45"], partnerId: pid, done: true }),
  );

  // Spotkania na wydarzeniach.
  ["SIM Mazowsze Północ", "SIM Pomorze Zachód", "Fundacja Kultury Miejskiej", "Miasto Nowe Brzegi"].forEach((client, i) =>
    acts.push({ kind: "SPOTKANIE", title: `Rozmowa na Forum — ${client}`, day: wd(-51), time: [`${10 + i}:00`, `${10 + i}:30`], client, eventId: ev1.id, done: true, newContact: true }),
  );
  ["Grafit Development", "Gmina Brzozów"].forEach((client, i) =>
    acts.push({ kind: "SPOTKANIE", title: `Spotkanie na targach — ${client}`, day: wd(-13), time: [`${11 + i}:00`, `${11 + i}:30`], client, eventId: ev2.id, done: true, newContact: true }),
  );

  for (const a of acts) {
    const dueAt = a.time ? T(a.day, a.time[0]) : D(a.day);
    const endAt = a.time?.[1] ? T(a.day, a.time[1]) : null;
    const completedAt =
      a.done === true ? (a.time ? T(a.day, a.time[1] ?? a.time[0]) : T(a.day, "16:00")) : typeof a.done === "number" ? T(a.done, "16:30") : null;
    await prisma.activity.create({
      data: {
        kind: a.kind,
        title: a.title,
        clientId: a.client ? cl(a.client) : null,
        contactId: a.client ? primary(a.client) : null,
        opportunityId: a.opp ? opp(a.opp) : null,
        partnerId: a.partnerId ?? null,
        eventId: a.eventId ?? null,
        ownerId: a.owner ?? partner.id,
        createdById: a.owner ?? partner.id,
        dueAt,
        endAt,
        hasTime: !!a.time,
        location: a.location ?? null,
        newContact: !!a.newContact,
        completedAt,
        outcome: a.outcome ?? null,
      },
    });
  }

  // Data ostatniego kontaktu: z odbytych rozmów i spotkań (tylko do przodu).
  const done = await prisma.activity.findMany({
    where: { completedAt: { not: null }, kind: { in: ["SPOTKANIE", "ROZMOWA"] } },
    select: { clientId: true, contactId: true, partnerId: true, dueAt: true },
  });
  for (const a of done) {
    if (a.clientId) await prisma.client.updateMany({ where: { id: a.clientId, OR: [{ lastContactAt: null }, { lastContactAt: { lt: a.dueAt! } }] }, data: { lastContactAt: a.dueAt } });
    if (a.contactId) await prisma.contact.updateMany({ where: { id: a.contactId, OR: [{ lastContactAt: null }, { lastContactAt: { lt: a.dueAt! } }] }, data: { lastContactAt: a.dueAt } });
    if (a.partnerId) await prisma.referralPartner.updateMany({ where: { id: a.partnerId, OR: [{ lastContactAt: null }, { lastContactAt: { lt: a.dueAt! } }] }, data: { lastContactAt: a.dueAt } });
  }
  // Status klientów wynikający z historii.
  for (const name of meetingClients) await prisma.client.update({ where: { id: cl(name) }, data: { status: "ROZMOWY" } });
  for (const name of ["Verso Habitat", "SIM Kujawy Centrum"]) await prisma.client.update({ where: { id: cl(name) }, data: { status: "KLIENT" } });

  // ── Sekwencje LinkedIn outreach (8 tygodni) ────────────────────────────────
  const invitesPerWeek = [14, 17, 19, 21, 18, 22, 20, 12];
  let spare = 0;
  for (let w = 7; w >= 0; w--) {
    const count = invitesPerWeek[7 - w];
    for (let i = 0; i < count && spare < spareContacts.length; i++) {
      const invited = wd(mondayOffset - 7 * w + between(0, 4));
      if (invited > 0) continue;
      const contact = spareContacts[spare++];
      const ok = (d: number) => d <= 0;
      const accepted = rnd() < 0.43 ? invited + between(1, 4) : null;
      const acceptedAt = accepted !== null && ok(accepted) ? accepted : null;
      const value = acceptedAt !== null ? invited + (rnd() < 0.85 ? between(3, 5) : between(6, 8)) : null;
      const valueAt = value !== null && ok(value) && value >= acceptedAt! ? value : null;
      const proposal = valueAt !== null ? invited + (rnd() < 0.85 ? 10 : 12) : null;
      const proposalAt = proposal !== null && ok(proposal) ? proposal : null;
      const fu = proposalAt !== null ? invited + (rnd() < 0.8 ? 20 : 22) : null;
      const fuAt = fu !== null && ok(fu) ? fu : null;

      let outcome = "W_TOKU";
      let outcomeAt: number | null = null;
      if (acceptedAt === null && invited + 21 <= 0) {
        outcome = "BRAK_ODPOWIEDZI";
        outcomeAt = invited + 21;
      } else if (fuAt !== null && invited + 23 <= 0) {
        const r = rnd();
        outcome = r < 0.65 ? "NEWSLETTER" : r < 0.85 ? "BRAK_ODPOWIEDZI" : "ODMOWA";
        outcomeAt = invited + 23;
      }

      await prisma.outreachSequence.create({
        data: {
          contactId: contact.id,
          ownerId: partner.id,
          invitedAt: D(invited),
          acceptedAt: acceptedAt !== null ? D(acceptedAt) : null,
          valueSentAt: valueAt !== null ? D(valueAt) : null,
          valueAsset: valueAt !== null ? pick(["Case study: Kuflewska", "Case study: Nowa Praga", "Poradnik: chłonność działki", "Poradnik: finansowanie SIM przez BGK"]) : null,
          proposalSentAt: proposalAt !== null ? D(proposalAt) : null,
          proposalType: proposalAt !== null ? pick(["ANALIZA_CHLONNOSCI", "ROZMOWA_30"]) : null,
          finalFollowUpAt: fuAt !== null ? D(fuAt) : null,
          outcome,
          outcomeAt: outcomeAt !== null ? T(outcomeAt, "17:00") : null,
          createdAt: T(invited, "08:30"),
        },
      });
      if (outcome === "NEWSLETTER") {
        await prisma.contact.updateMany({
          where: { id: contact.id, newsletter: "BRAK" },
          data: { newsletter: "KANDYDAT", newsletterConsentSource: "OUTREACH" },
        });
      }
      await prisma.client.updateMany({ where: { id: cl(contact.clientName), status: "CEL" }, data: { status: "KONTAKT" } });
    }
  }
  // Dwie sekwencje zakończone spotkaniem — powiązane z szansami.
  for (const [client, title] of [
    ["Lumena Development", "Osiedle przy Parku Lipowym — 120 mieszkań"],
    ["Arkada Residence", "Budynek 40 lokali — rozmowa z outreachu"],
  ] as const) {
    const start = client === "Lumena Development" ? -60 : -26;
    await prisma.outreachSequence.create({
      data: {
        contactId: primary(client),
        ownerId: partner.id,
        invitedAt: D(start),
        acceptedAt: D(start + 2),
        valueSentAt: D(start + 4),
        valueAsset: "Case study: Nowa Praga",
        proposalSentAt: D(start + 10),
        proposalType: "ANALIZA_CHLONNOSCI",
        outcome: "SPOTKANIE",
        outcomeAt: T(start + 13, "12:00"),
        opportunityId: opp(title),
      },
    });
  }

  // ── Publikacje LinkedIn ────────────────────────────────────────────────────
  const POSTS: [string, string, string][] = [
    ["Chłonność działki w 5 krokach", "PORADY", "POST"],
    ["Mieszkania czynszowe w centrach miast — trzy warunki", "KOMENTARZ", "POST"],
    ["Konkurs na szkołę: jak budowaliśmy program funkcjonalny", "KULISY_KONKURSOW", "POST"],
    ["Gdynia po oddaniu — jak budynek wpisał się w kwartał", "REALIZACJE", "POST"],
    ["Plan ogólny gminy: co zmienia dla inwestora", "KOMENTARZ", "POST"],
    ["Uzgodnienia z konserwatorem — od czego zacząć", "PORADY", "POST"],
    ["Co oceniło jury — wnioski z ostatniego konkursu", "KULISY_KONKURSOW", "POST"],
    ["Rewitalizacja bez wypierania mieszkańców", "KOMENTARZ", "POST"],
    ["Finansowanie SIM przez BGK — co musi wiedzieć inwestor", "PORADY", "POST"],
    ["Dziedziniec jako wspólna przestrzeń", "REALIZACJE", "POST"],
    ["Plomby w zabudowie śródmiejskiej", "KOMENTARZ", "POST"],
    ["Zieleń na dachu: koszt czy wartość?", "PORADY", "POST"],
  ];
  const perWeek = [2, 1, 2, 2, 1, 2, 2];
  let p = 0;
  for (let w = 7; w >= 1; w--) {
    for (let i = 0; i < perWeek[7 - w]; i++) {
      const [title, pillar, format] = POSTS[p++ % POSTS.length];
      const d = wd(mondayOffset - 7 * w + (i === 0 ? 1 : 3));
      await prisma.publication.create({
        data: { title, pillar, format, channel: rnd() < 0.8 ? "PROFIL_WSPOLNIKA" : "STRONA_FIRMY", status: "OPUBLIKOWANA", plannedAt: D(d), publishedAt: D(d), authorId: partner.id, url: "https://www.linkedin.com/feed/" },
      });
    }
  }
  await prisma.publication.createMany({
    data: [
      { title: "Case study: Kuflewska — plomba w zabudowie przedwojennej", pillar: "REALIZACJE", format: "CASE_STUDY", channel: "STRONA_FIRMY", status: "OPUBLIKOWANA", plannedAt: D(wd(-20)), publishedAt: D(wd(-20)), authorId: coo.id },
      { title: "Case study: Nowa Praga — kwartał z dziedzińcem", pillar: "REALIZACJE", format: "CASE_STUDY", channel: "STRONA_FIRMY", status: "OPUBLIKOWANA", plannedAt: D(wd(-48)), publishedAt: D(wd(-48)), authorId: coo.id },
      { title: "Analiza chłonności — co inwestor dostaje w tydzień", pillar: "PORADY", format: "POST", channel: "PROFIL_WSPOLNIKA", status: "OPUBLIKOWANA", plannedAt: D(Math.min(wd(mondayOffset + 1), 0)), publishedAt: D(Math.min(wd(mondayOffset + 1), 0)), authorId: partner.id },
      { title: "Case study: Gdynia po oddaniu", pillar: "REALIZACJE", format: "CASE_STUDY", channel: "STRONA_FIRMY", status: "ZAPLANOWANA", plannedAt: D(wd(10)), authorId: coo.id, notes: "Zdjęcia od fotografa w przyszłym tygodniu." },
      { title: "Kulisy konkursu na Centrum Usług Społecznych", pillar: "KULISY_KONKURSOW", format: "POST", channel: "PROFIL_WSPOLNIKA", status: "ZAPLANOWANA", plannedAt: D(wd(1)), authorId: partner.id },
      { title: "Mieszkanie czynszowe a plan ogólny", pillar: "KOMENTARZ", format: "POST", channel: "PROFIL_WSPOLNIKA", status: "W_PRZYGOTOWANIU", authorId: partner.id },
      { title: "Poradnik: finansowanie przez BGK krok po kroku", pillar: "PORADY", format: "PORADNIK", channel: "STRONA_FIRMY", status: "W_PRZYGOTOWANIU", authorId: coo.id },
      { title: "Jak czytać regulamin konkursu SARP", pillar: "KULISY_KONKURSOW", format: "POST", channel: "PROFIL_WSPOLNIKA", status: "POMYSL" },
      { title: "Budynek w pierzei — 5 decyzji projektowych", pillar: "REALIZACJE", format: "POST", channel: "PROFIL_WSPOLNIKA", status: "POMYSL" },
    ],
  });

  // ── Newsletter ─────────────────────────────────────────────────────────────
  await prisma.newsletterIssue.createMany({
    data: [
      {
        title: "Wydanie pilotażowe: mieszkania czynszowe w mieście",
        quarter: "2026-Q4",
        status: "WYSLANY",
        topicProject: "Nowa Praga — kwartał z dziedzińcem",
        topicRegulation: "Plan ogólny gminy — terminy i skutki",
        topicComment: "Dlaczego SIM potrzebują architekta na etapie programu",
        cta: "Bezpłatna analiza chłonności lub konsultacja programu",
        sentAt: T(-24, "09:00"),
        recipients: 31,
        opens: 18,
        replies: 3,
      },
      {
        title: "Rewitalizacja bez wypierania",
        quarter: "2027-Q1",
        status: "W_PRZYGOTOWANIU",
        topicProject: "Kuflewska — plomba w zabudowie przedwojennej",
        topicRegulation: "Program BGK dla SIM w 2027",
        topicComment: "Plomby jako sposób na zagęszczenie miasta",
        cta: "Bezpłatna analiza chłonności lub konsultacja programu",
      },
      { title: "Wydanie wiosenne", quarter: "2027-Q2", status: "PLAN" },
    ],
  });

  // ── Odbiory i referencje ───────────────────────────────────────────────────
  const H: [string, string | null, number, string, string, boolean][] = [
    ["Przedszkole w Lipowie", "Gmina Lipowo", -200, arch2.id, "OTRZYMANO", true],
    ["Osiedle Brzozowy Gaj — etap I", "Brzozowy Dom", -120, arch1.id, "OTRZYMANO", true],
    ["Kamienica Ogrodowa 3 — przebudowa", "Kamienica Plus", -60, arch1.id, "POPROSZONO", false],
    ["Centrum aktywności lokalnej", "Miasto Nowe Brzegi", -9, arch2.id, "DO_PROSBY", false],
    ["Hala sportowa Zespołu Szkół nr 2", "Zespół Szkół nr 2 w Brzozowie", -150, arch2.id, "ODMOWA", false],
  ];
  for (const [projectName, client, day, pm, status, consent] of H) {
    await prisma.handover.create({
      data: {
        projectName,
        clientId: client ? cl(client) : null,
        handoverDate: D(day),
        projectManagerId: pm,
        referenceStatus: status,
        referenceRequestedAt: status !== "DO_PROSBY" ? T(day + 2, "12:00") : null,
        referenceReceivedAt: status === "OTRZYMANO" ? T(day + 20, "12:00") : null,
        publicationConsent: consent,
        projectType: "UZYTECZNOSC_PUBLICZNA",
      },
    });
  }

  // ── Czas wspólnika ds. komercji (8 tygodni) ────────────────────────────────
  const BUDGET: [string, number, number][] = [
    ["SPOTKANIA", 3, 5],
    ["OUTREACH", 2, 3.5],
    ["PUBLIKACJE", 1.5, 3],
    ["REKOMENDACJE", 0.5, 1.5],
    ["KONFERENCJE", 0, 2],
    ["NEWSLETTER", 0, 1],
  ];
  for (let w = 7; w >= 0; w--) {
    const monday = mondayOffset - 7 * w;
    const share = w === 0 ? 0.55 : 1;
    for (const [category, lo, hi] of BUDGET) {
      const total = Math.round((lo + rnd() * (hi - lo)) * share * 2) / 2;
      if (total <= 0) continue;
      const parts = total >= 2 ? 2 : 1;
      for (let i = 0; i < parts; i++) {
        const d = monday + (i === 0 ? between(0, 1) : between(2, 4));
        if (d > 0) continue;
        const hours = Math.round((total / parts) * 2) / 2;
        if (hours <= 0) continue;
        await prisma.salesTimeEntry.create({ data: { userId: partner.id, date: D(d), category, hours } });
      }
    }
  }

  // ── RODO: źródła danych, klauzule, sprzeciwy, żądania, retencja ─────────────
  // Osoby trafiły do bazy w ciągu ostatniego roku; klauzulę dostały przy pierwszym
  // kontakcie (link w notatce do zaproszenia LinkedIn), części jeszcze brakuje.
  const people = await prisma.contact.findMany({
    select: {
      id: true,
      email: true,
      client: { select: { segment: true } },
      outreach: { select: { invitedAt: true, outcome: true, outcomeAt: true }, orderBy: { invitedAt: "asc" }, take: 1 },
    },
  });
  const SOURCE_BY_SEGMENT: Record<string, string[]> = {
    A: ["REJESTR_PUBLICZNY", "STRONA_WWW", "KONFERENCJA"],
    B: ["LINKEDIN", "STRONA_WWW", "KONFERENCJA", "REKOMENDACJA"],
    C: ["LINKEDIN", "LINKEDIN", "STRONA_WWW", "REJESTR_PUBLICZNY", "REKOMENDACJA"],
    D: ["OD_OSOBY", "KONFERENCJA"],
  };
  let objections = 0;
  for (const p of people) {
    const seq = p.outreach[0];
    const created = seq ? Math.floor((seq.invitedAt.getTime() - NOW.getTime()) / 86_400_000) - between(1, 10) : -between(45, 380);
    const informed = seq ? (rnd() < 0.9 ? seq.invitedAt : null) : rnd() < 0.88 ? T(created + between(0, 14), "10:00") : null;
    const objects = seq?.outcome === "ODMOWA" && objections < 2;
    if (objects) objections++;
    await prisma.contact.update({
      where: { id: p.id },
      data: {
        createdAt: T(created, "09:00"),
        dataSource: pick(SOURCE_BY_SEGMENT[p.client.segment] ?? ["INNE"]),
        informedAt: informed,
        ...(objects ? { objectedAt: seq!.outcomeAt, newsletter: "BRAK", newsletterConsentAt: null, newsletterConsentSource: null } : {}),
      },
    });
    if (objects && p.email) await prisma.suppression.create({ data: { emailHash: emailHash(p.email), reason: "SPRZECIW", createdById: partner.id } });
  }

  // Osoby bez kontaktu od ponad dwóch lat, u klientów bez otwartych szans — do przeglądu retencji.
  const stale = await prisma.contact.findMany({
    where: { outreach: { none: {} }, activities: { none: {} }, client: { status: { not: "KLIENT" }, opportunities: { none: { closedAt: null } } } },
    select: { id: true },
    take: 3,
  });
  for (const s of stale) {
    await prisma.contact.update({ where: { id: s.id }, data: { createdAt: T(-between(900, 1000), "09:00"), lastContactAt: T(-between(760, 850), "11:00") } });
  }

  await Promise.all(
    partners.map((id, i) =>
      prisma.referralPartner.update({
        where: { id },
        data: { createdAt: T(-between(200, 600), "09:00"), dataSource: i % 3 === 0 ? "REKOMENDACJA" : "OD_OSOBY", informedAt: i < 7 ? T(-between(150, 190), "10:00") : null },
      }),
    ),
  );

  // Rejestr żądań: dostęp w toku (termin za kilka dni), zrealizowane usunięcie i sprzeciw.
  const requester = await prisma.contact.findFirst({ where: { objectedAt: null, outreach: { some: {} } }, select: { id: true, fullName: true, email: true } });
  if (requester) {
    await prisma.privacyRequest.create({
      data: {
        kind: "DOSTEP",
        requesterName: requester.fullName,
        requesterEmail: requester.email,
        channel: "EMAIL",
        receivedAt: D(-24),
        status: "W_TOKU",
        contactId: requester.id,
        handledById: coo.id,
        notes: "Prośba w odpowiedzi na wiadomość z LinkedIn. Tożsamość potwierdzona — e-mail z domeny firmy.",
      },
    });
  }
  const erased = await prisma.contact.create({
    data: {
      clientId: cl(DEV[3].name),
      fullName: "Osoba usunięta (RODO)",
      decisionRole: "WPLYWOWY",
      isActive: false,
      anonymizedAt: T(-48, "14:00"),
      createdAt: T(-140, "09:00"),
    },
  });
  await prisma.suppression.create({ data: { emailHash: emailHash("usunieta.osoba@example.invalid"), reason: "USUNIECIE", createdById: partner.id } });
  await prisma.privacyRequest.create({
    data: {
      kind: "USUNIECIE",
      requesterName: "Jan Przykładowy",
      channel: "EMAIL",
      receivedAt: D(-50),
      status: "ZREALIZOWANE",
      resolvedAt: T(-48, "14:05"),
      resolution: "Dane zanonimizowane w CRM, adres na liście wykluczeń. Potwierdzenie wysłane e-mailem 2 dni po wpływie.",
      contactId: erased.id,
      handledById: partner.id,
    },
  });
  const objected = await prisma.contact.findFirst({ where: { objectedAt: { not: null } }, select: { id: true, fullName: true, email: true, objectedAt: true } });
  if (objected) {
    await prisma.privacyRequest.create({
      data: {
        kind: "SPRZECIW",
        requesterName: objected.fullName,
        requesterEmail: objected.email,
        channel: "INNE",
        receivedAt: objected.objectedAt!,
        status: "ZREALIZOWANE",
        resolvedAt: objected.objectedAt!,
        resolution: "Odpowiedź „proszę o brak kontaktu” na LinkedIn. Sprzeciw zaznaczony, sekwencja zamknięta, adres na liście wykluczeń.",
        contactId: objected.id,
        handledById: partner.id,
      },
    });
  }

  const [nClients, nContacts, nOpps, nActs, nSeq] = await Promise.all([
    prisma.client.count(),
    prisma.contact.count(),
    prisma.opportunity.count(),
    prisma.activity.count(),
    prisma.outreachSequence.count(),
  ]);
  console.log(`Gotowe: ${nClients} klientów, ${nContacts} osób, ${nOpps} szans, ${nActs} aktywności, ${nSeq} sekwencji outreach.`);
  console.log(`Konta demo (hasło: ${PASSWORD}):`);
  for (const u of [admin, partner, coo, arch1, arch2]) console.log(`  ${u.email.padEnd(22)} ${u.role}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
