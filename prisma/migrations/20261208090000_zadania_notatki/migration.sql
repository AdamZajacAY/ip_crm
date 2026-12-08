-- Zadania cykliczne, archiwum, notatki i konwersja wygranej szansy na klienta.

-- AlterTable
ALTER TABLE "aktywnosci" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "recurrence" TEXT,
ADD COLUMN     "recurrenceUntil" TIMESTAMP(3),
ADD COLUMN     "seriesId" TEXT;

-- AlterTable
ALTER TABLE "szanse" ADD COLUMN     "convertedAt" TIMESTAMP(3),
ADD COLUMN     "convertedById" TEXT;

-- CreateTable
CREATE TABLE "notatki" (
    "id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "authorId" TEXT,
    "activityId" TEXT,
    "opportunityId" TEXT,
    "clientId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notatki_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notatki_activityId_idx" ON "notatki"("activityId");

-- CreateIndex
CREATE INDEX "notatki_opportunityId_idx" ON "notatki"("opportunityId");

-- CreateIndex
CREATE INDEX "notatki_clientId_idx" ON "notatki"("clientId");

-- CreateIndex
CREATE INDEX "aktywnosci_seriesId_idx" ON "aktywnosci"("seriesId");

-- AddForeignKey
ALTER TABLE "szanse" ADD CONSTRAINT "szanse_convertedById_fkey" FOREIGN KEY ("convertedById") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notatki" ADD CONSTRAINT "notatki_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notatki" ADD CONSTRAINT "notatki_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "aktywnosci"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notatki" ADD CONSTRAINT "notatki_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "szanse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notatki" ADD CONSTRAINT "notatki_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "klienci"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Notatka należy dokładnie do jednego: aktywności, szansy albo klienta — i nie jest pusta.
ALTER TABLE "notatki" ADD CONSTRAINT "notatki_cel_check"
  CHECK (num_nonnulls("activityId", "opportunityId", "clientId") = 1);
ALTER TABLE "notatki" ADD CONSTRAINT "notatki_tresc_check"
  CHECK (length(btrim("body")) > 0);

-- Powtarzanie ze słownika i tylko z terminem; „powtarzaj do” tylko przy powtarzaniu.
ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_powtarzanie_check"
  CHECK ("recurrence" IS NULL OR ("recurrence" IN ('DZIENNIE', 'TYGODNIOWO', 'CO_2_TYGODNIE', 'MIESIECZNIE', 'KWARTALNIE') AND "dueAt" IS NOT NULL));
ALTER TABLE "aktywnosci" ADD CONSTRAINT "aktywnosci_powtarzanie_do_check"
  CHECK ("recurrenceUntil" IS NULL OR "recurrence" IS NOT NULL);

-- Konwersja na klienta tylko dla wygranej szansy.
ALTER TABLE "szanse" ADD CONSTRAINT "szanse_konwersja_check"
  CHECK ("convertedAt" IS NULL OR "stage" = 'UMOWA');
