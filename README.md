# IP CRM — sprzedaż dla Inicjatywy Projektowej

CRM dla biura projektowego, zbudowany na frameworku **ELEVATE OS** (Next.js 15, PostgreSQL, Prisma, NextAuth),
w warstwie wizualnej strony [inicjatywaprojektowa.pl](https://inicjatywaprojektowa.pl): papierowe tło, czarne linie, Montserrat,
żółte zaznaczenie. Proces sprzedaży, źródła leadów i wskaźniki pochodzą z materiału
„Skąd mają przychodzić nowi klienci — pozyskiwanie klientów 2027” (AdviseYou, grudzień 2026).

## Co jest w środku

| Moduł | Co robi | Skąd w prezentacji |
| --- | --- | --- |
| **Pulpit** | Tygodniowy rytm sprzedaży (kafelki z oceną tempa), lejek 48 → 20 → 6, pipeline obu ścieżek, źródła leadów, lista „Wymaga uwagi”, czas wspólnika | slajdy 9, 11, 12 |
| **Pipeline** | Tablica etapów (przeciąganie kart) dla ścieżki **relacyjnej** (lead → rozmowa → karta go/no-go → analiza chłonności → oferta) i **formalnej** (monitoring → analiza warunków → karta → oferta/praca konkursowa → wynik) | slajd 10 |
| **Karta szansy** | Karta go/no-go 6 × 0–3 pkt z progami ≥ 12 GO / 8–11 zarząd / < 8 rezygnacja, decyzja zarządu, zamknięcie (umowa / przegrana / rezygnacja z powodem), czynniki wygranej i przegranej, polecenie (podziękowanie + informacja o wyniku) | slajdy 5, 10 |
| **Klienci** | Segmenty A–D, lista docelowa outreachu, osoby (decydent + przygotowanie inwestycji), newsletter ze zgodą, odbiory | slajdy 2, 3, 6 |
| **Aktywności** | Spotkania, rozmowy, follow-upy, zadania; odhaczenie przesuwa „ostatni kontakt” | slajdy 6, 11 |
| **Źródła leadów** | Macierz siły źródeł × segment z kropkami (ocena) obok liczb (dane) + przestrzeń robocza dla każdego z 5 nowych źródeł | slajd 4 |
| ↳ Rekomendacje | 20 partnerów z kontaktem co kwartał, prośba o referencję przy każdym odbiorze, polecenia | slajd 5 |
| ↳ LinkedIn outreach | Lista docelowa 30 + 15, sekwencja D0 → 3–5 → 10 → 20 z terminami, spotkanie zakłada szansę, brak odpowiedzi → kandydat newslettera | slajd 6 |
| ↳ LinkedIn publikacje | 4 filary, 2 posty tygodniowo, 3 case studies na kwartał, kolejka publikacji | slajd 7 |
| ↳ Newsletter | Wydania kwartalne (realizacja + regulacje + komentarz + CTA), 150 subskrybentów wyłącznie ze zgodą | slajd 8 |
| ↳ Konferencje | 4–6 wydarzeń, wystąpienia, ≥ 3 spotkania na wydarzenie, follow-up w 48 h | slajd 8 |
| **KPI i cele** | 8 tygodni rytmu tygodniowego, lejek, czynniki wygranych/przegranych, cele źródeł; zarząd może zmienić cele | slajdy 11, 12 |
| **Czas sprzedaży** | Budżet 12 h tygodniowo (4 / 3 / 2,5 / 1 / 1 / 0,5) i wpisy czasu | slajd 9 |
| **Ochrona danych** | Rejestr żądań RODO z terminem liczonym automatycznie, klauzula informacyjna do skopiowania, sprzeciwy, przegląd okresów przechowywania, lista wykluczeń, sprzątanie danych technicznych | — |
| **Moje konto** | Zmiana hasła, weryfikacja dwuetapowa (aplikacja + kody zapasowe), ostatnie logowania, wylogowanie ze wszystkich urządzeń, eksport własnych danych | — |
| **Administracja** | Konta, role, dezaktywacja, reset 2FA, anonimizacja kont, dziennik zmian | — |

## Uruchomienie lokalne (krok po kroku)

Potrzebne raz na komputerze: **Node.js 22+** i **PostgreSQL 16** (na Macu: `brew install postgresql@16 && brew services start postgresql@16`).

1. Otwórz Terminal w folderze projektu:
   ```bash
   cd ~/IP_CRM
   ```
2. Zainstaluj zależności (tylko za pierwszym razem):
   ```bash
   npm install
   ```
3. Utwórz bazę i plik `.env` (tylko za pierwszym razem):
   ```bash
   createdb ip_crm
   cp .env.example .env
   ```
   W pliku `.env` ustaw `DATABASE_URL="postgresql://TWOJA_NAZWA_UZYTKOWNIKA_MACA@localhost:5432/ip_crm"`
   i wklej losowy sekret z `openssl rand -base64 32` jako `AUTH_SECRET`.
4. Wygeneruj klienta bazy, załóż tabele i wczytaj dane demonstracyjne:
   ```bash
   npm run db:generate
   npm run db:deploy
   npm run db:seed
   ```
5. Uruchom aplikację:
   ```bash
   npm run dev
   ```
6. Otwórz **http://localhost:3010** i zaloguj się jednym z kont demo. Aplikacja działa, dopóki okno Terminala jest
   otwarte; zatrzymujesz ją skrótem `Ctrl + C`.

**„npm: command not found”** — terminal nie wczytuje Node'a zainstalowanego przez nvm. Plik `~/.bash_profile` musi
zawierać dwie linie: `export NVM_DIR="$HOME/.nvm"` oraz `[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"`.
Po dopisaniu zamknij i otwórz Terminal ponownie.

**„address already in use :::3010”** — aplikacja już działa w innym oknie Terminala; użyj go albo zamknij je (`Ctrl + C`).

### Konta demo (hasło dla wszystkich: `demo-ip-2027`)

| E-mail | Rola | Co widzi |
| --- | --- | --- |
| `wspolnik@ip.local` | Wspólnik | Wszystko poza administracją; decyduje o kartach 8–11 pkt |
| `coo@ip.local` | COO | Cały proces, przypomnienia, KPI |
| `architekt@ip.local` | Architekt (szef zespołu) | Swoje szanse i aktywności, bez kwot i KPI |
| `kierownik@ip.local` | Architekt (kierowniczka projektu) | Jak wyżej + swoje odbiory i referencje |
| `admin@ip.local` | Administrator | Wszystko + konta użytkowników |

Wszystkie firmy, osoby i kwoty w danych demo są **fikcyjne**. `npm run db:seed` za każdym razem czyści bazę
i wczytuje dane od nowa (daty liczone względem dnia uruchomienia).

## Reguły wbudowane w system

- **Jedna bramka przed ofertą.** Szansa nie przejdzie za etap „Karta go/no-go” bez decyzji GO — także przy przeciąganiu karty.
  Wynik 8–11 pkt czeka na decyzję zarządu (wspólnik lub administrator), poniżej 8 pkt szansę zamyka się jako rezygnację
  **z powodem** (bez powodu baza nie przyjmie zapisu). Umowy nie da się zapisać bez przejścia bramki.
- **Liczone, nie wpisywane.** Każdy wskaźnik jest liczony z danych przy otwarciu strony. W bazie zapisane są tylko cele
  zmienione przez zarząd.
- **Nieznane to nie zero.** Brak danych pokazujemy jako „—”, nie jako 0%.
- **Tempo, nie stan.** Cele narastające (np. 20 zaproszeń tygodniowo, 48 spotkań rocznie) oceniamy po tempie okresu;
  pionowa kreska na mierniku to oczekiwane tempo na dziś.
- **Status zawsze z ikoną:** ✓ na celu, ! blisko celu, ✕ poniżej, – brak danych.
- **Newsletter tylko ze zgodą.** Subskrybent musi mieć datę zgody; osoby z outreachu bez odpowiedzi trafiają do „kandydatów”.
- **Historia się nie zmienia.** Historia etapów, data pierwszej oceny karty (miara „karta w 3 dni”) i liczba odbiorców
  wysłanego newslettera są zamrożone.
- **Dezaktywacja zamiast usuwania** kont, osób i partnerów. Ostatnie konto administratora jest chronione.
- **Czas polski.** Tygodnie poniedziałek–niedziela i godziny spotkań w strefie Europe/Warsaw, także na serwerze w UTC.
- **Kwoty tylko dla wspólnika, COO i administratora** — architekt ich nie widzi ani nie nadpisuje.
- **Sprzeciw blokuje kontakt.** Osoby ze sprzeciwem nie da się dodać do outreachu ani newslettera, a jej adres trafia
  na listę wykluczeń (jako skrót, nie jawnie) — nie da się jej dodać ponownie.
- **„Usuń dane” to anonimizacja.** Dane osoby znikają nieodwracalnie, statystyki sprzedaży zostają.

## Wdrożenie na Render (docelowo)

Plik `render.yaml` opisuje całość: usługę web i bazę PostgreSQL we Frankfurcie (dane w UE).

1. Repozytorium: prywatne `github.com/AdamZajacAY/ip_crm` (plik `.env` i PDF-y są w `.gitignore` — nie trafiają do niego).
2. Zaloguj się na **dashboard.render.com** kontem GitHub i daj Renderowi dostęp do repozytorium `ip_crm`.
3. **New → Blueprint** → wybierz `ip_crm` → podaj nazwę Blueprintu (np. `ip-crm`).
4. Render pokaże bazę `ip-crm-db` i usługę `ip-crm` oraz poprosi o trzy wartości — dane pierwszego administratora:
   `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` (minimum 12 znaków; hasło nie może zawierać e-maila ani imienia
   i nazwiska). Wpisz je i kliknij **Deploy Blueprint**.
   `AUTH_SECRET` Render generuje sam, adres bazy podpina sam.
5. Pierwsze wdrożenie trwa 5–10 minut. Konto administratora powstaje przy starcie, **tylko** gdy baza nie ma jeszcze
   żadnego konta — restart nie nadpisze hasła zmienionego później w aplikacji.
6. Otwórz adres `https://ip-crm….onrender.com` (widoczny na górze strony usługi), zaloguj się, w **Moim koncie**
   włącz weryfikację dwuetapową, a w **Administracji** załóż konta zespołu (wspólnik, COO, architekci).
   `ADMIN_PASSWORD` można potem usunąć z zakładki **Environment**.
7. **Przed wprowadzeniem prawdziwych danych klientów** wykonaj listę z sekcji „Bezpieczeństwo i RODO” poniżej —
   w tym płatny plan bazy (plan darmowy nie robi kopii zapasowych i Render usuwa taką bazę po 30 dniach).

Awaryjnie (np. zapomniane hasło administratora): w Render otwórz bazę `ip-crm-db` → **Connect** → skopiuj
**External Database URL** i uruchom lokalnie:
```bash
DATABASE_URL='skopiowany-adres' ADMIN_EMAIL='twoj@email.pl' ADMIN_PASSWORD='nowe-haslo-min-12-znakow' npm run db:bootstrap
```
Skrypt ustawia nowe hasło, wylogowuje to konto ze wszystkich urządzeń i wyłącza mu weryfikację dwuetapową
(np. po zgubieniu telefonu) — po zalogowaniu włącz ją ponownie.

Na produkcji **nie uruchamiaj** `npm run db:seed` — czyści bazę (skrypt odmówi pracy, chyba że ustawisz `ALLOW_DEMO_SEED=1`).

## Bezpieczeństwo i RODO

Pełny raport: [`docs/AUDYT-BEZPIECZENSTWA-I-RODO.md`](docs/AUDYT-BEZPIECZENSTWA-I-RODO.md). Dokumenty do zatwierdzenia
przez pracownię: [`docs/RODO/`](docs/RODO/) — rejestr czynności przetwarzania, polityka ochrony danych (z procedurą
naruszeń), test równowagi interesów dla outreachu, wzory klauzul i odpowiedzi na żądania.

**Przed wprowadzeniem prawdziwych danych (obowiązkowo):**

1. **Płatny plan bazy na Render** — w panelu Render (baza `ip-crm-db` → plan) albo w `render.yaml`
   (`plan: free` → np. `basic-256mb`). Usługę web też warto przenieść na płatny plan.
2. **Umowa powierzenia z Render** (Data Processing Addendum) — zaakceptować i zachować kopię.
3. **NIP i KRS spółki** — wpisać w `src/lib/company.ts` (pola `nip` i `krs`), zapisać i wypchnąć zmianę na GitHub.
   Pojawią się na stronie `/rodo` i w klauzuli. Do tego czasu panel „Ochrona danych” przypomina o tym administratorowi.
4. **Weryfikacja dwuetapowa** dla administratora i wspólników (Moje konto → „Włącz weryfikację dwuetapową”;
   potrzebna aplikacja w telefonie: Google Authenticator, Microsoft Authenticator albo 1Password).

**Co zabezpiecza system:** hasła min. 12 znaków bez popularnych i bez imienia/e-maila; weryfikacja dwuetapowa; blokada
zgadywania haseł; sesja 12 h, unieważniana po zmianie hasła i dezaktywacji; ochrona przed CSRF, clickjackingiem
i przekierowaniami; nagłówki bezpieczeństwa (CSP, HSTS); dziennik każdej zmiany, eksportu i anonimizacji;
dane w UE (Frankfurt). Lokalnie aplikacja nasłuchuje tylko na tym komputerze (127.0.0.1).

**Co obsługuje dla RODO:** publiczna strona `/rodo` z pełną klauzulą (art. 13/14); podstawa prawna, źródło danych
i data przekazania klauzuli przy każdej osobie; sprzeciw z blokadą kontaktu; rejestr żądań z terminem miesiąca;
eksport danych osoby (art. 15 i 20) z wymaganymi informacjami; anonimizacja osób, partnerów i kont; przegląd
okresów przechowywania; automatyczne usuwanie prób logowania po 30 dniach i dziennika po 24 miesiącach.

## Do decyzji zarządu

- **Kryteria karty go/no-go.** Prezentacja ustala progi (≥ 12 / 8–11 / < 8), ale nie kryteria. W systemie jest propozycja:
  6 kryteriów po 0–3 pkt (dopasowanie, honorarium wobec nakładu, szansa wygranej, dostępność zespołu, wartość referencyjna,
  ryzyko formalne). Zmiana listy to edycja `GATE_CRITERIA` w `src/lib/domain.ts`, bez migracji bazy.
- **Siła źródeł w segmentach** (kropki) to ocena z prezentacji — do weryfikacji po dwóch kwartałach na danych.
- **Cele KPI** mają wartości z prezentacji; wspólnik lub administrator zmienia je przyciskiem „Cele” w module KPI.
- Wskaźnik „godziny na sprzedaż” sumuje wpisy osób z rolą **Wspólnik**. Jeśli wspólników w systemie będzie kilku,
  a liczyć ma się tylko wspólnik ds. komercji, trzeba to doprecyzować.

## Czego jeszcze nie ma

- Integracji z LinkedIn, pocztą i kalendarzem (kroki outreachu i spotkania wpisuje się ręcznie).
- Powiadomień e-mail — przypomnienia są na pulpicie w „Wymaga uwagi”.
- Importu klientów z pliku (Excel/CSV) i eksportu raportów (jest tylko eksport danych jednej osoby na żądanie RODO).
- Kopii zapasowych poza planem Render (ELEVATE OS ma skrypt `startup-backup.ts`, którego tu nie przeniesiono).

## Polecenia

| Polecenie | Co robi |
| --- | --- |
| `npm run dev` | Aplikacja w trybie deweloperskim na http://localhost:3010 |
| `npm run build` / `npm run start` | Wersja produkcyjna (start najpierw dokłada migracje) |
| `npm run db:seed` | Czyści bazę i wczytuje dane demo |
| `npm run db:reset` | Kasuje bazę do zera, zakłada tabele od nowa i wczytuje dane demo |
| `npm run db:bootstrap` | Zakłada / przywraca konto administratora (zmienne `ADMIN_EMAIL`, `ADMIN_PASSWORD`) |
| `npm run db:maintenance` | Usuwa stare dane techniczne (próby logowania, dziennik, niedokończone 2FA); uruchamia się też przy każdym starcie |
| `npm run typecheck`, `npm run lint` | Kontrola kodu |

## Gdzie co jest w kodzie

- `src/lib/domain.ts` — słowniki: segmenty, źródła i ich siła, etapy obu ścieżek, kryteria karty, budżet czasu
- `src/lib/kpi.ts` — katalog wskaźników, cele, zasady oceny; `src/server/services/metrics.ts` — liczenie z danych
- `src/server/services/pipeline.ts` — reguły procesu (bramka, zamknięcie, decyzja zarządu)
- `src/server/services/attention.ts` — lista „Wymaga uwagi”
- `src/lib/rbac.ts`, `src/server/access.ts`, `src/lib/redact.ts` — trzy warstwy uprawnień (moduł, rekord, pola)
- `prisma/schema.prisma`, `prisma/migrations/0_init/migration.sql` — model danych i ograniczenia CHECK
- `src/app/globals.css` — warstwa wizualna IP
- `src/lib/company.ts` — dane spółki do klauzul (NIP, KRS); `src/app/(public)/rodo/page.tsx` — publiczna klauzula
- `src/server/services/privacy.ts` — anonimizacja, eksport, sprzeciw, lista wykluczeń, przegląd retencji
- `src/server/services/password.ts`, `totp.ts`, `twoFactor.ts`, `crypto.ts` — hasła, 2FA, szyfrowanie sekretów
- `src/server/api.ts` — bramka API (logowanie, uprawnienia, CSRF, limit rozmiaru zapytań)
