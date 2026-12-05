# Audyt bezpieczeństwa i zgodności z RODO — IP CRM

**Data:** 5 grudnia 2026 · **Zakres:** kod aplikacji IP CRM (wersja przed pierwszym wdrożeniem na Render), konfiguracja
wdrożenia (`render.yaml`), zależności, model danych, procesy sprzedaży opisane w prezentacji „Pozyskiwanie klientów IP 2027”.

> **Zastrzeżenie.** To przegląd techniczny i organizacyjny, nie opinia prawna. Ocenę podstaw prawnych, test równowagi
> interesów i treść klauzul powinna zatwierdzić osoba odpowiedzialna za ochronę danych w pracowni albo prawnik.

---

## 1. Podsumowanie

| | Przed audytem | Po audycie |
|---|---|---|
| Znane podatności w bibliotekach (`npm audit`) | 19 (2 krytyczne, 10 wysokich) | **0** |
| Ustalenia w kodzie — bezpieczeństwo | 15 do poprawy | **15 naprawionych**, 3 zaakceptowane z uzasadnieniem |
| Ustalenia — RODO | 11 do poprawy | **11 wdrożonych w systemie** |
| Zadania poza systemem (pracownia) | — | **9 do wykonania**, z tego 3 przed wprowadzeniem prawdziwych danych |
| Testy automatyczne nowych zabezpieczeń | — | **67 / 67 zaliczonych** |

**Najważniejsze:** aplikację można wdrożyć na Render do testów. **Przed wpisaniem prawdziwych danych klientów** trzeba
wykonać trzy rzeczy z sekcji 5 (oznaczone „przed danymi”): płatny plan bazy z kopiami zapasowymi, akceptacja umowy
powierzenia z Render i uzupełnienie NIP/KRS w klauzuli.

Skala ocen: **krytyczne** — natychmiastowe ryzyko przejęcia systemu lub danych · **wysokie** — realne ryzyko naruszenia ·
**średnie** — słabość, którą trzeba połączyć z innym błędem · **niskie** — obrona w głąb, dobra praktyka.

---

## 2. Bezpieczeństwo — ustalenia

| # | Ocena | Ustalenie | Co zrobiono |
|---|---|---|---|
| S1 | **krytyczne** | Next.js 15.5.25 miał publicznie znane podatności, m.in. zdalne wykonanie kodu przez optymalizację obrazów SVG, zatrucie pamięci podręcznej i ujawnienie odpowiedzi innego użytkownika. Kolejne 11 bibliotek z podatnościami (zod, sharp, postcss, cross-spawn, effect…). | Aktualizacja do Next.js 15.5.29 i poprawionych wersji; dwie biblioteki wymuszone przez `overrides` w `package.json`. `npm audit`: 0. |
| S2 | wysokie | **Otwarte przekierowanie po logowaniu.** Adres `/login?callbackUrl=//zla-strona.pl` po zalogowaniu przenosił na obcą domenę — gotowe narzędzie do phishingu. | Dozwolone wyłącznie ścieżki wewnątrz aplikacji (`LoginForm.tsx`). |
| S3 | wysokie | **Brak weryfikacji dwuetapowej.** Wykradzione albo zgadnięte hasło dawało pełny dostęp do danych ~250 osób. | Kody TOTP (Google/Microsoft Authenticator, 1Password), 10 jednorazowych kodów awaryjnych, ochrona przed ponownym użyciem kodu, reset przez administratora. Sekrety szyfrowane AES-256-GCM. |
| S4 | wysokie | **Zmiana hasła nie wylogowywała.** Sesja (JWT, 12 h) działała dalej po zmianie hasła — także sesja osoby, która przejęła konto. | Wersja sesji w bazie: zmiana hasła, dezaktywacja i „wyloguj wszędzie” unieważniają wszystkie sesje natychmiast. |
| S5 | średnie | **Pętla przekierowań** `/login ⇄ /dashboard` dla dezaktywowanego konta z ważnym tokenem. | Przekierowanie zalogowanych decyduje strona logowania po sprawdzeniu w bazie, nie middleware. |
| S6 | średnie | Użytkownik **nie mógł zmienić własnego hasła** — tylko administrator. | Zakładka „Moje konto”: zmiana hasła, 2FA, ostatnie logowania, wylogowanie wszędzie. |
| S7 | średnie | Polityka haseł: min. 10 znaków, bez listy haseł popularnych. | Min. 12 znaków, lista popularnych haseł, zakaz e-maila i imienia/nazwiska w haśle (z polskimi znakami). Zgodnie z NIST SP 800-63B — bez wymuszania znaków specjalnych i okresowej wymiany. |
| S8 | średnie | Czas odpowiedzi logowania zdradzał, czy konto istnieje (bcrypt liczony tylko dla istniejących kont). | Porównanie z hashem zastępczym — stały czas. |
| S9 | średnie | Brak limitu prób logowania z jednego adresu IP na wiele kont (credential stuffing). | Limit 50 nieudanych prób / 15 min na IP, obok istniejących limitów na parę (IP, e-mail) i na e-mail. |
| S10 | średnie | Pola adresów (LinkedIn, ogłoszenie, publikacja, skan referencji) przyjmowały `javascript:…`. | Wyłącznie `http://` i `https://`. (React 19 i tak blokuje takie linki — to druga warstwa.) |
| S11 | niskie | Ochrona przed CSRF opierała się tylko na `SameSite=Lax`. | Każdy zapis sprawdza `Sec-Fetch-Site` / `Origin` — żądania z innych stron dostają 403. |
| S12 | niskie | Brak limitu rozmiaru żądania API. | 256 KB; większe → 413. |
| S13 | niskie | Nagłówek `X-Powered-By: Next.js`, brak izolacji okien, CRM indeksowalny przez wyszukiwarki. | Usunięty `X-Powered-By`; dodane `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `X-Robots-Tag: noindex`, `robots.txt`. |
| S14 | niskie | Serwer deweloperski nasłuchiwał na wszystkich interfejsach — w kawiarnianym Wi-Fi inni widzieli lokalny CRM. | `npm run dev` tylko na `127.0.0.1`. |
| S15 | niskie | Hasło startowe w formularzu administratora wyświetlane jawnym tekstem. | Pole typu hasło + wskazówka, by przekazać je innym kanałem. |

### Zaakceptowane z uzasadnieniem

| # | Ryzyko | Dlaczego akceptujemy | Kiedy wrócić |
|---|---|---|---|
| A1 | CSP dopuszcza `'unsafe-inline'` dla skryptów (wymaga tego Next.js bez nonce). | React escapuje treść, w kodzie nie ma `dangerouslySetInnerHTML`, adresy tylko http(s), `frame-ancestors 'none'`. | Przy rozbudowie o treści HTML od użytkowników — CSP z nonce. |
| A2 | Brak limitu liczby żądań poza logowaniem. | Każde API wymaga zalogowania; użytkowników jest kilku. | Przy dostępie zewnętrznym (API dla partnerów, formularze publiczne). |
| A3 | `AUTH_SECRET` szyfruje też sekrety 2FA. | Jedna zmienna mniej do zgubienia. | Rotacja sekretu: administrator resetuje 2FA wszystkim, osoby włączają ją ponownie (procedura w polityce, pkt 6). |

### Sprawdzone i w porządku (bez zmian)

Hasła bcrypt (koszt 12) · komunikat logowania nie rozróżnia złego hasła od braku konta · trzy warstwy uprawnień
egzekwowane na serwerze (moduł, rekord, pola finansowe) · zapytania wyłącznie przez Prisma (parametryzowane; jedno
zapytanie SQL w kodzie jest szablonem z parametrami) · dziennik audytu każdego zapisu · sekrety poza repozytorium
(`.env` w `.gitignore`, `AUTH_SECRET` generowany przez Render) · TLS i HSTS na produkcji · ciasteczko sesji `HttpOnly`,
`Secure`, `SameSite=Lax` · ochrona ostatniego konta administratora · skrypt danych demo odmawia pracy na produkcji.

---

## 3. RODO — ustalenia

Kogo dotyczą dane w CRM: ~250 osób kontaktowych u zamawiających i deweloperów, partnerzy polecający, pracownicy pracowni
(konta). Większość osób kontaktowych **nie podała danych sama** — pochodzą z LinkedIn, stron organizacji i rejestrów,
więc obowiązuje art. 14 RODO.

| # | Ocena | Ustalenie | Co zrobiono w systemie |
|---|---|---|---|
| R1 | wysokie | Brak realizacji praw osób: dostęp (art. 15), przeniesienie (art. 20), usunięcie (art. 17). | **Eksport danych osoby** do JSON z informacjami wymaganymi przez art. 15 · **anonimizacja** (osoba znika, statystyki sprzedaży zostają) · **rejestr żądań** z terminem liczonym automatycznie (miesiąc, przedłużenie najwyżej o 2 miesiące). |
| R2 | wysokie | Brak obowiązku informacyjnego wobec osób pozyskanych z LinkedIn, stron i rejestrów (art. 14). | Publiczna strona **`/rodo`** z pełną klauzulą · krótka klauzula do skopiowania do pierwszej wiadomości · pole „klauzula przekazana” · lista osób bez klauzuli po 30 dniach. |
| R3 | wysokie | Brak obsługi sprzeciwu wobec marketingu (art. 21) — sekwencję outreach dało się wysłać do osoby, która odmówiła. | Pole **sprzeciw**: blokuje outreach i newsletter, zamyka sekwencje w toku · **lista wykluczeń** (skróty adresów): osoby nie da się dodać ponownie z innego źródła. |
| R4 | średnie | Brak okresów przechowywania — dane rosłyby bez końca (art. 5 ust. 1 lit. e). | **Przegląd retencji**: osoby bez kontaktu > 24 mies. (klienci z umową > 6 lat), partnerzy > 24 mies. · automatyczne usuwanie prób logowania po 30 dniach i dziennika po 24 miesiącach. |
| R5 | średnie | Brak informacji, skąd pochodzą dane (art. 14 ust. 2 lit. f). | Pole „Skąd mamy dane” przy osobach i partnerach. |
| R6 | średnie | Dziennik audytu zapisywał imię partnera i e-mail pracownika — dane zostawały po usunięciu osoby. | Dziennik zapisuje tylko identyfikatory i nazwy pól, bez danych osobowych. |
| R7 | średnie | Ponowny zapis na newsletter nie zapisywał nowej daty zgody; brak daty wypisania. | Data zgody przy każdym zapisie, data wypisania (dowód wycofania zgody — art. 7 ust. 3). |
| R8 | niskie | Pracownik nie mógł pobrać własnych danych. | „Moje konto → Pobierz moje dane”. |
| R9 | niskie | Brak anonimizacji kont byłych pracowników. | Administracja → „Anonimizuj” przy koncie nieaktywnym. |
| R10 | niskie | Pola notatek zachęcały do zapisywania wszystkiego. | Podpowiedź w formularzu: tylko fakty biznesowe, bez danych szczególnych (art. 9). |
| R11 | niskie | Brak dokumentacji wymaganej przez RODO. | [`docs/RODO/`](RODO/): rejestr czynności, polityka ochrony danych, test równowagi interesów, wzory klauzul i odpowiedzi. |

**Czego system celowo nie robi:** nie usuwa osób automatycznie. Decyzja o usunięciu danych kontrahenta ma skutki
handlowe (trwające rozmowy, roszczenia), więc system wskazuje osoby do przeglądu, a usuwa człowiek — wspólnik albo
administrator. COO prowadzi rejestr żądań i eksportuje dane, ale nie usuwa.

---

## 4. Uprawnienia po zmianach

| Działanie | Administrator | Wspólnik | COO | Architekt |
|---|:-:|:-:|:-:|:-:|
| Panel „Ochrona danych”, rejestr żądań, eksport danych osoby | ✓ | ✓ | ✓ | — |
| Usunięcie danych osoby (anonimizacja), zdjęcie z listy wykluczeń | ✓ | ✓ | — | — |
| Zaznaczenie sprzeciwu, daty klauzuli | ✓ | ✓ | ✓ | — |
| Własne konto: hasło, 2FA, eksport własnych danych | ✓ | ✓ | ✓ | ✓ |
| Reset 2FA innej osoby, anonimizacja konta pracownika | ✓ | — | — | — |

---

## 5. Do zrobienia przez pracownię (poza kodem)

| # | Kiedy | Zadanie | Kto |
|---|---|---|---|
| O1 | **przed danymi** | **Płatny plan bazy na Render** — plan darmowy nie ma kopii zapasowych, a Render usuwa taką bazę po 30 dniach. Zmiana w panelu Render (baza `ip-crm-db` → plan) albo w `render.yaml` (`plan: free` → np. `basic-256mb`). Usługę web też warto przenieść na płatny plan, żeby nie usypiała się po 15 minutach. | administrator |
| O2 | **przed danymi** | **Umowa powierzenia z Render.** Render udostępnia umowę powierzenia (Data Processing Addendum ze standardowymi klauzulami umownymi) w dokumentach prawnych na render.com — przeczytać, zaakceptować zgodnie z instrukcją Render i zachować kopię PDF. GitHub nie wymaga umowy: w repozytorium nie ma danych osobowych (dane demo są fikcyjne). Nigdy nie wgrywać do repozytorium eksportów ani kopii bazy. | wspólnik |
| O3 | **przed danymi** | **NIP i KRS spółki** w `src/lib/company.ts` (strona pracowni ich nie podaje); ewentualnie osobny adres do spraw danych. Panel RODO przypomina o tym administratorowi. | administrator |
| O4 | przed outreachem | **Komunikacja elektroniczna i telefon.** Od 10.11.2024 obowiązuje Prawo komunikacji elektronicznej (art. 398): marketing bezpośredni e-mailem i telefonicznie wymaga **uprzedniej zgody** odbiorcy — także osoby w firmie. Bezpieczny wariant sekwencji: zaproszenie i materiał merytoryczny bez oferty, a przed propozycją (dzień 10) — pytanie o zgodę na przesłanie oferty. Przed startem kampanii **skonsultować z prawnikiem**, czy wiadomości LinkedIn traktujemy jak e-mail. | wspólnik + prawnik |
| O5 | przy starcie | **Weryfikacja dwuetapowa** dla wszystkich kont administratora i wspólników zaraz po wdrożeniu (Moje konto). | każdy |
| O6 | przy starcie | **Osoba odpowiedzialna za ochronę danych** (nie musi być IOD) i 30-minutowe omówienie zasad z zespołem: klauzula w pierwszej wiadomości, sprzeciw, notatki bez danych szczególnych, żądania do rejestru w dniu wpływu. | zarząd |
| O7 | ciągle | **Przegląd retencji** raz na kwartał (panel „Ochrona danych”) i **rejestr naruszeń** (wzór w polityce, pkt 5). | osoba odpowiedzialna |
| O8 | osobno | **Strona inicjatywaprojektowa.pl:** brak polityki prywatności, formularz kontaktowy bez klauzuli informacyjnej, baner cookies „dalsze korzystanie oznacza zgodę” — od 2024 r. zgoda na cookies inne niż niezbędne musi być aktywna (art. 399 PKE). Do poprawy przez wykonawcę strony. | zarząd |
| O9 | ciągle | **LinkedIn:** nie używać narzędzi do automatycznego zbierania profili ani wysyłki — łamią regulamin LinkedIn i utrudniają wykazanie, skąd są dane. | zespół sprzedaży |

---

## 6. Jak to zweryfikowano

- `npm audit` — 0 podatności; `tsc` i ESLint bez błędów; budowa produkcyjna bez błędów.
- Automatyczny test 67 scenariuszy na serwerze produkcyjnym (lokalnie), m.in.: nagłówki bezpieczeństwa; odrzucenie
  żądań z obcej strony; pełny przepływ 2FA (zły kod, ponowne użycie kodu, kod awaryjny jednorazowy); unieważnienie sesji
  po zmianie hasła i dezaktywacji; polityka haseł; eksport z informacją z art. 15; anonimizacja i blokada ponownego
  dodania; sprzeciw blokujący outreach i newsletter; terminy w rejestrze żądań; uprawnienia ról; wpisy w dzienniku.
- Przegląd wizualny nowych ekranów: Ochrona danych, Moje konto, karta klienta, Administracja, strona `/rodo`.

## 7. Mapa zmian w kodzie

| Obszar | Pliki |
|---|---|
| 2FA, hasła, szyfrowanie | `src/server/services/{twoFactor,totp,password,crypto}.ts`, `src/lib/auth.ts`, `src/components/LoginForm.tsx` |
| Sesje | `src/lib/auth.config.ts`, `src/server/session.ts`, `src/middleware.ts` |
| CSRF, limit żądań | `src/server/api.ts` |
| RODO — logika | `src/server/services/{privacy,retention,suppressionHash}.ts` |
| RODO — ekrany | `src/app/(app)/privacy/`, `src/app/(app)/konto/`, `src/app/(public)/rodo/`, karta klienta, Rekomendacje |
| RODO — API | `src/app/api/privacy/`, `src/app/api/account/`, `src/app/api/contacts/[id]/{export,anonymize}`, `src/app/api/partners/[id]/{export,anonymize}` |
| Baza | `prisma/migrations/*_rodo_bezpieczenstwo` (nowe pola, rejestr żądań, lista wykluczeń, ograniczenia CHECK) |
| Dane administratora | `src/lib/company.ts` |
| Sprzątanie przy starcie | `scripts/maintenance.ts` |
