import { prisma } from "@/lib/prisma";
import { COMPANY } from "@/lib/company";
import {
  ACTIVITY_KIND_LABEL,
  DATA_SOURCE_LABEL,
  LEGAL_BASIS_LABEL,
  NEWSLETTER_STATUS_LABEL,
  PRIVACY_REQUEST_KIND_LABEL,
  RETENTION,
  STAGE_LABEL,
  labelOf,
} from "@/lib/domain";
import { ApiError } from "@/server/api";
import { audit } from "@/server/services/audit";
import { emailHash } from "@/server/services/suppressionHash";

/**
 * Obowiązki RODO po stronie systemu. Zasady (jak w ELEVATE OS):
 *  - usunięcie = anonimizacja: rekordy sprzedaży zostają (lejek, KPI, historia), ale bez
 *    możliwości powiązania z osobą;
 *  - osób nie kasujemy automatycznie — system wskazuje je do przeglądu, decyduje człowiek;
 *  - automatycznie czyścimy wyłącznie dane techniczne (próby logowania, dziennik audytu);
 *  - każdy eksport i każda anonimizacja zostawia ślad w dzienniku.
 */

export const ANONYMIZED_NAME = "Osoba usunięta (RODO)";

// ── Lista wykluczeń ──────────────────────────────────────────────────────────

export { emailHash };

/** Blokuje ponowne dodanie osoby, która wniosła sprzeciw albo zażądała usunięcia danych. */
export async function assertNotSuppressed(email: string | null | undefined) {
  if (!email) return;
  const hit = await prisma.suppression.findUnique({ where: { emailHash: emailHash(email) }, select: { reason: true } });
  if (hit) {
    throw new ApiError(
      409,
      hit.reason === "SPRZECIW"
        ? "Ta osoba wniosła sprzeciw wobec kontaktu — nie dodajemy jej ponownie (lista wykluczeń RODO)."
        : "Ta osoba zażądała usunięcia danych — nie dodajemy jej ponownie (lista wykluczeń RODO).",
    );
  }
}

async function suppress(email: string | null, reason: "SPRZECIW" | "USUNIECIE", actorId: string) {
  if (!email) return;
  await prisma.suppression.upsert({
    where: { emailHash: emailHash(email) },
    // Usunięcie jest mocniejsze niż sprzeciw — nadpisuje powód.
    update: reason === "USUNIECIE" ? { reason } : {},
    create: { emailHash: emailHash(email), reason, createdById: actorId },
  });
}

/** Sprzeciw wobec marketingu bezpośredniego (art. 21 ust. 2) — bezwzględny, bez ważenia interesów. */
export async function recordObjection(contactId: string, actorId: string) {
  const contact = await prisma.contact.findUniqueOrThrow({ where: { id: contactId } });
  await prisma.$transaction([
    prisma.contact.update({
      where: { id: contactId },
      data: {
        objectedAt: contact.objectedAt ?? new Date(),
        ...(contact.newsletter === "ZAPISANY" || contact.newsletter === "KANDYDAT"
          ? { newsletter: "WYPISANY", newsletterWithdrawnAt: new Date() }
          : {}),
      },
    }),
    // Sekwencje w toku kończą się odmową — nikt nie wyśle kolejnego kroku.
    prisma.outreachSequence.updateMany({
      where: { contactId, outcome: "W_TOKU" },
      data: { outcome: "ODMOWA", outcomeAt: new Date() },
    }),
  ]);
  await suppress(contact.email, "SPRZECIW", actorId);
  await audit(actorId, "OBJECTION", "contact", contactId);
}

// ── Anonimizacja (art. 17) ───────────────────────────────────────────────────

/**
 * Zastępuje dane osobowe znacznikami. Zostaje: przypisanie do klienta, szanse, etapy,
 * daty — bez nich lejek i KPI z przeszłości by się zmieniły („historia się nie zmienia”).
 * Znika: imię i nazwisko, stanowisko, e-mail, telefon, LinkedIn, notatki oraz opisy
 * aktywności i notatki sekwencji, w których mogły paść szczegóły o osobie.
 */
export async function anonymizeContact(contactId: string, actorId: string) {
  const contact = await prisma.contact.findUnique({ where: { id: contactId } });
  if (!contact) throw new ApiError(404, "Nie znaleziono osoby");
  if (contact.anonymizedAt) throw new ApiError(409, "Dane tej osoby zostały już usunięte");

  await suppress(contact.email, "USUNIECIE", actorId);
  const activities = await prisma.activity.findMany({ where: { contactId }, select: { id: true, kind: true } });

  await prisma.$transaction([
    ...activities.map((a) =>
      prisma.activity.update({
        where: { id: a.id },
        data: { title: `${labelOf(ACTIVITY_KIND_LABEL, a.kind)} — osoba usunięta (RODO)`, description: null, outcome: null },
      }),
    ),
    // Notatki do spotkań i telefonów z tą osobą mogą opisywać ją samą.
    prisma.note.deleteMany({ where: { activityId: { in: activities.map((a) => a.id) } } }),
    prisma.outreachSequence.updateMany({ where: { contactId }, data: { notes: null } }),
    // Opis źródła szansy z outreachu zawiera imię i nazwisko („Sekwencja LinkedIn: …”).
    prisma.opportunity.updateMany({
      where: { OR: [{ contactId }, { outreach: { is: { contactId } } }] },
      data: { sourceDetail: null },
    }),
    prisma.outreachSequence.updateMany({
      where: { contactId, outcome: "W_TOKU" },
      data: { outcome: "ODMOWA", outcomeAt: new Date() },
    }),
    prisma.contact.update({
      where: { id: contactId },
      data: {
        fullName: ANONYMIZED_NAME,
        position: null,
        email: null,
        phone: null,
        linkedinUrl: null,
        notes: null,
        isPrimary: false,
        isActive: false,
        newsletter: "BRAK",
        newsletterConsentAt: null,
        newsletterConsentSource: null,
        newsletterWithdrawnAt: null,
        dataSource: null,
        anonymizedAt: new Date(),
      },
    }),
  ]);
  await audit(actorId, "ANONYMIZE", "contact", contactId, { activities: activities.length });
}

export async function anonymizePartner(partnerId: string, actorId: string) {
  const partner = await prisma.referralPartner.findUnique({ where: { id: partnerId } });
  if (!partner) throw new ApiError(404, "Nie znaleziono partnera");
  if (partner.anonymizedAt) throw new ApiError(409, "Dane tej osoby zostały już usunięte");

  await suppress(partner.email, "USUNIECIE", actorId);
  const activities = await prisma.activity.findMany({ where: { partnerId }, select: { id: true, kind: true } });
  await prisma.$transaction([
    ...activities.map((a) =>
      prisma.activity.update({
        where: { id: a.id },
        data: { title: `${labelOf(ACTIVITY_KIND_LABEL, a.kind)} — osoba usunięta (RODO)`, description: null, outcome: null },
      }),
    ),
    prisma.note.deleteMany({ where: { activityId: { in: activities.map((a) => a.id) } } }),
    // Nazwa polecającego w opisie źródła szansy też jest daną osobową.
    prisma.opportunity.updateMany({ where: { referralPartnerId: partnerId }, data: { sourceDetail: null } }),
    prisma.referralPartner.update({
      where: { id: partnerId },
      data: {
        fullName: ANONYMIZED_NAME,
        email: null,
        phone: null,
        notes: null,
        isActive: false,
        dataSource: null,
        anonymizedAt: new Date(),
      },
    }),
  ]);
  await audit(actorId, "ANONYMIZE", "partner", partnerId, { activities: activities.length });
}

/**
 * Konto byłego pracownika: dezaktywacja, usunięcie hasła i 2FA, zastąpienie danych.
 * Próby logowania kasujemy PRZED podmianą adresu — są kluczowane e-mailem.
 */
export async function anonymizeUser(userId: string, actorId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new ApiError(404, "Nie znaleziono konta");
  if (user.id === actorId) throw new ApiError(409, "Nie można usunąć własnego konta");
  if (user.isActive) throw new ApiError(409, "Najpierw dezaktywuj konto");
  if (user.anonymizedAt) throw new ApiError(409, "Konto zostało już zanonimizowane");

  const tag = user.id.slice(-6);
  await prisma.$transaction([
    prisma.loginAttempt.deleteMany({ where: { email: user.email } }),
    prisma.user.update({
      where: { id: userId },
      data: {
        fullName: `Były pracownik ${tag}`,
        email: `usuniete-${user.id}@anonim.invalid`,
        position: null,
        passwordHash: null,
        totpSecret: null,
        totpPendingSecret: null,
        totpEnabledAt: null,
        totpLastStep: null,
        recoveryCodes: [],
        sessionVersion: { increment: 1 },
        anonymizedAt: new Date(),
      },
    }),
  ]);
  await audit(actorId, "ANONYMIZE", "user", userId);
}

// ── Eksport (art. 15 i 20) ───────────────────────────────────────────────────

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** Informacje, które art. 15 ust. 1 każe dołączyć do kopii danych. */
function article15Info(extra: { purpose: string; legalBasis: string; source: string | null; retention: string }) {
  return {
    administrator: { nazwa: COMPANY.legalName, adres: COMPANY.address, kontakt: COMPANY.privacyEmail },
    cel_przetwarzania: extra.purpose,
    podstawa_prawna: extra.legalBasis,
    zrodlo_danych: extra.source ?? "nie odnotowano",
    odbiorcy: "Dostawca hostingu (Render Services, Inc., serwery we Frankfurcie, UE) jako podmiot przetwarzający.",
    okres_przechowywania: extra.retention,
    prawa:
      "Dostęp, sprostowanie, usunięcie, ograniczenie przetwarzania, przeniesienie danych, sprzeciw (art. 15–21 RODO); skarga do Prezesa UODO, ul. Stawki 2, 00-193 Warszawa.",
    zautomatyzowane_decyzje: "Brak — nie podejmujemy decyzji wyłącznie automatycznie ani nie profilujemy.",
  };
}

export async function exportContact(contactId: string, actorId: string) {
  const c = await prisma.contact.findUnique({
    where: { id: contactId },
    include: {
      client: { select: { name: true } },
      activities: {
        select: {
          kind: true,
          title: true,
          description: true,
          dueAt: true,
          completedAt: true,
          outcome: true,
          notes: { select: { body: true, createdAt: true } },
        },
      },
      outreach: true,
      // Wszystkie leady, z którymi osoba jest powiązana (osoba główna jest na tej liście też)
      leadLinks: { select: { opportunity: { select: { title: true, stage: true, leadDate: true, closedAt: true, contactId: true } } } },
      privacyRequests: { select: { kind: true, receivedAt: true, status: true, resolvedAt: true } },
    },
  });
  if (!c) throw new ApiError(404, "Nie znaleziono osoby");
  await audit(actorId, "EXPORT", "contact", contactId);

  return {
    wygenerowano: new Date().toISOString(),
    informacja: article15Info({
      purpose: "Nawiązanie i prowadzenie współpracy biznesowej z organizacją, którą Pani/Pan reprezentuje; marketing bezpośredni usług pracowni.",
      legalBasis: labelOf(LEGAL_BASIS_LABEL, c.legalBasis) + " — art. 6 ust. 1 RODO",
      source: c.dataSource ? labelOf(DATA_SOURCE_LABEL, c.dataSource) : null,
      retention: `Do ${RETENTION.prospectContactMonths} miesięcy od ostatniego kontaktu, a przy zawartej umowie do ${RETENTION.clientContactMonths / 12} lat (przedawnienie roszczeń); do czasu sprzeciwu — wtedy wcześniej.`,
    }),
    dane_osobowe: {
      imie_i_nazwisko: c.fullName,
      stanowisko: c.position,
      organizacja: c.client.name,
      email: c.email,
      telefon: c.phone,
      linkedin: c.linkedinUrl,
      notatki: c.notes,
      newsletter: labelOf(NEWSLETTER_STATUS_LABEL, c.newsletter),
      zgoda_na_newsletter: iso(c.newsletterConsentAt),
      wypisanie_z_newslettera: iso(c.newsletterWithdrawnAt),
      informacja_o_przetwarzaniu_przekazana: iso(c.informedAt),
      sprzeciw: iso(c.objectedAt),
      ostatni_kontakt: iso(c.lastContactAt),
      utworzono: iso(c.createdAt),
    },
    aktywnosci: c.activities.map((a) => ({
      rodzaj: labelOf(ACTIVITY_KIND_LABEL, a.kind),
      tytul: a.title,
      opis: a.description,
      termin: iso(a.dueAt),
      wykonano: iso(a.completedAt),
      wynik: a.outcome,
      notatki: a.notes.map((n) => ({ tresc: n.body, dodano: iso(n.createdAt) })),
    })),
    sekwencje_linkedin: c.outreach.map((o) => ({
      zaproszenie: iso(o.invitedAt),
      przyjecie: iso(o.acceptedAt),
      material: iso(o.valueSentAt),
      propozycja: iso(o.proposalSentAt),
      ostatni_follow_up: iso(o.finalFollowUpAt),
      wynik: o.outcome,
      notatki: o.notes,
    })),
    // Bez kwot — szacunki honorarium są informacją handlową pracowni, nie danymi osoby.
    leady: c.leadLinks.map(({ opportunity: o }) => ({
      nazwa: o.title,
      etap: labelOf(STAGE_LABEL, o.stage),
      osoba_glowna: o.contactId === c.id,
      od: iso(o.leadDate),
      zamknieto: iso(o.closedAt),
    })),
    zadania_rodo: c.privacyRequests.map((r) => ({
      rodzaj: labelOf(PRIVACY_REQUEST_KIND_LABEL, r.kind),
      wplynelo: iso(r.receivedAt),
      status: r.status,
      zamknieto: iso(r.resolvedAt),
    })),
  };
}

export async function exportPartner(partnerId: string, actorId: string) {
  const p = await prisma.referralPartner.findUnique({
    where: { id: partnerId },
    include: {
      activities: {
        select: { kind: true, title: true, description: true, dueAt: true, completedAt: true, notes: { select: { body: true, createdAt: true } } },
      },
      referrals: { select: { title: true, leadDate: true } },
    },
  });
  if (!p) throw new ApiError(404, "Nie znaleziono partnera");
  await audit(actorId, "EXPORT", "partner", partnerId);
  return {
    wygenerowano: new Date().toISOString(),
    informacja: article15Info({
      purpose: "Utrzymywanie relacji z partnerem polecającym; informacja zwrotna o poleceniach.",
      legalBasis: "Uzasadniony interes — kontakt biznesowy (art. 6 ust. 1 lit. f RODO)",
      source: p.dataSource ? labelOf(DATA_SOURCE_LABEL, p.dataSource) : null,
      retention: `Do ${RETENTION.partnerMonths} miesięcy od ostatniego kontaktu albo do sprzeciwu.`,
    }),
    dane_osobowe: {
      imie_i_nazwisko: p.fullName,
      firma: p.company,
      email: p.email,
      telefon: p.phone,
      notatki: p.notes,
      informacja_o_przetwarzaniu_przekazana: iso(p.informedAt),
      ostatni_kontakt: iso(p.lastContactAt),
      utworzono: iso(p.createdAt),
    },
    aktywnosci: p.activities.map((a) => ({
      rodzaj: labelOf(ACTIVITY_KIND_LABEL, a.kind),
      tytul: a.title,
      opis: a.description,
      termin: iso(a.dueAt),
      wykonano: iso(a.completedAt),
      notatki: a.notes.map((n) => ({ tresc: n.body, dodano: iso(n.createdAt) })),
    })),
    polecenia: p.referrals.map((r) => ({ szansa: r.title, data: iso(r.leadDate) })),
  };
}

/** Pracownik pobiera własne dane sam — to jego prawo, nie przywilej (art. 15 i 20). */
export async function exportUser(userId: string) {
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: {
      timeEntries: { select: { date: true, category: true, hours: true, note: true } },
      auditLogs: { select: { action: true, entity: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 500 },
    },
  });
  const logins = await prisma.loginAttempt.findMany({
    where: { email: u.email },
    select: { ip: true, success: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  await audit(userId, "EXPORT", "user", userId);
  return {
    wygenerowano: new Date().toISOString(),
    informacja: article15Info({
      purpose: "Konto w systemie CRM: dostęp, rozliczalność zmian, bezpieczeństwo; ewidencja czasu pracy nad sprzedażą.",
      legalBasis: "Umowa (art. 6 ust. 1 lit. b) oraz uzasadniony interes — bezpieczeństwo systemu (lit. f)",
      source: "Dane podane przez pracodawcę i przez Panią/Pana",
      retention: `Konto do zakończenia współpracy, potem anonimizacja; próby logowania ${RETENTION.loginAttemptDays} dni; dziennik zmian ${RETENTION.auditLogMonths} miesięcy.`,
    }),
    konto: {
      imie_i_nazwisko: u.fullName,
      email: u.email,
      rola: u.role,
      funkcja: u.position,
      aktywne: u.isActive,
      weryfikacja_dwuetapowa: !!u.totpEnabledAt,
      ostatnie_logowanie: iso(u.lastLoginAt),
      haslo_zmienione: iso(u.passwordChangedAt),
      utworzono: iso(u.createdAt),
    },
    proby_logowania: logins.map((l) => ({ kiedy: iso(l.createdAt), adres_ip: l.ip, udana: l.success })),
    czas_sprzedazy: u.timeEntries.map((t) => ({ data: iso(t.date), kategoria: t.category, godziny: t.hours, notatka: t.note })),
    dziennik_zmian_ostatnie_500: u.auditLogs.map((a) => ({ kiedy: iso(a.createdAt), operacja: a.action, obiekt: a.entity })),
  };
}

// ── Retencja (art. 5 ust. 1 lit. e) ──────────────────────────────────────────

function monthsAgo(months: number, now = new Date()) {
  const d = new Date(now);
  d.setMonth(d.getMonth() - months);
  return d;
}

/**
 * Osoby do przeglądu — system wskazuje, człowiek decyduje (anonimizacja albo uzasadnienie,
 * dlaczego dane są wciąż potrzebne, np. trwające rozmowy).
 */
export async function retentionReview(now = new Date()) {
  const prospectCutoff = monthsAgo(RETENTION.prospectContactMonths, now);
  const clientCutoff = monthsAgo(RETENTION.clientContactMonths, now);
  const partnerCutoff = monthsAgo(RETENTION.partnerMonths, now);
  const informCutoff = new Date(now.getTime() - RETENTION.informDays * 86_400_000);

  // Ostatni kontakt, a bez niego data dodania — osoba bez żadnego kontaktu też się „starzeje”.
  const stale = (cutoff: Date) => ({
    OR: [{ lastContactAt: { lt: cutoff } }, { lastContactAt: null, createdAt: { lt: cutoff } }],
  });
  const openOpp = { opportunities: { some: { closedAt: null } } };

  const [expiredContacts, uninformed, objected, expiredPartners] = await Promise.all([
    prisma.contact.findMany({
      where: {
        anonymizedAt: null,
        OR: [
          { client: { status: { not: "KLIENT" } }, ...stale(prospectCutoff) },
          { client: { status: "KLIENT" }, ...stale(clientCutoff) },
        ],
        NOT: { client: openOpp },
      },
      select: { id: true, fullName: true, lastContactAt: true, createdAt: true, client: { select: { id: true, name: true, status: true } } },
      orderBy: { lastContactAt: { sort: "asc", nulls: "first" } },
      take: 200,
    }),
    prisma.contact.findMany({
      where: { anonymizedAt: null, informedAt: null, isActive: true, createdAt: { lt: informCutoff } },
      select: { id: true, fullName: true, createdAt: true, dataSource: true, client: { select: { id: true, name: true } } },
      orderBy: { createdAt: "asc" },
      take: 200,
    }),
    prisma.contact.findMany({
      where: { anonymizedAt: null, objectedAt: { not: null } },
      select: { id: true, fullName: true, objectedAt: true, client: { select: { id: true, name: true } } },
      orderBy: { objectedAt: "desc" },
      take: 200,
    }),
    prisma.referralPartner.findMany({
      where: { anonymizedAt: null, ...stale(partnerCutoff) },
      select: { id: true, fullName: true, company: true, lastContactAt: true, createdAt: true },
      take: 200,
    }),
  ]);

  return { expiredContacts, uninformed, objected, expiredPartners };
}

export { cleanupTechnicalData } from "@/server/services/retention";

// ── Rejestr żądań ────────────────────────────────────────────────────────────

/** Termin odpowiedzi: miesiąc od wpływu, chyba że przedłużono (art. 12 ust. 3). Liczony, nie wpisywany. */
export function requestDeadline(r: { receivedAt: Date; extendedUntil: Date | null }): Date {
  if (r.extendedUntil) return r.extendedUntil;
  const d = new Date(r.receivedAt);
  d.setMonth(d.getMonth() + 1);
  return d;
}
