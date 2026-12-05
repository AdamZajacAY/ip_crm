# Polityka ochrony danych w sprzedaży — Inicjatywa Projektowa

Krótkie zasady dla wszystkich, którzy pracują w IP CRM. Wersja robocza do zatwierdzenia przez zarząd.

**Osoba odpowiedzialna za ochronę danych:** _[imię i nazwisko — uzupełnić]_ · **Zastępstwo:** _[uzupełnić]_
**Adres do spraw danych:** ip@inicjatywaprojektowa.pl

---

## 1. Dziesięć zasad na co dzień

1. **Pierwsza wiadomość z klauzulą.** Osobie, której dane mamy z LinkedIn, strony albo rejestru, w pierwszej wiadomości
   wysyłamy krótką klauzulę (panel „Ochrona danych” → „Kopiuj klauzulę”) i wpisujemy datę w karcie osoby. Najpóźniej
   miesiąc od dodania osoby do CRM.
2. **Zapisujemy źródło** — skąd mamy dane (pole „Skąd mamy dane”).
3. **„Nie” znaczy nie.** Gdy osoba prosi o brak kontaktu — zaznaczamy **sprzeciw** w jej karcie tego samego dnia. CRM
   zablokuje outreach i newsletter i nie pozwoli dodać jej ponownie.
4. **Newsletter tylko ze zgodą.** Status „Zapisany” ustawiamy wyłącznie po wyraźnej zgodzie (formularz, e-mail
   „tak, proszę zapisać”). Kontakt z outreachu bez odpowiedzi to „Kandydat”, nie subskrybent.
5. **Oferta mailem lub telefonem — po zgodzie.** Zanim wyślemy propozycję współpracy e-mailem albo zadzwonimy z ofertą,
   pytamy, czy możemy (Prawo komunikacji elektronicznej). Pierwsze wiadomości mają wartość merytoryczną, nie ofertę.
6. **Notatki — tylko biznes.** Nie zapisujemy informacji o zdrowiu, poglądach, życiu prywatnym, rodzinie. Piszemy tak,
   jakby osoba miała to przeczytać — bo ma do tego prawo.
7. **Żądanie = wpis w rejestrze w dniu wpływu.** Każda prośba o dostęp, poprawienie, usunięcie danych albo sprzeciw —
   mailowa, telefoniczna, na LinkedIn — trafia do rejestru żądań (panel „Ochrona danych” → „+ Żądanie”).
8. **Bez eksportów poza CRM.** Nie kopiujemy list kontaktów do arkuszy, prywatnej poczty ani komunikatorów. Eksport
   danych osoby robimy tylko na jej żądanie i wysyłamy tylko jej.
9. **Konto jest osobiste.** Nie udostępniamy haseł; włączamy weryfikację dwuetapową; na cudzym komputerze —
   „Wyloguj ze wszystkich urządzeń” po pracy.
10. **Coś poszło nie tak? Od razu do osoby odpowiedzialnej** — zgubiony laptop, wysłany zły plik, podejrzane logowanie.
    Na zgłoszenie do UODO mamy 72 godziny.

## 2. Role i dostęp

| Rola | Dostęp do danych osobowych |
|---|---|
| Administrator | Wszystko; konta użytkowników; reset 2FA; anonimizacja kont |
| Wspólnik | Sprzedaż, KPI, panel RODO, budżet i wynagrodzenia zespołu (moduł Finanse); usuwanie danych osób (anonimizacja) |
| COO | Sprzedaż, KPI, panel RODO; eksport i rejestr żądań — **bez usuwania**; bez modułu Finanse |
| Architekt | Swoje szanse, aktywności i odbiory; widzi osoby kontaktowe, nie widzi kwot ani panelu RODO |

Weryfikacja dwuetapowa jest **obowiązkowa** dla administratora i wspólników, **zalecana** dla pozostałych.
Konto osoby, która kończy współpracę, dezaktywuje się w dniu odejścia (wylogowuje natychmiast), a po zamknięciu
spraw — anonimizuje (Administracja → „Anonimizuj”).

## 3. Okresy przechowywania

| Dane | Okres | Jak |
|---|---|---|
| Osoba u potencjalnego klienta | 24 mies. od ostatniego kontaktu | Przegląd w panelu RODO raz na kwartał → „Usuń dane” albo uzasadnienie w notatce, dlaczego zostaje |
| Osoba u klienta z umową | 6 lat od ostatniego kontaktu | jw. |
| Partner polecający | 24 mies. od ostatniego kontaktu | jw. |
| Subskrybent newslettera | Do wypisania | Status „Wypisany” z datą |
| Osoba po sprzeciwie lub żądaniu usunięcia | Skrót adresu na liście wykluczeń — bezterminowo | Automatycznie |
| Próby logowania | 30 dni | Automatycznie przy starcie aplikacji |
| Dziennik zmian | 24 miesiące | Automatycznie |
| Rejestr żądań | 3 lata od zamknięcia | Przegląd roczny |

„Usuń dane” w CRM to **anonimizacja**: imię, kontakt i notatki znikają nieodwracalnie, a szanse i statystyki sprzedaży
zostają bez możliwości powiązania z osobą.

## 4. Żądania osób — procedura

1. **Wpis w rejestrze** w dniu wpływu (panel „Ochrona danych” → „+ Żądanie”), z powiązaniem do osoby w CRM.
   Termin liczy się sam: **miesiąc** od wpływu.
2. **Potwierdzenie tożsamości**, zanim wydamy dane: odpowiedź na adres, który już mamy w CRM, albo pytanie kontrolne.
   Sposób potwierdzenia zapisujemy w notatce żądania.
3. **Realizacja w CRM** — podpowiedź przy każdym żądaniu w rejestrze:

   | Żądanie | W CRM |
   |---|---|
   | Dostęp (art. 15) / przeniesienie (art. 20) | „Eksport” przy osobie → plik JSON z danymi i wymaganymi informacjami → wysłać osobie (wzór odpowiedzi: [klauzule](klauzule-i-wzory.md#4-odpowiedzi-na-żądania)) |
   | Sprostowanie (art. 16) | Poprawić dane w karcie osoby |
   | Usunięcie (art. 17) | „Usuń dane” (wspólnik/administrator). Wyjątek: dane potrzebne do roszczeń z umowy — wtedy odmowa z uzasadnieniem |
   | Sprzeciw (art. 21) | Zaznaczyć „Sprzeciw” w karcie osoby — wobec marketingu bezwzględnie |
   | Ograniczenie (art. 18) | Dezaktywować osobę, nie kontaktować się do wyjaśnienia |
   | Cofnięcie zgody | Newsletter → „Wypisany” |

4. **Odpowiedź** osobie i **zamknięcie** w rejestrze z opisem, co zrobiono (CRM nie pozwoli zamknąć bez opisu).
5. **Przedłużenie** (złożone sprawy, wiele żądań): najwyżej o dwa miesiące — trzeba zawiadomić osobę w ciągu pierwszego
   miesiąca z podaniem przyczyny. W rejestrze: pole „Przedłużony termin”.
6. **Odmowa** — zawsze na piśmie, z uzasadnieniem i pouczeniem o prawie do skargi do Prezesa UODO.

## 5. Naruszenia ochrony danych

**Przykłady:** zgubiony laptop lub telefon z zalogowanym CRM; e-mail z danymi wysłany do złej osoby; podejrzane
logowanie w „Ostatnich logowaniach”; wyciek hasła; awaria i utrata danych bez kopii.

1. **Natychmiast:** zgłoszenie do osoby odpowiedzialnej. Ograniczenie skutków: „Wyloguj ze wszystkich urządzeń”, zmiana
   hasła, dezaktywacja konta przez administratora, reset 2FA.
2. **Ocena ryzyka** (do 24 h): jakie dane, ilu osób, czy dane mogą trafić w niepowołane ręce, czy były zaszyfrowane.
3. **Zgłoszenie do Prezesa UODO w ciągu 72 godzin** od stwierdzenia — chyba że naruszenie raczej nie powoduje ryzyka
   (np. zaszyfrowany laptop z wylogowaną sesją). Formularz: biznes.gov.pl (usługa „Zgłoś naruszenie ochrony danych
   osobowych”).
4. **Zawiadomienie osób** — bez zbędnej zwłoki, gdy ryzyko jest wysokie (np. wyciek danych kontaktowych z notatkami).
5. **Wpis do rejestru naruszeń** — zawsze, także gdy nie zgłaszamy do UODO:

| Data stwierdzenia | Co się stało | Jakie dane, ilu osób | Skutki | Działania naprawcze | Zgłoszono do UODO (data / powód braku) | Zawiadomiono osoby |
|---|---|---|---|---|---|---|
| | | | | | | |

## 6. Procedury techniczne

- **Kopie zapasowe:** płatny plan bazy Render; raz na kwartał próba odtworzenia na bazie testowej.
- **Rotacja `AUTH_SECRET`** (np. po odejściu administratora z dostępem do Render): nowa wartość w Render → Environment;
  wszyscy zostaną wylogowani, a weryfikację dwuetapową trzeba zresetować (Administracja → „Reset 2FA”) i włączyć ponownie.
- **Utrata dostępu administratora** (zgubiony telefon, zapomniane hasło): skrypt `npm run db:bootstrap` z adresem bazy
  z Render (instrukcja w README) — ustawia nowe hasło, wylogowuje i resetuje 2FA.
- **Aktualizacje:** raz w miesiącu `npm audit`; poprawki bezpieczeństwa wdrażane bez zwłoki.

## 7. Podmioty przetwarzające

| Podmiot | Co przetwarza | Umowa | Lokalizacja |
|---|---|---|---|
| Render Services, Inc. | Baza CRM i aplikacja (hosting) | DPA Render ze standardowymi klauzulami umownymi — _[potwierdzić akceptację, data]_ | Frankfurt (UE); spółka z USA |
| GitHub, Inc. | Kod aplikacji — **bez danych osobowych** | Nie dotyczy | — |
| _[narzędzie do newslettera]_ | Adresy subskrybentów | _[uzupełnić]_ | _[uzupełnić]_ |
