-- CreateTable
CREATE TABLE "budzety" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "targetMargin" DOUBLE PRECISION NOT NULL DEFAULT 0.15,
    "openingCash" DOUBLE PRECISION,
    "extraDelayMonths" INTEGER NOT NULL DEFAULT 0,
    "subcontractorShare" DOUBLE PRECISION NOT NULL DEFAULT 0.15,
    "employerOnCost" DOUBLE PRECISION NOT NULL DEFAULT 0.22,
    "raisePct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "raiseFromMonth" INTEGER NOT NULL DEFAULT 1,
    "bonusPayMonth" INTEGER NOT NULL DEFAULT 12,
    "priorBonuses" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "priorBonusMonth" INTEGER NOT NULL DEFAULT 3,
    "sourceKind" TEXT,
    "sourceName" TEXT,
    "importedAt" TIMESTAMP(3),
    "importedById" TEXT,
    "importNotes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budzety_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budzet_projekty" (
    "id" TEXT NOT NULL,
    "budgetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "product" TEXT NOT NULL DEFAULT 'PROJEKT',
    "contractValue" DOUBLE PRECISION,
    "probability" DOUBLE PRECISION NOT NULL,
    "delayMonths" INTEGER NOT NULL DEFAULT 0,
    "payments" DOUBLE PRECISION[],
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,

    CONSTRAINT "budzet_projekty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budzet_zespol" (
    "id" TEXT NOT NULL,
    "budgetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "contractForm" TEXT NOT NULL,
    "monthlyPay" DOUBLE PRECISION NOT NULL,
    "startMonth" INTEGER NOT NULL DEFAULT 1,
    "bonusPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "employerCostMonthly" DOUBLE PRECISION,

    CONSTRAINT "budzet_zespol_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budzet_koszty_stale" (
    "id" TEXT NOT NULL,
    "budgetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "monthlyAmount" DOUBLE PRECISION NOT NULL,
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "budzet_koszty_stale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budzet_wykonanie" (
    "id" TEXT NOT NULL,
    "budgetId" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "category" TEXT,
    "amount" DOUBLE PRECISION NOT NULL,
    "description" TEXT,

    CONSTRAINT "budzet_wykonanie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "synchronizacja_dysk" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "fileId" TEXT NOT NULL,
    "fileName" TEXT,
    "mimeType" TEXT,
    "driveModifiedAt" TIMESTAMP(3),
    "keepNames" BOOLEAN NOT NULL DEFAULT false,
    "lastSyncAt" TIMESTAMP(3),
    "lastStatus" TEXT,
    "lastError" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "synchronizacja_dysk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "budzety_year_key" ON "budzety"("year");

-- CreateIndex
CREATE INDEX "budzet_projekty_budgetId_position_idx" ON "budzet_projekty"("budgetId", "position");

-- CreateIndex
CREATE INDEX "budzet_zespol_budgetId_position_idx" ON "budzet_zespol"("budgetId", "position");

-- CreateIndex
CREATE INDEX "budzet_koszty_stale_budgetId_position_idx" ON "budzet_koszty_stale"("budgetId", "position");

-- CreateIndex
CREATE INDEX "budzet_wykonanie_budgetId_month_idx" ON "budzet_wykonanie"("budgetId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "synchronizacja_dysk_year_key" ON "synchronizacja_dysk"("year");

-- AddForeignKey
ALTER TABLE "budzety" ADD CONSTRAINT "budzety_importedById_fkey" FOREIGN KEY ("importedById") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budzet_projekty" ADD CONSTRAINT "budzet_projekty_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "budzety"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budzet_zespol" ADD CONSTRAINT "budzet_zespol_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "budzety"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budzet_koszty_stale" ADD CONSTRAINT "budzet_koszty_stale_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "budzety"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budzet_wykonanie" ADD CONSTRAINT "budzet_wykonanie_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "budzety"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "synchronizacja_dysk" ADD CONSTRAINT "synchronizacja_dysk_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ═══════════════════════════════════════════════════════════════════════════
--  Ograniczenia CHECK — Prisma ich nie wyraża, więc żyją wyłącznie tutaj.
--  Importer odrzuca takie dane wcześniej z czytelnym komunikatem; to jest siatka
--  bezpieczeństwa na wypadek błędu w kodzie.
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE "budzety" ADD CONSTRAINT "budzety_rok_chk" CHECK ("year" BETWEEN 2000 AND 2100);
ALTER TABLE "budzety" ADD CONSTRAINT "budzety_miesiace_chk"
  CHECK ("raiseFromMonth" BETWEEN 1 AND 12 AND "bonusPayMonth" BETWEEN 1 AND 12 AND "priorBonusMonth" BETWEEN 1 AND 12);
ALTER TABLE "budzety" ADD CONSTRAINT "budzety_udzialy_chk"
  CHECK ("targetMargin" < 1 AND "subcontractorShare" BETWEEN 0 AND 1 AND "employerOnCost" BETWEEN 0 AND 1
         AND "raisePct" > -1 AND "extraDelayMonths" BETWEEN 0 AND 12 AND "priorBonuses" >= 0);

ALTER TABLE "budzet_projekty" ADD CONSTRAINT "budzet_projekty_status_chk"
  CHECK ("status" IN ('ZREALIZOWANY', 'W_REALIZACJI', 'NOWY'));
ALTER TABLE "budzet_projekty" ADD CONSTRAINT "budzet_projekty_produkt_chk"
  CHECK ("product" IN ('PROJEKT', 'NADZOR_AUTORSKI', 'ANALIZA', 'INNE'));
ALTER TABLE "budzet_projekty" ADD CONSTRAINT "budzet_projekty_liczby_chk"
  CHECK ("probability" BETWEEN 0 AND 1 AND "delayMonths" BETWEEN 0 AND 12
         AND ("contractValue" IS NULL OR "contractValue" >= 0) AND cardinality("payments") = 12);

ALTER TABLE "budzet_zespol" ADD CONSTRAINT "budzet_zespol_forma_chk"
  CHECK ("contractForm" IN ('UOP', 'UOP_UOD', 'UOD', 'B2B'));
ALTER TABLE "budzet_zespol" ADD CONSTRAINT "budzet_zespol_liczby_chk"
  CHECK ("monthlyPay" >= 0 AND "startMonth" BETWEEN 1 AND 12 AND "bonusPct" BETWEEN 0 AND 1
         AND ("employerCostMonthly" IS NULL OR "employerCostMonthly" >= 0));

ALTER TABLE "budzet_koszty_stale" ADD CONSTRAINT "budzet_koszty_stale_kategoria_chk"
  CHECK ("category" IN ('BIURO', 'LICENCJE', 'AUTO', 'KSIEGOWOSC', 'MARKETING', 'POZOSTALE'));

ALTER TABLE "budzet_wykonanie" ADD CONSTRAINT "budzet_wykonanie_chk"
  CHECK ("month" BETWEEN 1 AND 12 AND "kind" IN ('WPLYW', 'WYDATEK') AND "amount" >= 0);

ALTER TABLE "synchronizacja_dysk" ADD CONSTRAINT "synchronizacja_dysk_status_chk"
  CHECK ("lastStatus" IS NULL OR "lastStatus" IN ('ZAKTUALIZOWANO', 'BEZ_ZMIAN', 'BLAD'));
