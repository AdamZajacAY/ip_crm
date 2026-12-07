-- Finanse: założenia do rachunku wyników (EBIT, wynik przed opodatkowaniem, wynik netto).
-- Null = nie wpisano: CRM pokazuje, co przyjął, i zgłasza brak w kontroli danych.
ALTER TABLE "budzety" ADD COLUMN "depreciationAnnual" DOUBLE PRECISION;
ALTER TABLE "budzety" ADD COLUMN "loanInterestAnnual" DOUBLE PRECISION;
ALTER TABLE "budzety" ADD COLUMN "citRate" DOUBLE PRECISION;

ALTER TABLE "budzety" ADD CONSTRAINT "budzety_wynik_chk" CHECK (
  ("depreciationAnnual" IS NULL OR "depreciationAnnual" >= 0)
  AND ("loanInterestAnnual" IS NULL OR "loanInterestAnnual" >= 0)
  AND ("citRate" IS NULL OR ("citRate" >= 0 AND "citRate" <= 0.5))
);
