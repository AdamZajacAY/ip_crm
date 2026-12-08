-- CreateTable
CREATE TABLE "osoby_leadow" (
    "opportunityId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "osoby_leadow_pkey" PRIMARY KEY ("opportunityId","contactId")
);

-- CreateIndex
CREATE INDEX "osoby_leadow_contactId_idx" ON "osoby_leadow"("contactId");

-- AddForeignKey
ALTER TABLE "osoby_leadow" ADD CONSTRAINT "osoby_leadow_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "szanse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "osoby_leadow" ADD CONSTRAINT "osoby_leadow_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "kontakty"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Osoba główna każdego leada jest też jego osobą powiązaną.
INSERT INTO "osoby_leadow" ("opportunityId", "contactId")
SELECT "id", "contactId" FROM "szanse" WHERE "contactId" IS NOT NULL
ON CONFLICT DO NOTHING;
