-- AlterTable
ALTER TABLE "kontakty" ADD COLUMN     "anonymizedAt" TIMESTAMP(3),
ADD COLUMN     "dataSource" TEXT,
ADD COLUMN     "informedAt" TIMESTAMP(3),
ADD COLUMN     "legalBasis" TEXT NOT NULL DEFAULT 'UZASADNIONY_INTERES',
ADD COLUMN     "newsletterWithdrawnAt" TIMESTAMP(3),
ADD COLUMN     "objectedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "partnerzy_polecajacy" ADD COLUMN     "anonymizedAt" TIMESTAMP(3),
ADD COLUMN     "dataSource" TEXT,
ADD COLUMN     "informedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "uzytkownicy" ADD COLUMN     "anonymizedAt" TIMESTAMP(3),
ADD COLUMN     "passwordChangedAt" TIMESTAMP(3),
ADD COLUMN     "recoveryCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "totpEnabledAt" TIMESTAMP(3),
ADD COLUMN     "totpLastStep" INTEGER,
ADD COLUMN     "totpPendingSecret" TEXT,
ADD COLUMN     "totpSecret" TEXT;

-- CreateTable
CREATE TABLE "zadania_rodo" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "requesterName" TEXT NOT NULL,
    "requesterEmail" TEXT,
    "channel" TEXT NOT NULL DEFAULT 'EMAIL',
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "extendedUntil" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'NOWE',
    "resolvedAt" TIMESTAMP(3),
    "resolution" TEXT,
    "notes" TEXT,
    "contactId" TEXT,
    "partnerId" TEXT,
    "handledById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "zadania_rodo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lista_wykluczen" (
    "id" TEXT NOT NULL,
    "emailHash" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lista_wykluczen_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "zadania_rodo_status_receivedAt_idx" ON "zadania_rodo"("status", "receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "lista_wykluczen_emailHash_key" ON "lista_wykluczen"("emailHash");

-- AddForeignKey
ALTER TABLE "zadania_rodo" ADD CONSTRAINT "zadania_rodo_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "kontakty"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zadania_rodo" ADD CONSTRAINT "zadania_rodo_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "partnerzy_polecajacy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zadania_rodo" ADD CONSTRAINT "zadania_rodo_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ═══════════════════════════════════════════════════════════════════════════
--  Ograniczenia CHECK — ostatnia linia obrony słowników RODO.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE "kontakty" ADD CONSTRAINT "kontakty_podstawa_check"
  CHECK ("legalBasis" IN ('UZASADNIONY_INTERES', 'ZGODA', 'UMOWA'));

-- Zanonimizowany kontakt nie może mieć danych kontaktowych.
ALTER TABLE "kontakty" ADD CONSTRAINT "kontakty_anonimizacja_check"
  CHECK ("anonymizedAt" IS NULL OR ("email" IS NULL AND "phone" IS NULL AND "linkedinUrl" IS NULL AND "notes" IS NULL));

ALTER TABLE "partnerzy_polecajacy" ADD CONSTRAINT "partnerzy_anonimizacja_check"
  CHECK ("anonymizedAt" IS NULL OR ("email" IS NULL AND "phone" IS NULL AND "notes" IS NULL));

ALTER TABLE "zadania_rodo" ADD CONSTRAINT "zadania_rodo_rodzaj_check"
  CHECK ("kind" IN ('DOSTEP', 'SPROSTOWANIE', 'USUNIECIE', 'OGRANICZENIE', 'SPRZECIW', 'PRZENOSZENIE', 'COFNIECIE_ZGODY'));

ALTER TABLE "zadania_rodo" ADD CONSTRAINT "zadania_rodo_status_check"
  CHECK ("status" IN ('NOWE', 'W_TOKU', 'ZREALIZOWANE', 'ODRZUCONE'));

ALTER TABLE "zadania_rodo" ADD CONSTRAINT "zadania_rodo_kanal_check"
  CHECK ("channel" IN ('EMAIL', 'TELEFON', 'PISMO', 'OSOBISCIE', 'INNE'));

-- Przedłużenie terminu najwyżej o dwa miesiące ponad podstawowy miesiąc (art. 12 ust. 3).
ALTER TABLE "zadania_rodo" ADD CONSTRAINT "zadania_rodo_przedluzenie_check"
  CHECK ("extendedUntil" IS NULL OR ("extendedUntil" > "receivedAt" AND "extendedUntil" <= "receivedAt" + INTERVAL '3 months'));

-- Zamknięte żądanie ma datę zamknięcia i opis odpowiedzi.
ALTER TABLE "zadania_rodo" ADD CONSTRAINT "zadania_rodo_zamkniecie_check"
  CHECK ("status" NOT IN ('ZREALIZOWANE', 'ODRZUCONE') OR ("resolvedAt" IS NOT NULL AND "resolution" IS NOT NULL));

ALTER TABLE "lista_wykluczen" ADD CONSTRAINT "lista_wykluczen_powod_check"
  CHECK ("reason" IN ('SPRZECIW', 'USUNIECIE'));

ALTER TABLE "uzytkownicy" ADD CONSTRAINT "uzytkownicy_wersja_sesji_check"
  CHECK ("sessionVersion" >= 0);
