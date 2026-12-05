-- CreateTable
CREATE TABLE "uzytkownicy" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "passwordHash" TEXT,
    "role" TEXT NOT NULL DEFAULT 'ARCHITEKT',
    "position" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "uzytkownicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proby_logowania" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proby_logowania_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dziennik_audytu" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "meta" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dziennik_audytu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "klienci" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "segment" TEXT NOT NULL,
    "orgType" TEXT NOT NULL DEFAULT 'INNY',
    "status" TEXT NOT NULL DEFAULT 'CEL',
    "onTargetList" BOOLEAN NOT NULL DEFAULT false,
    "region" TEXT,
    "city" TEXT,
    "address" TEXT,
    "website" TEXT,
    "nip" TEXT,
    "investmentsPerYear" INTEGER,
    "notes" TEXT,
    "ownerId" TEXT,
    "lastContactAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "klienci_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kontakty" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "position" TEXT,
    "decisionRole" TEXT NOT NULL DEFAULT 'INNY',
    "email" TEXT,
    "phone" TEXT,
    "linkedinUrl" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "newsletter" TEXT NOT NULL DEFAULT 'BRAK',
    "newsletterConsentAt" TIMESTAMP(3),
    "newsletterConsentSource" TEXT,
    "lastContactAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kontakty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "szanse" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "contactId" TEXT,
    "path" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceDetail" TEXT,
    "referralPartnerId" TEXT,
    "eventId" TEXT,
    "leadDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ownerId" TEXT,
    "teamLeadId" TEXT,
    "projectType" TEXT,
    "location" TEXT,
    "plotArea" DOUBLE PRECISION,
    "needs" TEXT,
    "value" DOUBLE PRECISION,
    "investorBudget" DOUBLE PRECISION,
    "expectedCloseDate" TIMESTAMP(3),
    "procedure" TEXT,
    "announcementSource" TEXT,
    "announcementUrl" TEXT,
    "submissionDeadline" TIMESTAMP(3),
    "conditions" TEXT,
    "referralThankedAt" TIMESTAMP(3),
    "referralFeedbackAt" TIMESTAMP(3),
    "winFactors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lossFactors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "decisionNote" TEXT,
    "closedAt" TIMESTAMP(3),
    "hasAdvance" BOOLEAN NOT NULL DEFAULT false,
    "hasStagedPayments" BOOLEAN NOT NULL DEFAULT false,
    "projectCardDone" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "szanse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historia_etapow" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "fromStage" TEXT,
    "toStage" TEXT NOT NULL,
    "changedById" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historia_etapow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "karty_go_no_go" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "scores" JSONB NOT NULL,
    "notes" TEXT,
    "assessedById" TEXT,
    "assessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "boardDecision" TEXT,
    "boardNote" TEXT,
    "boardDecidedById" TEXT,
    "boardDecidedAt" TIMESTAMP(3),

    CONSTRAINT "karty_go_no_go_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aktywnosci" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "clientId" TEXT,
    "contactId" TEXT,
    "opportunityId" TEXT,
    "partnerId" TEXT,
    "eventId" TEXT,
    "ownerId" TEXT NOT NULL,
    "createdById" TEXT,
    "dueAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "hasTime" BOOLEAN NOT NULL DEFAULT false,
    "location" TEXT,
    "newContact" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" TIMESTAMP(3),
    "outcome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aktywnosci_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "partnerzy_polecajacy" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "company" TEXT,
    "type" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "ownerId" TEXT,
    "lastContactAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "partnerzy_polecajacy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "odbiory_referencje" (
    "id" TEXT NOT NULL,
    "projectName" TEXT NOT NULL,
    "clientId" TEXT,
    "projectType" TEXT,
    "handoverDate" TIMESTAMP(3) NOT NULL,
    "projectManagerId" TEXT,
    "referenceStatus" TEXT NOT NULL DEFAULT 'DO_PROSBY',
    "referenceRequestedAt" TIMESTAMP(3),
    "referenceReceivedAt" TIMESTAMP(3),
    "publicationConsent" BOOLEAN NOT NULL DEFAULT false,
    "documentUrl" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "odbiory_referencje_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sekwencje_outreach" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "ownerId" TEXT,
    "invitedAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "valueSentAt" TIMESTAMP(3),
    "valueAsset" TEXT,
    "proposalSentAt" TIMESTAMP(3),
    "proposalType" TEXT,
    "finalFollowUpAt" TIMESTAMP(3),
    "outcome" TEXT NOT NULL DEFAULT 'W_TOKU',
    "outcomeAt" TIMESTAMP(3),
    "opportunityId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sekwencje_outreach_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "publikacje" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "pillar" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'POST',
    "status" TEXT NOT NULL DEFAULT 'POMYSL',
    "plannedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "url" TEXT,
    "authorId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "publikacje_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "newsletter_wydania" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "quarter" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PLAN',
    "topicProject" TEXT,
    "topicRegulation" TEXT,
    "topicComment" TEXT,
    "cta" TEXT,
    "sentAt" TIMESTAMP(3),
    "recipients" INTEGER,
    "opens" INTEGER,
    "replies" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "newsletter_wydania_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "konferencje" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "organizer" TEXT,
    "city" TEXT,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "segments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'PLANOWANE',
    "hasTalk" BOOLEAN NOT NULL DEFAULT false,
    "talkTitle" TEXT,
    "meetingsPlanned" INTEGER,
    "followUpDoneAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "konferencje_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "czas_sprzedazy" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "category" TEXT NOT NULL,
    "hours" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "czas_sprzedazy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cele_kpi" (
    "key" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cele_kpi_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "uzytkownicy_email_key" ON "uzytkownicy"("email");

-- CreateIndex
CREATE INDEX "uzytkownicy_role_isActive_idx" ON "uzytkownicy"("role", "isActive");

-- CreateIndex
CREATE INDEX "proby_logowania_email_ip_createdAt_idx" ON "proby_logowania"("email", "ip", "createdAt");

-- CreateIndex
CREATE INDEX "dziennik_audytu_entity_entityId_idx" ON "dziennik_audytu"("entity", "entityId");

-- CreateIndex
CREATE INDEX "dziennik_audytu_createdAt_idx" ON "dziennik_audytu"("createdAt");

-- CreateIndex
CREATE INDEX "klienci_segment_status_idx" ON "klienci"("segment", "status");

-- CreateIndex
CREATE INDEX "klienci_onTargetList_idx" ON "klienci"("onTargetList");

-- CreateIndex
CREATE INDEX "kontakty_clientId_idx" ON "kontakty"("clientId");

-- CreateIndex
CREATE INDEX "kontakty_newsletter_idx" ON "kontakty"("newsletter");

-- CreateIndex
CREATE INDEX "szanse_path_stage_idx" ON "szanse"("path", "stage");

-- CreateIndex
CREATE INDEX "szanse_clientId_idx" ON "szanse"("clientId");

-- CreateIndex
CREATE INDEX "szanse_source_leadDate_idx" ON "szanse"("source", "leadDate");

-- CreateIndex
CREATE INDEX "historia_etapow_opportunityId_idx" ON "historia_etapow"("opportunityId");

-- CreateIndex
CREATE INDEX "historia_etapow_toStage_changedAt_idx" ON "historia_etapow"("toStage", "changedAt");

-- CreateIndex
CREATE UNIQUE INDEX "karty_go_no_go_opportunityId_key" ON "karty_go_no_go"("opportunityId");

-- CreateIndex
CREATE INDEX "aktywnosci_ownerId_completedAt_idx" ON "aktywnosci"("ownerId", "completedAt");

-- CreateIndex
CREATE INDEX "aktywnosci_dueAt_idx" ON "aktywnosci"("dueAt");

-- CreateIndex
CREATE INDEX "aktywnosci_clientId_idx" ON "aktywnosci"("clientId");

-- CreateIndex
CREATE INDEX "aktywnosci_opportunityId_idx" ON "aktywnosci"("opportunityId");

-- CreateIndex
CREATE INDEX "odbiory_referencje_handoverDate_idx" ON "odbiory_referencje"("handoverDate");

-- CreateIndex
CREATE UNIQUE INDEX "sekwencje_outreach_opportunityId_key" ON "sekwencje_outreach"("opportunityId");

-- CreateIndex
CREATE INDEX "sekwencje_outreach_invitedAt_idx" ON "sekwencje_outreach"("invitedAt");

-- CreateIndex
CREATE INDEX "sekwencje_outreach_outcome_idx" ON "sekwencje_outreach"("outcome");

-- CreateIndex
CREATE INDEX "publikacje_status_publishedAt_idx" ON "publikacje"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "konferencje_startDate_idx" ON "konferencje"("startDate");

-- CreateIndex
CREATE INDEX "czas_sprzedazy_userId_date_idx" ON "czas_sprzedazy"("userId", "date");

-- CreateIndex
CREATE INDEX "czas_sprzedazy_date_idx" ON "czas_sprzedazy"("date");

-- AddForeignKey
ALTER TABLE "dziennik_audytu" ADD CONSTRAINT "dziennik_audytu_userId_fkey" FOREIGN KEY ("userId") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "klienci" ADD CONSTRAINT "klienci_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kontakty" ADD CONSTRAINT "kontakty_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "klienci"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "szanse" ADD CONSTRAINT "szanse_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "klienci"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "szanse" ADD CONSTRAINT "szanse_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "kontakty"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "szanse" ADD CONSTRAINT "szanse_referralPartnerId_fkey" FOREIGN KEY ("referralPartnerId") REFERENCES "partnerzy_polecajacy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "szanse" ADD CONSTRAINT "szanse_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "konferencje"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "szanse" ADD CONSTRAINT "szanse_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "szanse" ADD CONSTRAINT "szanse_teamLeadId_fkey" FOREIGN KEY ("teamLeadId") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historia_etapow" ADD CONSTRAINT "historia_etapow_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "szanse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historia_etapow" ADD CONSTRAINT "historia_etapow_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "karty_go_no_go" ADD CONSTRAINT "karty_go_no_go_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "szanse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "karty_go_no_go" ADD CONSTRAINT "karty_go_no_go_assessedById_fkey" FOREIGN KEY ("assessedById") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "karty_go_no_go" ADD CONSTRAINT "karty_go_no_go_boardDecidedById_fkey" FOREIGN KEY ("boardDecidedById") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "klienci"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "kontakty"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "szanse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "partnerzy_polecajacy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "konferencje"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "uzytkownicy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partnerzy_polecajacy" ADD CONSTRAINT "partnerzy_polecajacy_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odbiory_referencje" ADD CONSTRAINT "odbiory_referencje_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "klienci"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odbiory_referencje" ADD CONSTRAINT "odbiory_referencje_projectManagerId_fkey" FOREIGN KEY ("projectManagerId") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sekwencje_outreach" ADD CONSTRAINT "sekwencje_outreach_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "kontakty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sekwencje_outreach" ADD CONSTRAINT "sekwencje_outreach_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sekwencje_outreach" ADD CONSTRAINT "sekwencje_outreach_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "szanse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "publikacje" ADD CONSTRAINT "publikacje_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "czas_sprzedazy" ADD CONSTRAINT "czas_sprzedazy_userId_fkey" FOREIGN KEY ("userId") REFERENCES "uzytkownicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cele_kpi" ADD CONSTRAINT "cele_kpi_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ═══════════════════════════════════════════════════════════════════════════
--  Ograniczenia CHECK — Prisma ich nie wyraża, więc żyją wyłącznie tutaj.
--  Ostatnia linia obrony, gdyby kod kiedyś przepuścił błąd.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE "klienci" ADD CONSTRAINT "klienci_segment_check"
  CHECK ("segment" IN ('A', 'B', 'C', 'D'));

ALTER TABLE "szanse" ADD CONSTRAINT "szanse_sciezka_check"
  CHECK ("path" IN ('FORMALNA', 'RELACYJNA'));

-- Etap musi należeć do ścieżki szansy.
ALTER TABLE "szanse" ADD CONSTRAINT "szanse_etap_check"
  CHECK (
    ("path" = 'FORMALNA' AND "stage" IN ('MONITORING', 'ANALIZA_WARUNKOW', 'GO_NO_GO', 'OFERTA_KONKURS', 'WYNIK', 'UMOWA', 'PRZEGRANA', 'REZYGNACJA'))
    OR
    ("path" = 'RELACYJNA' AND "stage" IN ('LEAD', 'ROZMOWA', 'GO_NO_GO', 'ANALIZA_CHLONNOSCI', 'OFERTA_NEGOCJACJE', 'UMOWA', 'PRZEGRANA', 'REZYGNACJA'))
  );

-- Szansa zamknięta ma datę zamknięcia, otwarta jej nie ma.
ALTER TABLE "szanse" ADD CONSTRAINT "szanse_zamkniecie_check"
  CHECK (("stage" IN ('UMOWA', 'PRZEGRANA', 'REZYGNACJA')) = ("closedAt" IS NOT NULL));

-- Rezygnacja po karcie go/no-go zawsze z powodem w CRM.
ALTER TABLE "szanse" ADD CONSTRAINT "szanse_rezygnacja_powod_check"
  CHECK ("stage" <> 'REZYGNACJA' OR length(coalesce("decisionNote", '')) > 0);

ALTER TABLE "szanse" ADD CONSTRAINT "szanse_kwoty_check"
  CHECK (("value" IS NULL OR "value" >= 0) AND ("investorBudget" IS NULL OR "investorBudget" >= 0));

ALTER TABLE "karty_go_no_go" ADD CONSTRAINT "karty_decyzja_zarzadu_check"
  CHECK ("boardDecision" IS NULL OR "boardDecision" IN ('GO', 'NO_GO'));

ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_rodzaj_check"
  CHECK ("kind" IN ('SPOTKANIE', 'ROZMOWA', 'FOLLOW_UP', 'ZADANIE'));

-- Spotkanie i rozmowa mają datę; „od" nie później niż „do".
ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_spotkanie_data_check"
  CHECK ("kind" NOT IN ('SPOTKANIE', 'ROZMOWA') OR "dueAt" IS NOT NULL);
ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_od_do_check"
  CHECK ("endAt" IS NULL OR ("dueAt" IS NOT NULL AND "dueAt" <= "endAt"));

ALTER TABLE "czas_sprzedazy" ADD CONSTRAINT "czas_godziny_check"
  CHECK ("hours" > 0 AND "hours" <= 24);

ALTER TABLE "publikacje" ADD CONSTRAINT "publikacje_opublikowana_check"
  CHECK ("status" <> 'OPUBLIKOWANA' OR "publishedAt" IS NOT NULL);

ALTER TABLE "newsletter_wydania" ADD CONSTRAINT "newsletter_wyslany_check"
  CHECK ("status" <> 'WYSLANY' OR "sentAt" IS NOT NULL);

ALTER TABLE "kontakty" ADD CONSTRAINT "kontakty_newsletter_check"
  CHECK ("newsletter" IN ('BRAK', 'KANDYDAT', 'ZAPISANY', 'WYPISANY'));
-- Subskrybent bez daty zgody to subskrybent bez zgody.
ALTER TABLE "kontakty" ADD CONSTRAINT "kontakty_zgoda_check"
  CHECK ("newsletter" <> 'ZAPISANY' OR "newsletterConsentAt" IS NOT NULL);

ALTER TABLE "sekwencje_outreach" ADD CONSTRAINT "outreach_kroki_check"
  CHECK (
    ("acceptedAt" IS NULL OR "acceptedAt" >= "invitedAt")
    AND ("valueSentAt" IS NULL OR "valueSentAt" >= "invitedAt")
    AND ("proposalSentAt" IS NULL OR "proposalSentAt" >= "invitedAt")
    AND ("finalFollowUpAt" IS NULL OR "finalFollowUpAt" >= "invitedAt")
  );
