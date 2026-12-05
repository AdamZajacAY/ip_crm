-- Finanse: nowe kategorie kosztów stałych i budżety kategorii ustalane przez zarząd.
-- Słowniki: src/lib/finance/dict.ts (COST_CATEGORIES, BUDGET_LINES, BUDGET_DISTRIBUTIONS).

-- ── 1. Koszty stałe: z 6 sekcji arkusza na 9 kategorii ─────────────────────────
-- Pozycja trafia do kategorii po nazwie (jak matchCostCategory), a gdy nazwa nic nie mówi — po
-- dawnej sekcji. Kolejność warunków jak w kodzie: „polisa auto” to samochody, „AutoCad” to program.
ALTER TABLE "budzet_koszty_stale" DROP CONSTRAINT "budzet_koszty_stale_kategoria_chk";

UPDATE "budzet_koszty_stale" SET "category" = CASE
  WHEN "name" ~* '(kredyt|\yrat[ay]?\y|pożyczk|pozyczk|odsetk)' THEN 'KREDYTY'
  WHEN "name" ~* '(\yauto\y|samoch|paliw|\ybmw|volvo|\yaudi|skoda|toyota|opon)' THEN 'SAMOCHODY'
  WHEN "name" ~* '(ubezpiecz|polis|\yoc\y)' THEN 'UBEZPIECZENIA'
  WHEN "name" ~* '(benefit|multisport|medicover|luxmed|jedzeni|wyżywien|wyzywien|lunch|owoce|socjaln)' THEN 'BENEFITY'
  WHEN "name" ~* '(marketing|reklam|konkurs|szkoleni|konferencj|targi|newsletter|linkedin|social|sponsor)' THEN 'MARKETING'
  WHEN "name" ~* '(księgow|ksiegow|kadr|prawni|radca|notariu|bank|doradz|audyt|\ysp\. ?z ?o|\ysp\. ?k\y)' THEN 'OBSLUGA'
  WHEN "name" ~* '(licencj|autocad|adobe|enscape|sketchup|revit|archicad|rhino|lumion|office|microsoft|domena|hosting|serwer|chmur|dropbox|komputer|oprogramow|\yit\y)' THEN 'IT'
  WHEN "name" ~* '(najem|czynsz|lokal|\ymedia\y|prąd|prad|woda|ogrzew|magazyn|zakup|sprząt|sprzat|biur|poczt|kurier)' THEN 'BIURO'
  WHEN "category" = 'LICENCJE' THEN 'IT'
  WHEN "category" = 'AUTO' THEN 'SAMOCHODY'
  WHEN "category" = 'KSIEGOWOSC' THEN 'OBSLUGA'
  ELSE "category"
END;

ALTER TABLE "budzet_koszty_stale" ADD CONSTRAINT "budzet_koszty_stale_kategoria_chk"
  CHECK ("category" IN ('BIURO', 'IT', 'SAMOCHODY', 'OBSLUGA', 'UBEZPIECZENIA', 'BENEFITY', 'MARKETING', 'KREDYTY', 'POZOSTALE'));

-- ── 2. Budżety kategorii (decyzje zarządu) ──────────────────────────────────────
-- CreateTable
CREATE TABLE "budzet_kategorie" (
    "id" TEXT NOT NULL,
    "budgetId" TEXT NOT NULL,
    "line" TEXT NOT NULL,
    "annual" DOUBLE PRECISION NOT NULL,
    "distribution" TEXT NOT NULL DEFAULT 'PLAN',
    "note" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budzet_kategorie_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "budzet_kategorie_budgetId_line_key" ON "budzet_kategorie"("budgetId", "line");

-- AddForeignKey
ALTER TABLE "budzet_kategorie" ADD CONSTRAINT "budzet_kategorie_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "budzety"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budzet_kategorie" ADD CONSTRAINT "budzet_kategorie_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "uzytkownicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "budzet_kategorie" ADD CONSTRAINT "budzet_kategorie_chk"
  CHECK ("line" IN ('WPLYWY_PROJEKT', 'WPLYWY_NADZOR_AUTORSKI', 'WPLYWY_ANALIZA', 'WPLYWY_INNE',
                    'WYNAGRODZENIA', 'PREMIE', 'PODWYKONAWCY',
                    'BIURO', 'IT', 'SAMOCHODY', 'OBSLUGA', 'UBEZPIECZENIA', 'BENEFITY', 'MARKETING', 'KREDYTY', 'POZOSTALE')
         AND "annual" >= 0 AND "distribution" IN ('PLAN', 'ROWNO'));
