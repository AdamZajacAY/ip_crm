-- Lead to jeszcze nie klient: firma zostaje klientem dopiero po konwersji wygranej szansy.
-- Dotąd umowa od razu zmieniała status firmy na „Klient” — takie wygrane oznaczamy jako skonwertowane,
-- żeby nie prosiły drugi raz o konwersję. Wygrane przy firmach, które nie są klientami, czekają na konwersję.
UPDATE "szanse"
SET "convertedAt" = COALESCE("closedAt", "updatedAt")
WHERE "stage" = 'UMOWA'
  AND "convertedAt" IS NULL
  AND "clientId" IN (SELECT "id" FROM "klienci" WHERE "status" = 'KLIENT');
