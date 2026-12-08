import type { FieldSpec, Option } from "@/components/ui/FormDialog";
import {
  ACTIVITY_KIND_LABEL,
  RECURRENCE_LABEL,
  ANNOUNCEMENT_SOURCE_LABEL,
  CLIENT_STATUS_LABEL,
  CONSENT_SOURCE_LABEL,
  DATA_SOURCE_LABEL,
  DECISION_ROLE_LABEL,
  EVENT_STATUS_LABEL,
  LEAD_SOURCE_LABEL,
  LEGAL_BASIS_LABEL,
  NEWSLETTER_ISSUE_STATUS_LABEL,
  NEWSLETTER_STATUS_LABEL,
  ORG_TYPE_LABEL,
  PARTNER_TYPE_LABEL,
  PATH_LABEL,
  PRIVACY_REQUEST_CHANNEL_LABEL,
  PRIVACY_REQUEST_KIND_LABEL,
  PRIVACY_REQUEST_STATUS_LABEL,
  PROCEDURE_LABEL,
  PROJECT_TYPE_LABEL,
  PUBLICATION_CHANNEL_LABEL,
  PUBLICATION_FORMAT_LABEL,
  PUBLICATION_PILLAR_LABEL,
  PUBLICATION_STATUS_LABEL,
  REFERENCE_STATUS_LABEL,
  ROLE_LABEL,
  SEGMENT_LABEL,
  TIME_CATEGORY_LABEL,
} from "@/lib/domain";
import { toDateInput, toDateTimeInput } from "@/lib/format";

/** Pola formularzy — w jednym miejscu, żeby te same encje wyglądały tak samo wszędzie. */

export function optionsOf(map: Record<string, string>): Option[] {
  return Object.entries(map).map(([value, label]) => ({ value, label }));
}

export type FormOptions = {
  users: Option[];
  clients: Option[];
  contacts: Option[];
  partners: Option[];
  events: Option[];
  opportunities: Option[];
};

const segmentOptions = optionsOf(
  Object.fromEntries(Object.entries(SEGMENT_LABEL).map(([k, v]) => [k, `${k} — ${v}`])),
);

export function clientFields(opts: Pick<FormOptions, "users">): FieldSpec[] {
  return [
    {
      name: "nip",
      label: "NIP",
      type: "text",
      placeholder: "np. 774-000-14-54",
      hint: "Wpisz NIP i kliknij „Pobierz z KRS” — nazwa, adres i województwo przyjdą z rejestrów (wykaz podatników VAT i KRS).",
      lookup: { url: "/api/registry/nip?nip=", label: "Pobierz z KRS" },
    },
    { name: "name", label: "Nazwa", type: "text", required: true },
    { name: "orgType", label: "Typ organizacji", type: "select", options: optionsOf(ORG_TYPE_LABEL), required: true, half: true },
    { name: "segment", label: "Segment", type: "select", options: segmentOptions, required: true, half: true },
    { name: "status", label: "Status", type: "select", options: optionsOf(CLIENT_STATUS_LABEL), required: true, half: true },
    { name: "ownerId", label: "Opiekun", type: "select", options: opts.users, half: true },
    {
      name: "onTargetList",
      label: "Na liście docelowej outreachu",
      type: "checkbox",
      hint: "30 deweloperów i 15 SIM/TBS w 2–3 regionach",
    },
    { name: "address", label: "Adres", type: "text", placeholder: "ulica i numer, kod pocztowy, miejscowość" },
    { name: "city", label: "Miasto", type: "text", half: true },
    { name: "region", label: "Region", type: "text", half: true, placeholder: "np. mazowieckie" },
    { name: "investmentsPerYear", label: "Inwestycji rocznie", type: "number", half: true, hint: "Deweloperzy C: 1–5" },
    { name: "website", label: "Strona www", type: "text", half: true },
    { name: "notes", label: "Notatki", type: "textarea" },
  ];
}

export function contactFields(): FieldSpec[] {
  return [
    { name: "fullName", label: "Imię i nazwisko", type: "text", required: true },
    { name: "position", label: "Stanowisko", type: "text", half: true },
    { name: "decisionRole", label: "Rola w decyzji", type: "select", options: optionsOf(DECISION_ROLE_LABEL), required: true, half: true },
    { name: "email", label: "E-mail", type: "email", half: true },
    { name: "phone", label: "Telefon", type: "text", half: true },
    { name: "linkedinUrl", label: "Profil LinkedIn", type: "url", placeholder: "https://www.linkedin.com/in/…" },
    { name: "isPrimary", label: "Kontakt główny", type: "checkbox", half: true },
    { type: "section", label: "Newsletter — tylko ze zgodą" },
    { name: "newsletter", label: "Status", type: "select", options: optionsOf(NEWSLETTER_STATUS_LABEL), required: true, half: true },
    { name: "newsletterConsentSource", label: "Skąd zgoda", type: "select", options: optionsOf(CONSENT_SOURCE_LABEL), half: true },
    {
      name: "notes",
      label: "Notatki",
      type: "textarea",
      hint: "Tylko fakty biznesowe. Bez zdrowia, poglądów, życia prywatnego — to dane szczególne (art. 9 RODO).",
    },
    ...privacyFields(),
    {
      name: "legalBasis",
      label: "Podstawa przetwarzania",
      type: "select",
      options: optionsOf(LEGAL_BASIS_LABEL),
      hint: "Kontakt biznesowy: uzasadniony interes. Osoba po stronie klienta z umową: umowa.",
    },
    {
      name: "objected",
      label: "Sprzeciw wobec kontaktu marketingowego",
      type: "checkbox",
      hint: "Osoba poprosiła, żeby się z nią nie kontaktować. Zablokuje outreach i newsletter, adres trafi na listę wykluczeń.",
    },
  ];
}

/** Pola RODO wspólne dla osób kontaktowych i partnerów polecających. */
function privacyFields(): FieldSpec[] {
  return [
    { type: "section", label: "Ochrona danych (RODO)" },
    {
      name: "dataSource",
      label: "Skąd mamy dane",
      type: "select",
      options: optionsOf(DATA_SOURCE_LABEL),
      half: true,
      hint: "Osoba ma prawo wiedzieć (art. 14).",
    },
    {
      name: "informedAt",
      label: "Klauzula informacyjna przekazana",
      type: "date",
      half: true,
      hint: "Najpóźniej przy pierwszym kontakcie.",
    },
  ];
}

const sourceOptions = optionsOf(LEAD_SOURCE_LABEL);

export function opportunityFields(
  opts: FormOptions,
  { withClient, financial, path }: { withClient: boolean; financial: boolean; path?: "FORMALNA" | "RELACYJNA" },
): FieldSpec[] {
  const fields: FieldSpec[] = [{ name: "title", label: "Nazwa szansy", type: "text", required: true, placeholder: "np. Kwartał przy ul. …" }];
  if (withClient) {
    fields.push(
      { name: "clientId", label: "Firma", type: "select", options: opts.clients, emptyLabel: "+ Nowa firma — wpisz nazwę poniżej" },
      { name: "newClientName", label: "Nazwa nowej firmy", type: "text", onlyIfEmpty: "clientId", half: true },
      {
        name: "newClientOrgType",
        label: "Typ organizacji",
        type: "select",
        options: optionsOf(ORG_TYPE_LABEL),
        onlyIfEmpty: "clientId",
        half: true,
        hint: "Z typu wynika segment A–D",
      },
      { name: "path", label: "Ścieżka", type: "select", options: optionsOf(PATH_LABEL), required: true, half: true },
    );
  }
  fields.push(
    { name: "source", label: "Źródło leada", type: "select", options: sourceOptions, required: true, half: true },
    { name: "contactId", label: "Osoba kontaktowa", type: "select", options: opts.contacts, parentField: "clientId", half: true },
    { name: "leadDate", label: "Data leada", type: "date", half: true },
    { name: "referralPartnerId", label: "Polecił (partner)", type: "select", options: opts.partners, half: true },
    { name: "eventId", label: "Wydarzenie", type: "select", options: opts.events, half: true },
    { name: "sourceDetail", label: "Szczegóły źródła", type: "text", placeholder: "kto polecił, który post, jakie ogłoszenie" },
    { type: "section", label: "Kto prowadzi" },
    { name: "ownerId", label: "Prowadzi", type: "select", options: opts.users, half: true },
    { name: "teamLeadId", label: "Szef zespołu", type: "select", options: opts.users, half: true },
    { type: "section", label: "Inwestycja" },
    { name: "projectType", label: "Typologia", type: "select", options: optionsOf(PROJECT_TYPE_LABEL), half: true },
    { name: "location", label: "Lokalizacja / działka", type: "text", half: true },
    { name: "plotArea", label: "Powierzchnia działki (m²)", type: "number", half: true },
    { name: "expectedCloseDate", label: "Spodziewana decyzja", type: "date", half: true },
  );
  if (financial) {
    fields.push(
      { name: "value", label: "Szacowane honorarium netto (PLN)", type: "number", half: true },
      { name: "investorBudget", label: "Budżet inwestycji (PLN)", type: "number", half: true },
    );
  }
  fields.push({ name: "needs", label: "Potrzeby, program, terminy", type: "textarea" });
  if (path !== "RELACYJNA") {
    fields.push(
      { type: "section", label: "Ścieżka formalna — konkurs lub przetarg" },
      { name: "procedure", label: "Tryb", type: "select", options: optionsOf(PROCEDURE_LABEL), half: true },
      { name: "announcementSource", label: "Ogłoszenie", type: "select", options: optionsOf(ANNOUNCEMENT_SOURCE_LABEL), half: true },
      { name: "submissionDeadline", label: "Termin złożenia", type: "date", half: true },
      { name: "announcementUrl", label: "Link do ogłoszenia", type: "url", half: true },
      { name: "conditions", label: "Analiza warunków: regulamin, kryteria, budżet", type: "textarea" },
    );
  }
  fields.push({ name: "notes", label: "Notatki", type: "textarea" });
  return fields;
}

export function activityFields(
  opts: FormOptions,
  { fixed, salesWriter }: { fixed: Record<string, string | null>; salesWriter: boolean },
): FieldSpec[] {
  const fields: FieldSpec[] = [
    { name: "kind", label: "Rodzaj", type: "select", options: optionsOf(ACTIVITY_KIND_LABEL), required: true, half: true },
    ...(salesWriter
      ? ([{ name: "ownerId", label: "Wykonawca", type: "select", options: opts.users, half: true }] as FieldSpec[])
      : []),
    { name: "title", label: "Tytuł", type: "text", required: true },
    { type: "section", label: "Termin" },
    { name: "date", label: "Od — dzień", type: "date", half: true, hint: "Spotkanie i telefon wymagają daty" },
    { name: "timeFrom", label: "Od — godzina", type: "time", half: true },
    { name: "dateTo", label: "Do — dzień", type: "date", half: true, hint: "Tylko gdy trwa kilka dni" },
    { name: "timeTo", label: "Do — godzina", type: "time", half: true, hint: "Spotkanie z godziną wymaga końca" },
    {
      name: "recurrence",
      label: "Powtarzaj",
      type: "select",
      options: optionsOf(RECURRENCE_LABEL),
      emptyLabel: "Nie powtarzaj",
      half: true,
      hint: "Następne wystąpienie powstaje po odhaczeniu",
    },
    { name: "recurrenceUntil", label: "Powtarzaj do", type: "date", half: true },
    { name: "location", label: "Miejsce / link", type: "text" },
    { type: "section", label: "Z kim" },
  ];
  if (!("clientId" in fixed) && !("opportunityId" in fixed)) {
    fields.push({ name: "clientId", label: "Firma", type: "select", options: opts.clients, half: true });
  }
  if (!("contactId" in fixed)) {
    fields.push({ name: "contactId", label: "Osoba", type: "select", options: opts.contacts, parentField: "clientId", half: true });
  }
  if (!("opportunityId" in fixed) && !("partnerId" in fixed)) {
    fields.push({ name: "opportunityId", label: "Szansa", type: "select", options: opts.opportunities, parentField: "clientId" });
  }
  for (const key of Object.keys(fixed)) fields.push({ name: key, type: "hidden" });
  fields.push(
    { name: "newContact", label: "Rozmowa z nowym kontaktem", type: "checkbox", half: true, hint: "Liczy się do wskaźnika „≥ 3 tygodniowo”" },
    { name: "completed", label: "Już się odbyło / zrobione", type: "checkbox", half: true },
    { type: "section", label: "Opis" },
    { name: "description", label: "Opis / agenda", type: "textarea" },
    { name: "outcome", label: "Wynik", type: "textarea", hint: "Kolejne notatki dodasz przyciskiem „Notatka” na liście" },
  );
  return fields;
}

export function partnerFields(opts: Pick<FormOptions, "users">): FieldSpec[] {
  return [
    { name: "fullName", label: "Imię i nazwisko", type: "text", required: true },
    { name: "company", label: "Firma", type: "text", half: true },
    { name: "type", label: "Typ", type: "select", options: optionsOf(PARTNER_TYPE_LABEL), required: true, half: true },
    { name: "email", label: "E-mail", type: "email", half: true },
    { name: "phone", label: "Telefon", type: "text", half: true },
    { name: "ownerId", label: "Opiekun relacji", type: "select", options: opts.users, half: true },
    { name: "notes", label: "Notatki", type: "textarea" },
    ...privacyFields(),
  ];
}

export function handoverFields(opts: Pick<FormOptions, "users" | "clients">): FieldSpec[] {
  return [
    { name: "projectName", label: "Projekt", type: "text", required: true },
    { name: "clientId", label: "Inwestor", type: "select", options: opts.clients, half: true },
    { name: "projectType", label: "Typologia", type: "select", options: optionsOf(PROJECT_TYPE_LABEL), half: true },
    { name: "handoverDate", label: "Data odbioru", type: "date", required: true, half: true },
    { name: "projectManagerId", label: "Kierownik projektu", type: "select", options: opts.users, half: true },
    { name: "referenceStatus", label: "Referencja", type: "select", options: optionsOf(REFERENCE_STATUS_LABEL), required: true, half: true },
    { name: "publicationConsent", label: "Zgoda na wspólną publikację", type: "checkbox", half: true },
    { name: "documentUrl", label: "Link do referencji (katalog)", type: "url" },
    { name: "notes", label: "Notatki", type: "textarea" },
  ];
}

export function publicationFields(opts: Pick<FormOptions, "users">): FieldSpec[] {
  return [
    { name: "title", label: "Temat", type: "text", required: true },
    { name: "pillar", label: "Filar", type: "select", options: optionsOf(PUBLICATION_PILLAR_LABEL), required: true, half: true },
    { name: "channel", label: "Kanał", type: "select", options: optionsOf(PUBLICATION_CHANNEL_LABEL), required: true, half: true },
    { name: "format", label: "Format", type: "select", options: optionsOf(PUBLICATION_FORMAT_LABEL), required: true, half: true },
    { name: "status", label: "Status", type: "select", options: optionsOf(PUBLICATION_STATUS_LABEL), required: true, half: true },
    { name: "plannedAt", label: "Planowana data", type: "date", half: true },
    { name: "publishedAt", label: "Data publikacji", type: "date", half: true },
    { name: "authorId", label: "Autor", type: "select", options: opts.users, half: true },
    { name: "url", label: "Link do posta", type: "url", half: true },
    { name: "notes", label: "Materiał / notatki", type: "textarea" },
  ];
}

export function newsletterFields(): FieldSpec[] {
  return [
    { name: "title", label: "Tytuł wydania", type: "text", required: true },
    { name: "quarter", label: "Kwartał", type: "text", required: true, half: true, placeholder: "2027-Q1" },
    {
      name: "status",
      label: "Status",
      type: "select",
      options: optionsOf({ PLAN: NEWSLETTER_ISSUE_STATUS_LABEL.PLAN, W_PRZYGOTOWANIU: NEWSLETTER_ISSUE_STATUS_LABEL.W_PRZYGOTOWANIU }),
      required: true,
      half: true,
    },
    { name: "topicProject", label: "Jedna realizacja", type: "text" },
    { name: "topicRegulation", label: "Jeden temat regulacyjny (MPZP, SIM, BGK)", type: "text" },
    { name: "topicComment", label: "Jeden komentarz wspólnika", type: "text" },
    { name: "cta", label: "Wezwanie do działania", type: "text", placeholder: "Bezpłatna analiza chłonności lub konsultacja programu" },
    { name: "opens", label: "Otwarcia", type: "number", half: true },
    { name: "replies", label: "Odpowiedzi", type: "number", half: true },
  ];
}

export function eventFields(): FieldSpec[] {
  return [
    { name: "name", label: "Wydarzenie", type: "text", required: true },
    { name: "organizer", label: "Organizator", type: "text", half: true },
    { name: "city", label: "Miasto", type: "text", half: true },
    { name: "startDate", label: "Początek", type: "date", required: true, half: true },
    { name: "endDate", label: "Koniec", type: "date", half: true },
    { name: "status", label: "Status", type: "select", options: optionsOf(EVENT_STATUS_LABEL), required: true, half: true },
    { name: "meetingsPlanned", label: "Spotkania umówione przed (cel 3–5)", type: "number", half: true },
    {
      name: "segments",
      label: "Segmenty",
      type: "checkboxes",
      options: optionsOf(Object.fromEntries(Object.entries(SEGMENT_LABEL).map(([k, v]) => [k, `${k} — ${v}`]))),
    },
    { name: "hasTalk", label: "Wystąpienie lub panel wspólnika (zamiast stoiska)", type: "checkbox" },
    { name: "talkTitle", label: "Temat wystąpienia", type: "text" },
    { name: "notes", label: "Notatki", type: "textarea" },
  ];
}

export function timeFields(): FieldSpec[] {
  return [
    { name: "date", label: "Dzień", type: "date", required: true, half: true },
    { name: "hours", label: "Godziny", type: "number", required: true, half: true, placeholder: "np. 1,5" },
    { name: "category", label: "Kategoria", type: "select", options: optionsOf(TIME_CATEGORY_LABEL), required: true },
    { name: "note", label: "Notatka", type: "text" },
  ];
}

export function userFields(withPassword: boolean): FieldSpec[] {
  return [
    ...(withPassword ? ([{ name: "email", label: "E-mail", type: "email", required: true }] as FieldSpec[]) : []),
    { name: "fullName", label: "Imię i nazwisko", type: "text", required: true },
    { name: "role", label: "Rola", type: "select", options: optionsOf(ROLE_LABEL), required: true, half: true },
    { name: "position", label: "Funkcja", type: "text", half: true, placeholder: "np. Wspólnik ds. komercji" },
    {
      name: "password",
      label: withPassword ? "Hasło startowe (min. 12 znaków)" : "Nowe hasło (opcjonalnie)",
      type: "password",
      autoComplete: "new-password",
      required: withPassword,
      hint: withPassword
        ? "Przekaż osobie inną drogą niż e-mail z loginem i poproś o zmianę w „Moje konto”."
        : "Nowe hasło wyloguje osobę ze wszystkich urządzeń.",
    },
  ];
}

export function privacyRequestFields(opts: Pick<FormOptions, "contacts" | "partners">): FieldSpec[] {
  return [
    { name: "kind", label: "Czego dotyczy żądanie", type: "select", options: optionsOf(PRIVACY_REQUEST_KIND_LABEL), required: true },
    { name: "requesterName", label: "Kto zgłasza", type: "text", required: true, half: true },
    { name: "requesterEmail", label: "E-mail zgłaszającego", type: "email", half: true },
    { name: "channel", label: "Kanał", type: "select", options: optionsOf(PRIVACY_REQUEST_CHANNEL_LABEL), required: true, half: true },
    { name: "receivedAt", label: "Data wpływu", type: "date", required: true, half: true, hint: "Od niej liczy się miesiąc na odpowiedź." },
    { name: "contactId", label: "Osoba w CRM", type: "select", options: opts.contacts, half: true, emptyLabel: "— nie dotyczy —" },
    { name: "partnerId", label: "Partner polecający", type: "select", options: opts.partners, half: true, emptyLabel: "— nie dotyczy —" },
    { name: "notes", label: "Notatki", type: "textarea", hint: "Np. jak potwierdzono tożsamość zgłaszającego." },
  ];
}

export function privacyRequestEditFields(): FieldSpec[] {
  return [
    { name: "status", label: "Status", type: "select", options: optionsOf(PRIVACY_REQUEST_STATUS_LABEL), required: true, half: true },
    {
      name: "extendedUntil",
      label: "Przedłużony termin",
      type: "date",
      half: true,
      hint: "Najwyżej +2 miesiące; zawiadom osobę w ciągu miesiąca.",
    },
    {
      name: "resolution",
      label: "Odpowiedź / co zrobiono",
      type: "textarea",
      hint: "Wymagane przy zamknięciu. Przy odmowie: uzasadnienie i pouczenie o skardze do Prezesa UODO.",
    },
    { name: "notes", label: "Notatki", type: "textarea" },
  ];
}

/** Wartości startowe formularza aktywności z rekordu (czas w strefie Warszawy). */
export function activityInitial(a: {
  kind: string;
  ownerId: string;
  title: string;
  description: string | null;
  dueAt: Date | null;
  endAt: Date | null;
  hasTime: boolean;
  location: string | null;
  clientId: string | null;
  contactId: string | null;
  opportunityId: string | null;
  partnerId?: string | null;
  eventId?: string | null;
  newContact: boolean;
  completedAt: Date | null;
  outcome: string | null;
  recurrence?: string | null;
  recurrenceUntil?: Date | null;
}): Record<string, string | boolean | null> {
  const endDay = a.endAt ? toDateInput(a.endAt) : "";
  return {
    kind: a.kind,
    ownerId: a.ownerId,
    title: a.title,
    description: a.description ?? "",
    date: toDateInput(a.dueAt),
    timeFrom: a.hasTime && a.dueAt ? toDateTimeInput(a.dueAt).slice(11) : "",
    dateTo: endDay && endDay !== toDateInput(a.dueAt) ? endDay : "",
    timeTo: a.hasTime && a.endAt ? toDateTimeInput(a.endAt).slice(11) : "",
    recurrence: a.recurrence ?? "",
    recurrenceUntil: toDateInput(a.recurrenceUntil ?? null),
    location: a.location ?? "",
    clientId: a.clientId ?? "",
    contactId: a.contactId ?? "",
    opportunityId: a.opportunityId ?? "",
    partnerId: a.partnerId ?? "",
    eventId: a.eventId ?? "",
    newContact: a.newContact,
    completed: !!a.completedAt,
    outcome: a.outcome ?? "",
  };
}
