import { z } from "zod";
import { BUDGET_DISTRIBUTIONS, BUDGET_LINES } from "@/lib/finance/dict";
import {
  ACTIVITY_KINDS,
  ANNOUNCEMENT_SOURCES,
  RECURRENCES,
  CLIENT_STATUSES,
  CONSENT_SOURCES,
  DATA_SOURCES,
  DECISION_ROLES,
  EVENT_STATUSES,
  FORMAL_STAGES,
  GATE_CRITERIA,
  LEAD_SOURCES,
  LEGAL_BASES,
  LOSS_FACTORS,
  NEWSLETTER_ISSUE_STATUSES,
  NEWSLETTER_STATUSES,
  ORG_TYPES,
  OUTREACH_OUTCOMES,
  PARTNER_TYPES,
  PATHS,
  PRIVACY_REQUEST_CHANNELS,
  PRIVACY_REQUEST_KINDS,
  PRIVACY_REQUEST_STATUSES,
  PROCEDURES,
  PROJECT_TYPES,
  PROPOSAL_TYPES,
  PUBLICATION_CHANNELS,
  PUBLICATION_FORMATS,
  PUBLICATION_PILLARS,
  PUBLICATION_STATUSES,
  REFERENCE_STATUSES,
  RELATIONAL_STAGES,
  ROLES,
  SEGMENTS,
  TIME_CATEGORIES,
  WIN_FACTORS,
} from "@/lib/domain";
import { dateOnlyUtc } from "@/lib/format";

/**
 * Schematy wejścia API. Zasada ELEVATE OS: schemat PATCH nie dziedziczy wartości
 * domyślnych ze schematu tworzenia — dlatego żaden schemat nie używa `.default()`,
 * a wartości domyślne ustawia baza albo usługa.
 *
 * `undefined` = pole pominięte (bez zmiany), `null` = wyczyść pole.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const requiredText = (max = 200) => z.string().trim().min(1, "Pole wymagane").max(max);

const optText = (max = 2000) =>
  z
    .union([z.string().trim().max(max), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v));

const optId = z
  .union([z.string().min(1).max(40), z.null(), z.literal("")])
  .optional()
  .transform((v) => (v === "" ? null : v));

const optEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.enum(values), z.null(), z.literal("")])
    .optional()
    .transform((v) => (v === "" ? null : v));

/** Data bez godziny "YYYY-MM-DD" → północ UTC. */
const optDate = z
  .union([z.string().regex(DATE_RE, "Data w formacie RRRR-MM-DD"), z.null(), z.literal("")])
  .optional()
  .transform((v) => (v === undefined ? undefined : v ? dateOnlyUtc(v) : null));

const reqDate = z
  .string()
  .regex(DATE_RE, "Data w formacie RRRR-MM-DD")
  .transform((v) => dateOnlyUtc(v));

const optTime = z
  .union([z.string().regex(TIME_RE, "Godzina w formacie GG:MM"), z.null(), z.literal("")])
  .optional()
  .transform((v) => (v === "" ? null : v));

const optMoney = z.number().nonnegative().max(1_000_000_000).nullable().optional();
const optInt = (max: number) => z.number().int().min(0).max(max).nullable().optional();
const optEmail = z
  .union([z.email("Nieprawidłowy e-mail"), z.null(), z.literal("")])
  .optional()
  .transform((v) => (v === "" ? null : v));
/** Tylko http(s) — adres `javascript:` w linku byłby wstrzyknięciem skryptu. */
const optUrl = z
  .union([z.url({ protocol: /^https?$/, message: "Adres musi zaczynać się od http:// albo https://" }), z.null(), z.literal("")])
  .optional()
  .transform((v) => (v === "" ? null : v));

// ── Klienci i kontakty ───────────────────────────────────────────────────────
export const clientCreateSchema = z.object({
  name: requiredText(200),
  /** Bez segmentu — wynika z typu organizacji (krótki formularz nowej firmy) */
  segment: optEnum(SEGMENTS),
  orgType: z.enum(ORG_TYPES).optional(),
  status: z.enum(CLIENT_STATUSES).optional(),
  onTargetList: z.boolean().optional(),
  region: optText(100),
  city: optText(100),
  address: optText(300),
  website: optText(300),
  nip: optText(20),
  investmentsPerYear: optInt(100),
  notes: optText(),
  ownerId: optId,
});
export const clientPatchSchema = clientCreateSchema.partial().extend({ segment: z.enum(SEGMENTS).optional() });

/** Osoba kontaktowa wpisana razem z nowym leadem albo klientem (pole „+ osoba kontaktowa”). */
const inlinePerson = {
  personName: optText(200),
  personRole: optEnum(DECISION_ROLES),
  personPhone: optText(40),
  personEmail: optEmail,
};

/** Nowy klient z formularza — firma i opcjonalnie jej osoba kontaktowa. */
export const clientCreateWithPersonSchema = clientCreateSchema.extend(inlinePerson);

const contactShape = z.object({
  clientId: z.string().min(1),
  fullName: requiredText(200),
  position: optText(200),
  decisionRole: z.enum(DECISION_ROLES).optional(),
  email: optEmail,
  phone: optText(40),
  linkedinUrl: optUrl,
  isPrimary: z.boolean().optional(),
  notes: optText(),
  newsletter: z.enum(NEWSLETTER_STATUSES).optional(),
  newsletterConsentSource: optEnum(CONSENT_SOURCES),
  // RODO
  legalBasis: z.enum(LEGAL_BASES).optional(),
  dataSource: optEnum(DATA_SOURCES),
  informedAt: optDate,
  /** Sprzeciw wobec marketingu — zaznaczenie ustawia datę, blokuje outreach i newsletter */
  objected: z.boolean().optional(),
});

/**
 * Nowa osoba: firma z karty (clientId), wpisana nazwa (baza osób — dopasowana jak przy leadzie)
 * albo firma leada, z którym osobę od razu wiążemy (opportunityId).
 */
export const contactCreateSchema = contactShape
  .extend({ clientId: optId, company: optText(200), opportunityId: optId })
  .refine((v) => !!v.clientId || !!v.company?.trim() || !!v.opportunityId, { message: "Wpisz firmę", path: ["company"] });

/** Edycja osoby; `clientId` przenosi ją do innej firmy. */
export const contactPatchSchema = contactShape
  .omit({ clientId: true })
  .partial()
  .extend({ isActive: z.boolean().optional(), clientId: z.string().min(1).max(40).optional() });

export const leadPersonSchema = z.object({ contactId: z.string().min(1).max(40), primary: z.boolean().optional() });
export const personLeadSchema = z.object({ opportunityId: z.string().min(1).max(40) });

// ── Szanse ───────────────────────────────────────────────────────────────────
const opportunityFields = {
  title: requiredText(200),
  contactId: optId,
  source: z.enum(LEAD_SOURCES),
  sourceDetail: optText(300),
  referralPartnerId: optId,
  eventId: optId,
  leadDate: optDate,
  ownerId: optId,
  teamLeadId: optId,
  projectType: optEnum(PROJECT_TYPES),
  location: optText(300),
  plotArea: z.number().nonnegative().max(10_000_000).nullable().optional(),
  needs: optText(),
  value: optMoney,
  investorBudget: optMoney,
  expectedCloseDate: optDate,
  procedure: optEnum(PROCEDURES),
  announcementSource: optEnum(ANNOUNCEMENT_SOURCES),
  announcementUrl: optUrl,
  submissionDeadline: optDate,
  conditions: optText(),
  notes: optText(),
};

/**
 * Nowy lead: firma z karty (clientId) albo wpisana nazwa — serwer dopasuje ją do firmy w CRM
 * albo założy nową jako lead. Nazwa leada i źródło (ścieżka formalna) mają wartości domyślne.
 */
export const opportunityCreateSchema = z
  .object({
    ...opportunityFields,
    title: optText(200),
    source: optEnum(LEAD_SOURCES),
    clientId: optId,
    company: optText(200),
    path: z.enum(PATHS),
    // Dane z rejestru (NIP → KRS) dla firmy wpisanej w formularzu leada
    nip: optText(20),
    address: optText(300),
    city: optText(100),
    region: optText(100),
    website: optText(300),
    orgType: optEnum(ORG_TYPES),
    segment: optEnum(SEGMENTS),
    ...inlinePerson,
  })
  .refine((v) => !!v.clientId || !!v.company?.trim(), { message: "Wpisz nazwę firmy", path: ["company"] });

export const opportunityPatchSchema = z
  .object(opportunityFields)
  .partial()
  .extend({
    referralThanked: z.boolean().optional(),
    referralFeedback: z.boolean().optional(),
    hasAdvance: z.boolean().optional(),
    hasStagedPayments: z.boolean().optional(),
    projectCardDone: z.boolean().optional(),
  });

const OPEN_STAGES = [...new Set<string>([...RELATIONAL_STAGES, ...FORMAL_STAGES])] as [string, ...string[]];

export const stageMoveSchema = z.object({ stage: z.enum(OPEN_STAGES) });

export const closeSchema = z.object({
  outcome: z.enum(["UMOWA", "PRZEGRANA", "REZYGNACJA"]),
  value: optMoney,
  winFactors: z.array(z.enum(WIN_FACTORS)).max(9).optional(),
  lossFactors: z.array(z.enum(LOSS_FACTORS)).max(9).optional(),
  decisionNote: optText(),
  hasAdvance: z.boolean().optional(),
  hasStagedPayments: z.boolean().optional(),
  projectCardDone: z.boolean().optional(),
});

const scoreShape = Object.fromEntries(
  GATE_CRITERIA.map((c) => [c.key, z.number().int().min(0).max(3)]),
) as Record<(typeof GATE_CRITERIA)[number]["key"], z.ZodNumber>;

export const gateSchema = z.object({
  scores: z.object(scoreShape),
  notes: optText(),
});

export const boardDecisionSchema = z.object({
  decision: z.enum(["GO", "NO_GO"]),
  note: optText(),
});

// ── Aktywności ───────────────────────────────────────────────────────────────
const activityFields = {
  kind: z.enum(ACTIVITY_KINDS),
  title: requiredText(200),
  description: optText(),
  clientId: optId,
  contactId: optId,
  opportunityId: optId,
  partnerId: optId,
  eventId: optId,
  ownerId: optId,
  /** Dzień "YYYY-MM-DD"; z `timeFrom` staje się terminem z godziną */
  date: z.union([z.string().regex(DATE_RE), z.null(), z.literal("")]).optional(),
  timeFrom: optTime,
  /** Dzień zakończenia, gdy spotkanie trwa kilka dni; pusty = ten sam dzień */
  dateTo: z.union([z.string().regex(DATE_RE), z.null(), z.literal("")]).optional(),
  timeTo: optTime,
  recurrence: optEnum(RECURRENCES),
  recurrenceUntil: z.union([z.string().regex(DATE_RE), z.null(), z.literal("")]).optional(),
  location: optText(300),
  newContact: z.boolean().optional(),
  /** Już się odbyło — zapisuje od razu jako zrobione */
  completed: z.boolean().optional(),
  outcome: optText(),
};
export const activityCreateSchema = z.object(activityFields);
export const activityPatchSchema = z
  .object(activityFields)
  .partial()
  .extend({ archived: z.boolean().optional() });

// ── Notatki ──────────────────────────────────────────────────────────────────
export const noteCreateSchema = z
  .object({
    body: requiredText(5000),
    activityId: optId,
    opportunityId: optId,
    clientId: optId,
  })
  .refine((v) => [v.activityId, v.opportunityId, v.clientId].filter(Boolean).length === 1, {
    message: "Notatka musi dotyczyć jednej aktywności, leada albo firmy",
  });
export const notePatchSchema = z.object({ body: requiredText(5000) });

/** Konwersja wygranej szansy na klienta. */
export const convertSchema = z.object({
  ownerId: optId,
  contactId: optId,
  starterTasks: z.boolean().optional(),
  startDate: z.union([z.string().regex(DATE_RE), z.null(), z.literal("")]).optional(),
});

// ── Źródła leadów ────────────────────────────────────────────────────────────
export const partnerCreateSchema = z.object({
  fullName: requiredText(200),
  company: optText(200),
  type: z.enum(PARTNER_TYPES),
  email: optEmail,
  phone: optText(40),
  notes: optText(),
  ownerId: optId,
  dataSource: optEnum(DATA_SOURCES),
  informedAt: optDate,
});
export const partnerPatchSchema = partnerCreateSchema.partial().extend({ isActive: z.boolean().optional() });

export const handoverCreateSchema = z.object({
  projectName: requiredText(200),
  clientId: optId,
  projectType: optEnum(PROJECT_TYPES),
  handoverDate: reqDate,
  projectManagerId: optId,
  referenceStatus: z.enum(REFERENCE_STATUSES).optional(),
  publicationConsent: z.boolean().optional(),
  documentUrl: optUrl,
  notes: optText(),
});
export const handoverPatchSchema = handoverCreateSchema.partial();

export const outreachCreateSchema = z.object({
  contactId: z.string().min(1),
  invitedAt: optDate,
  notes: optText(),
});

export const outreachPatchSchema = z.object({
  acceptedAt: optDate,
  valueSentAt: optDate,
  valueAsset: optText(200),
  proposalSentAt: optDate,
  proposalType: optEnum(PROPOSAL_TYPES),
  finalFollowUpAt: optDate,
  outcome: z.enum(OUTREACH_OUTCOMES).optional(),
  notes: optText(),
});

export const publicationCreateSchema = z.object({
  title: requiredText(300),
  channel: z.enum(PUBLICATION_CHANNELS),
  pillar: z.enum(PUBLICATION_PILLARS),
  format: z.enum(PUBLICATION_FORMATS).optional(),
  status: z.enum(PUBLICATION_STATUSES).optional(),
  plannedAt: optDate,
  publishedAt: optDate,
  url: optUrl,
  authorId: optId,
  notes: optText(),
});
export const publicationPatchSchema = publicationCreateSchema.partial();

export const newsletterCreateSchema = z.object({
  title: requiredText(200),
  quarter: z.string().regex(/^\d{4}-Q[1-4]$/, "Kwartał w formacie RRRR-Q1"),
  status: z.enum(NEWSLETTER_ISSUE_STATUSES).optional(),
  topicProject: optText(500),
  topicRegulation: optText(500),
  topicComment: optText(500),
  cta: optText(300),
  opens: optInt(100_000),
  replies: optInt(100_000),
});
export const newsletterPatchSchema = newsletterCreateSchema.partial().extend({ send: z.boolean().optional() });

export const eventCreateSchema = z.object({
  name: requiredText(200),
  organizer: optText(200),
  city: optText(100),
  startDate: reqDate,
  endDate: optDate,
  segments: z.array(z.enum(SEGMENTS)).max(4).optional(),
  status: z.enum(EVENT_STATUSES).optional(),
  hasTalk: z.boolean().optional(),
  talkTitle: optText(300),
  meetingsPlanned: optInt(100),
  notes: optText(),
});
export const eventPatchSchema = eventCreateSchema.partial().extend({ followUpDone: z.boolean().optional() });

// ── Pomiar ───────────────────────────────────────────────────────────────────
export const timeEntrySchema = z.object({
  date: reqDate,
  category: z.enum(TIME_CATEGORIES),
  hours: z.number().positive("Liczba godzin większa od zera").max(24),
  note: optText(300),
});

export const targetsSchema = z.object({
  targets: z
    .record(z.string().max(60), z.number().nonnegative().max(1_000_000))
    .refine((t) => Object.keys(t).length <= 60, "Za dużo wskaźników"),
});

// ── Administracja ────────────────────────────────────────────────────────────
export const userCreateSchema = z.object({
  email: z.email("Nieprawidłowy e-mail").transform((v) => v.trim().toLowerCase()),
  fullName: requiredText(200),
  role: z.enum(ROLES),
  position: optText(200),
  // Pełna polityka haseł (lista popularnych, e-mail w haśle) — w trasie, bo potrzebuje kontekstu.
  password: z.string().min(12, "Hasło musi mieć minimum 12 znaków").max(200),
});
export const userPatchSchema = z.object({
  fullName: requiredText(200).optional(),
  role: z.enum(ROLES).optional(),
  position: optText(200),
  isActive: z.boolean().optional(),
  // Puste pole w formularzu edycji = bez zmiany hasła.
  password: z
    .union([z.literal(""), z.null(), z.string().min(12, "Hasło musi mieć minimum 12 znaków").max(200)])
    .optional()
    .transform((v) => (v ? v : undefined)),
});

// ── Moje konto ───────────────────────────────────────────────────────────────
export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, "Podaj obecne hasło").max(200),
  newPassword: z.string().min(12, "Hasło musi mieć minimum 12 znaków").max(200),
});

export const totpCodeSchema = z.object({
  code: z.string().trim().min(6, "Podaj kod").max(20),
});

export const twoFactorDisableSchema = z.object({
  password: z.string().min(1, "Podaj hasło").max(200),
  code: z.string().trim().min(6, "Podaj kod").max(20),
});

// ── Ochrona danych (RODO) ────────────────────────────────────────────────────
export const privacyRequestCreateSchema = z.object({
  kind: z.enum(PRIVACY_REQUEST_KINDS),
  requesterName: requiredText(200),
  requesterEmail: optEmail,
  channel: z.enum(PRIVACY_REQUEST_CHANNELS).optional(),
  receivedAt: reqDate,
  contactId: optId,
  partnerId: optId,
  notes: optText(),
});

export const privacyRequestPatchSchema = z.object({
  kind: z.enum(PRIVACY_REQUEST_KINDS).optional(),
  requesterName: requiredText(200).optional(),
  requesterEmail: optEmail,
  channel: z.enum(PRIVACY_REQUEST_CHANNELS).optional(),
  receivedAt: reqDate.optional(),
  extendedUntil: optDate,
  status: z.enum(PRIVACY_REQUEST_STATUSES).optional(),
  resolution: optText(4000),
  contactId: optId,
  partnerId: optId,
  notes: optText(),
});

// ── Finanse ──────────────────────────────────────────────────────────────────
const budgetYear = z.number().int().min(2000).max(2100);

export const driveSourceSchema = z.object({
  year: budgetYear,
  /** Link do pliku na Dysku albo samo ID */
  link: z.string().trim().min(10, "Wklej link do pliku z Dysku Google").max(500),
  keepNames: z.boolean().default(false),
});

export const driveSyncSchema = z.object({
  year: budgetYear,
  /** Importuj także wtedy, gdy plik na Dysku się nie zmienił */
  force: z.boolean().default(false),
  /** Wywołanie automatyczne przy otwarciu modułu — nie częściej niż co godzinę */
  auto: z.boolean().default(false),
});

/** Budżet kategorii ustalony przez zarząd (kwota roczna + rozkład na miesiące). */
/** Założenia do rachunku wyników wpisywane w CRM. Puste pole = nie wpisano (nieznane to nie zero). */
export const resultAssumptionsSchema = z.object({
  year: budgetYear,
  depreciationAnnual: z.number().min(0, "Amortyzacja nie może być ujemna").max(1_000_000_000).nullable(),
  loanInterestAnnual: z.number().min(0, "Odsetki nie mogą być ujemne").max(1_000_000_000).nullable(),
  /** W procentach, np. 9 */
  citPercent: z.number().min(0, "Stawka nie może być ujemna").max(50, "Stawka CIT powyżej 50% to raczej pomyłka").nullable(),
});

export const categoryBudgetSchema = z.object({
  year: budgetYear,
  line: z.enum(BUDGET_LINES),
  annual: z.number().min(0, "Budżet nie może być ujemny").max(1_000_000_000),
  distribution: z.enum(BUDGET_DISTRIBUTIONS).default("PLAN"),
  note: optText(500),
});
