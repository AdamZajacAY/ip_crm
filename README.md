# IP CRM — sprzedaż dla Inicjatywy Projektowej

CRM dla biura projektowego, zbudowany na frameworku **ELEVATE OS** (Next.js 15, PostgreSQL, Prisma, NextAuth),
w warstwie wizualnej strony [inicjatywaprojektowa.pl](https://inicjatywaprojektowa.pl): papierowe tło, czarne linie, Montserrat,
żółte zaznaczenie. Proces sprzedaży, źródła leadów i wskaźniki pochodzą z materiału
„Skąd mają przychodzić nowi klienci — pozyskiwanie klientów 2027” (AdviseYou, grudzień 2026).

## Co jest w środku

| Moduł | Co robi | Skąd w prezentacji |
| --- | --- | --- |
| **Pulpit** | Tygodniowy rytm sprzedaży (kafelki z oceną tempa), lejek 48 → 20 → 6, pipeline obu ścieżek, źródła leadów, lista „Wymaga uwagi”, czas wspólnika | slajdy 9, 11, 12 |
| **Pipeline** | Karty leadów z licznikami spotkań, telefonów i zadań, następnym krokiem i szybkim „+” (zadanie, spotkanie, telefon, notatka). Tablica etapów (przeciąganie kart) dla ścieżki **relacyjnej** (lead → rozmowa → karta go/no-go → analiza chłonności → oferta) i **formalnej** (monitoring → analiza warunków → karta → oferta/praca konkursowa → wynik) | slajd 10 |
| **Karta leada** | Karta go/no-go 6 × 0–3 pkt z progami ≥ 12 GO / 8–11 zarząd / < 8 rezygnacja, decyzja zarządu, zamknięcie (umowa / przegrana / rezygnacja z powodem), czynniki wygranej i przegranej, polecenie (podziękowanie + informacja o wyniku), notatki, **konwersja wygranego leada na klienta** | slajdy 5, 10 |
| **Leady** | Firmy w pozyskaniu: lista docelowa outreachu, pierwszy kontakt, rozmowy; przy każdej etap jej leada w pipeline. Segmenty A–D, osoby (decydent + przygotowanie inwestycji), newsletter ze zgodą | slajdy 2, 3, 6 |
| **Klienci** | Tylko firmy z umową — po konwersji wygranego leada albo wpisane jako dotychczasowi klienci; umowy, nowe leady, odbiory i referencje | slajdy 2, 5 |
| **Osoby** | Baza osób kontaktowych: każda osoba należy do firmy (leada albo klienta) i może być powiązana z wieloma leadami; karta osoby z jej leadami, kontaktami i danymi RODO | slajdy 3, 6 |
| **Aktywności** | Sekcje: zadania, spotkania (od–do, także kilkudniowe), telefony, zadania cykliczne, archiwum; notatki do każdej pozycji; odhaczenie przesuwa „ostatni kontakt” | slajdy 6, 11 |
| **Źródła leadów** | Macierz siły źródeł × segment z kropkami (ocena) obok liczb (dane) + przestrzeń robocza dla każdego z 5 nowych źródeł | slajd 4 |
| ↳ Rekomendacje | 20 partnerów z kontaktem co kwartał, prośba o referencję przy każdym odbiorze, polecenia | slajd 5 |
| ↳ LinkedIn outreach | Lista docelowa 30 + 15, sekwencja D0 → 3–5 → 10 → 20 z terminami, spotkanie zakłada leada w pipeline, brak odpowiedzi → kandydat newslettera | slajd 6 |
| ↳ LinkedIn publikacje | 4 filary, 2 posty tygodniowo, 3 case studies na kwartał, kolejka publikacji | slajd 7 |
| ↳ Newsletter | Wydania kwartalne (realizacja + regulacje + komentarz + CTA), 150 subskrybentów wyłącznie ze zgodą | slajd 8 |
| ↳ Konferencje | 4–6 wydarzeń, wystąpienia, ≥ 3 spotkania na wydarzenie, follow-up w 48 h | slajd 8 |
| **KPI i cele** | 8 tygodni rytmu tygodniowego, lejek, czynniki wygranych/przegranych, cele źródeł; zarząd może zmienić cele | slajdy 11, 12 |
| **Finanse** | Budżet roczny z arkusza (.xlsx), plików CSV albo Dysku Google: najważniejsze punkty, prognoza miesiąc po miesiącu ze scenariuszami (opóźnienie płatności, szansa nowych projektów, kwoty netto), projekty i harmonogram wpływów obok pipeline'u CRM, koszty i zespół, kontrola danych (błędy formuł, VAT, kredyt), wykonanie wobec planu. **Widzą tylko Wspólnik i Administrator** | arkusz „Budżet 2027” |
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
| `coo@ip.local` | COO | Cały proces, przypomnienia, KPI (bez Finansów) |
| `architekt@ip.local` | Architekt (szef zespołu) | Swoje leady i aktywności, bez kwot i KPI |
| `kierownik@ip.local` | Architekt (kierowniczka projektu) | Jak wyżej + swoje odbiory i referencje |
| `admin@ip.local` | Administrator | Wszystko + konta użytkowników |

Wszystkie firmy, osoby i kwoty w danych demo są **fikcyjne**. `npm run db:seed` za każdym razem czyści bazę
i wczytuje dane od nowa (daty liczone względem dnia uruchomienia).

## Reguły wbudowane w system

- **Jedna bramka przed ofertą.** Lead nie przejdzie za etap „Karta go/no-go” bez decyzji GO — także przy przeciąganiu karty.
  Wynik 8–11 pkt czeka na decyzję zarządu (wspólnik lub administrator), poniżej 8 pkt leada zamyka się jako rezygnację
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

## Zadania, spotkania i telefony

**Aktywności** mają sekcje: Wszystkie, Zadania, Spotkania, Telefony, Cykliczne i Archiwum. Każdą pozycję można dodać,
poprawić, odhaczyć, zarchiwizować i usunąć; pod każdą można dopisać notatki. Te same pozycje widać na karcie leada
i klienta, razem z paskiem wskaźników (spotkania, telefony, otwarte zadania, ostatni kontakt, następny krok).

- **Spotkanie ma termin od–do.** Z godziną trzeba podać godzinę końca; spotkanie może trwać kilka dni.
- **Spotkanie i telefon zawsze przy kliencie** (albo partnerze lub wydarzeniu) — inaczej nie liczyłyby się do wskaźników.
- **Zadanie cykliczne** (codziennie w dni robocze, co tydzień, co 2 tygodnie, co miesiąc, co kwartał): po odhaczeniu
  CRM zakłada następne wystąpienie z kolejnym terminem, do daty „Powtarzaj do”.
- **Archiwum nie kasuje historii.** Zarchiwizowana pozycja znika z list i przypomnień, ale odbyte spotkania i telefony
  dalej liczą się do KPI. Można ją przywrócić. Archiwizacja zadania cyklicznego kończy serię.
- **Konwersja na klienta.** Na karcie leada z umową: **Konwertuj na klienta** ustawia status „Klient”, opiekuna
  i osobę główną oraz zakłada zadania startowe (spotkanie startowe, faktura zaliczkowa, Karta Projektu, umowa
  i harmonogram płatności dla zarządu). Gdy firma już jest klientem (kolejna umowa), ten sam krok nazywa się
  **Przekaż do realizacji**.

## Lead a klient

**Lead to jeszcze nie klient.** Pipeline służy pozyskaniu: leady, rozmowy, karta go/no-go, analiza, oferta.
Każda karta w Pipeline to lead; wygrany lead konwertuje się na klienta.

- **Leady** to firmy w pozyskaniu (na liście docelowej, po pierwszym kontakcie, w rozmowach). **Klienci** to tylko
  firmy z umową. Karta firmy otwiera się w sekcji zgodnej ze statusem; stary link sam przekierowuje.
- **+ Nowy lead** (Pipeline, Leady, karta firmy) ma 3 pola: **Firma**, **Czego dotyczy** (puste = nazwa firmy)
  i **Źródło** (przy rekomendacji — kto polecił, przy konferencji — wydarzenie), a nad firmą opcjonalny **NIP**
  z przyciskiem **Pobierz z KRS** (nazwa trafia do pola „Firma”, adres, miasto, województwo, strona i typ — do nowej
  firmy). Na ścieżce formalnej: zamawiający, postępowanie, termin złożenia i link do ogłoszenia. Firmę się wpisuje —
  z podpowiedziami; CRM szuka jej najpierw po NIP-ie, potem po nazwie (bez względu na wielkość liter i polskie znaki).
  Istniejąca firma dostaje z rejestru tylko brakujące dane (nic nie jest nadpisywane); nowa nazwa zakłada firmę jako
  lead („Pierwszy kontakt”), z typem i segmentem z KRS albo odczytanym z nazwy (TBS, SIM, gmina, szkoła…).
  Nie ma wyboru ani sprawdzania klienta. Zaznaczenie **+ osoba kontaktowa** pokazuje 4 pola (imię i nazwisko, rola,
  telefon, e-mail) — osoba trafia do firmy i zostaje osobą główną leada (ta sama osoba w firmie się nie dubluje).
  To samo pole ma **+ Nowy klient**.
- Resztę (prowadzący, szef zespołu, inwestycja, honorarium, warunki konkursu) uzupełnia **Edytuj** na karcie leada;
  karta pokazuje tylko wypełnione pola. Osoby leada są w osobnej sekcji **Osoby** (niżej).
- Zadanie, spotkanie i telefon dodane z karty leada albo z „+” na tablicy mają krótki formularz: tytuł, termin
  (spotkanie: od–do i miejsce), osoba. Pełny formularz jest w **Aktywnościach** i przy edycji.
- Firmę bez leada (np. na listę docelową outreachu) dodaje **+ Firma** w LinkedIn outreach → Lista docelowa
  albo import CSV; klienta sprzed CRM — **+ Nowy klient** w Klientach (NIP, nazwa, typ).
- **Umowa nie robi klienta automatycznie.** Zamknięcie leada jako „Umowa” zostawia firmę w leadach do kroku
  **Konwertuj na klienta**. Do tego czasu przypomina o nim pulpit („Wymaga uwagi”), lista leadów i Pipeline.
- Nieaktywna firma z umową to **były klient** (filtr w Klientach), bez umowy — **porzucony lead** (filtr w Leadach).

## Osoby kontaktowe

**Osoby** w menu to jedna baza wszystkich osób kontaktowych. Osoba zawsze należy do jednej firmy (leada albo klienta)
i może być powiązana z dowolną liczbą leadów — także z leadem innej firmy (np. doradca albo kierownik projektu
po stronie inwestora).

- Osobę dodasz z każdego miejsca: **+ Osoba** w menu Osoby, na karcie leada (sekcja Osoby), na karcie firmy
  leada i klienta (sekcja Osoby kontaktowe — z opcjonalnym powiązaniem z otwartym leadem tej firmy), **+ → Osoba**
  na karcie w tablicy Pipeline oraz **+ osoba kontaktowa** w formularzach „+ Nowy lead” i „+ Nowy klient”.
  Do leada osobę dodaje także ten, kto go prowadzi (prowadzący, szef zespołu), a do firmy — jej opiekun.
- **+ Osoba** (Osoby): imię i nazwisko, **Firma** (wpisana z podpowiedziami — jak przy leadzie; nowa nazwa zakłada
  firmę jako lead „Cel”), stanowisko, rola w decyzji, kontakt, opcjonalnie lead, skąd mamy dane i data klauzuli.
- **Karta leada → Osoby**: **Powiąż osobę** (istniejąca osoba — najpierw z firmy leada), **+ Nowa osoba** (od razu
  w firmie leada i powiązana z leadem), **Ustaw jako główną**, **Odłącz** (osoba zostaje w bazie).
- **Osoba główna** leada jest jedna i zawsze z firmy leada. Pierwsza osoba z firmy leada zostaje główną sama.
- **Karta osoby** (klik w nazwisko na liście, karcie firmy albo leada): jej leady z **Powiąż z leadem**, zadania,
  spotkania i telefony z nią, dane kontaktowe i RODO, a w **Edytuj** — zmiana firmy (np. osoba zmieniła pracę;
  przestaje wtedy być osobą główną leadów poprzedniej firmy, ale powiązania z nimi zostają).
- **Eksport** danych osoby (RODO) zawiera listę jej leadów.

## Dane klienta z KRS po NIP

W formularzu firmy (**+ Nowy lead**, **+ Nowy klient** albo **Edytuj** na karcie firmy) wpisz NIP i kliknij **Pobierz z KRS**.
CRM znajdzie firmę w wykazie podatników VAT Ministerstwa Finansów, a jeśli ma wpis w KRS — pobierze odpis
z API KRS Ministerstwa Sprawiedliwości. Pokaże podgląd (nazwa, adres, miasto, województwo, strona www, typ organizacji,
gdy wynika z nazwy, np. TBS, gmina, uczelnia); **Wstaw do formularza** przepisuje dane, a zapisuje je dopiero **Zapisz**.

- Do rejestrów wysyłany jest tylko NIP. Oba źródła są publiczne i nie wymagają klucza.
- Podmioty bez KRS (gminy, miasta, jednoosobowe działalności) dostają dane z wykazu VAT — bez województwa i strony www.
- Wykaz VAT ma dzienny limit wyszukiwań; CRM pamięta wynik dla danego NIP przez dobę. Po wyczerpaniu limitu
  komunikat prosi o spróbowanie następnego dnia albo wpisanie danych ręcznie.

## Import firm z pliku CSV

**Leady → Import z CSV** albo **Klienci → Import z CSV** (wspólnik, COO, administrator). Jeden wiersz = jedna organizacja;
osoby kontaktowe dodaje się potem ręcznie na karcie firmy, bo każda wymaga podstawy prawnej i źródła danych (RODO).

1. Kliknij **Pobierz szablon CSV**, wpisz klientów w Excelu i zapisz jako CSV (UTF-8 albo zwykły „CSV” z polskiego Excela).
2. Kolumny: **Nazwa** (wymagana), **Segment** (A–D) albo **Typ organizacji** (z niego CRM dobierze segment), Status
   (puste: w Leadach „Na liście docelowej”, w Klientach „Klient”), Miasto, Region, Adres, Strona www, NIP, Notatki.
3. **Sprawdź plik** pokazuje podgląd: co zostanie dodane, co już jest w CRM, który wiersz ma błąd i dlaczego.
4. **Dodaj N firm** zapisuje tylko poprawne, nowe wiersze. Firma o tej samej nazwie (bez względu na wielkość liter
   i polskie znaki) nie zostanie dodany drugi raz, więc ten sam plik można bezpiecznie wczytać ponownie.

## Finanse i Dysk Google

Moduł **Finanse** (menu po lewej) liczy budżet sam, z danych wejściowych arkusza: projekty z planem płatności,
zespół, koszty stałe i założenia. Formuły arkusza nie są potrzebne — błąd formuły w Excelu nie psuje wyników w CRM,
a zakładka **Kontrola danych** pokazuje, gdzie arkusz liczy inaczej.

Moduł widzą tylko role **Wspólnik** i **Administrator** (w środku są wynagrodzenia). Imiona i nazwiska z zakładki
„Zespół” są przy imporcie zamieniane na „Osoba 1, Osoba 2…”, chyba że zaznaczysz „Zachowaj imiona i nazwiska”.

### Wynik i wskaźniki (EBITDA, EBIT, wynik netto)

Zakładka **Finanse → Wynik i wskaźniki** pokazuje rachunek wyników (kwartały i rok, kwoty netto):
przychody → marża na projektach → **EBITDA** → amortyzacja → **EBIT** → odsetki → wynik przed opodatkowaniem →
CIT → **wynik netto**; do tego przepływy pieniężne (operacyjne i raty kredytów), wskaźniki z wzorami (marże, wskaźnik
płacowy, przychód na etat, próg rentowności, margines bezpieczeństwa, DSCR, zapotrzebowanie na gotówkę) i CSV z miesiącami.

CRM poprawia logikę arkusza — tabela „Od wyniku arkusza do wyniku CRM” pokazuje, ile zmienia każda poprawka:

- kwoty pomnożone w arkuszu przez 1,23 liczone **netto** (VAT należy do urzędu; przy samochodach osobowych połowa VAT
  zostaje kosztem),
- **premie** = % rocznego kosztu wynagrodzenia (arkusz liczył podwyżkę od stycznia i pomijał narzut przy UoP + UoD),
- **raty kredytów** poza kosztami operacyjnymi — w wyniku tylko odsetki, kapitał tylko w gotówce,
- **amortyzacja** i **CIT** (zaliczki od dochodu narastająco, przy stracie 0 zł).

Amortyzację, odsetki i stawkę CIT wpisuje zarząd: **Koszty i zespół → Założenia budżetu → Amortyzacja, odsetki, CIT**.
Dopóki ich nie ma, CRM przyjmuje: amortyzacja 0 zł, odsetki = całe raty (ostrożnie), CIT 9% — i zgłasza to w Kontroli
danych. Import arkusza nadpisze je tylko wtedy, gdy zakładka Założenia ma wiersze „Amortyzacja”, „Odsetki”, „Stawka CIT”.
Cel marży (domyślnie 15%) dotyczy marży EBIT. Uzgodnienie z arkuszem w Kontroli danych liczy dalej logiką arkusza —
zgodność sum oznacza, że import jest kompletny.

### Plan rentowności (droga do celu marży EBIT)

Zakładka **Finanse → Plan rentowności** liczy z budżetu, ile nowych umów trzeba podpisać w roku, żeby marża EBIT
osiągnęła cel zarządu, i ile wystarczy, żeby wynik netto wyszedł na zero. Warianty: „Tylko sprzedaż” (koszty jak
w budżecie) i rekomendowany „Sprzedaż i dyscyplina kosztów” (honoraria +10%, zaliczka 20%, premie tylko z nadwyżki ponad
cel, podwyżki wstrzymane, koszty operacyjne −10%); „Przelicz z własnymi założeniami” pozwala zmienić każdą dźwignię
(parametry w adresie strony, nic się nie zapisuje). Strona pokazuje plan sprzedaży na kwartały, liczbę umów, lejek
(spotkania → analizy chłonności → umowy) wobec celów KPI, cele wskaźników i działania z ich wpływem na plan.

Założenia planu (w `src/lib/finance/plan.ts`): sprzedaż rozłożona 35/35/20/10% na kwartały; nowa umowa płaci zaliczkę
miesiąc po podpisaniu, potem koncepcję (25% reszty) po 3 miesiącach, projekt budowlany (35%) po 7, wykonawczy (30%) po 11,
nadzór (10%) później; średnia umowa = mediana wartości umów projektowych z budżetu; konwersje lejka z celów KPI.

### Kategorie i budżety

Wszystkie wydatki mają jedną listę kategorii — tę samą w zakładkach Koszty, Budżety, w CSV i w wykonaniu:
**Biuro i lokal, Oprogramowanie i IT, Samochody, Księgowość/prawnik/doradztwo, Ubezpieczenia, Benefity i wyżywienie,
Marketing/konkursy/szkolenia, Raty kredytów, Pozostałe**, a do tego **Wynagrodzenia z narzutami, Premie roczne,
Podwykonawcy branżowi**. Wpływy dzielą się według produktu (dokumentacja projektowa, nadzór autorski, analizy, inne).
Pozycje arkusza CRM przypisuje do kategorii sam, po nazwie (np. „BMW”, „paliwo” → Samochody).

Zakładka **Finanse → Budżety** pokazuje budżet roku w tych kategoriach:

1. **Plan z danych** — CRM liczy go sam z arkusza (scenariusz bazowy, kwoty netto, kasowo: premie w miesiącu wypłaty,
   raty kredytów jako wydatek, podwykonawcy jako udział w budżecie wpływów).
2. **Budżet** — jeśli zarząd nie zdecydował inaczej, równa się planowi. Żeby ustalić własną kwotę: przycisk **Zmień**
   przy kategorii → kwota roczna, rozkład na miesiące (jak w planie albo równo), krótkie uzasadnienie → **Zapisz budżet**.
   **Przywróć plan** cofa decyzję. Każda zmiana trafia do dziennika (kto, kiedy, kwota przed i po).
3. **Wykonanie** — po wczytaniu CSV „Wykonanie” z kolumną **Kategoria** (nazwy jak wyżej) tabela pokazuje stan każdej
   kategorii: ✓ w budżecie, ! do 10% ponad (przy wpływach: poniżej), ✕ ponad budżet, – brak wpisów.

Decyzja zarządu zmienia budżet, nie prognozę gotówki — prognoza liczy się z arkusza. Kwotę, która ma wejść do prognozy,
dopisz w arkuszu. Budżety kategorii można pobrać jako CSV (przycisk na zakładce Budżety albo w Imporcie).

### Wczytanie budżetu z pliku

1. Otwórz **Finanse → Import i Dysk Google**.
2. Wybierz plik **.xlsx** w układzie arkusza „Budżet 2027” (zakładki Założenia, Projekty, Zespół). Rok budżetu
   CRM odczyta z nazwy pliku — sprawdź go i kliknij **Wczytaj plik**.
3. Import zastępuje dane budżetu tego roku (założenia, projekty, zespół, koszty stałe). Wpisane wykonanie zostaje.

### Pliki CSV (Excel, Google Sheets)

Jeden plik CSV = jedna tabela. Najprościej: w tabeli **Szablony i eksport CSV** kliknij **Pobierz CSV**, popraw plik
w Excelu i wczytaj go z powrotem (pole „Plik budżetu”, potem wybierz tabelę).

| Tabela | Kolumny |
| --- | --- |
| Projekty i płatności | ID; Nazwa projektu; Status (Zrealizowany / W realizacji / Nowy); Produkt; Wartość umowy; Prawdopodobieństwo; Opóźnienie (mies.); Sty … Gru; Znaczniki |
| Zespół i wynagrodzenia | Stanowisko; Forma (UoP / UoP + UoD / UoD / B2B); Wynagr. / mies.; Od miesiąca; Premia roczna (%); Koszt pracodawcy / mies. |
| Koszty stałe | Kategoria (nazwa z listy wyżej; pusta albo nieznana — CRM dobierze ją po nazwie pozycji); Pozycja; Kwota / mies.; Znaczniki |
| Założenia | Parametr; Wartość |
| Wykonanie (wpływy i wydatki) | Miesiąc; Rodzaj (Wpływ / Wydatek — albo pusty, wtedy kwota ujemna = wydatek); Kategoria (nazwa z listy wyżej; przy wpływach może być też produkt albo nazwa projektu); Kwota; Opis |

- Separator `;`, `,` albo tabulator, przecinek dziesiętny, kwoty mogą mieć spacje i „zł”. Polskie znaki: UTF-8 albo zapis
  „CSV” z polskiego Excela (Windows-1250) — oba działają.
- Miesiąc: `3`, `2027-03`, `03.2027` albo `mar`.
- **Wykonanie** to faktyczne wpływy i wydatki (z banku albo od księgowości). Po wczytaniu Przegląd pokazuje plan
  kontra rzeczywistość i saldo na koniec roku liczone z faktów.

### Synchronizacja z Dyskiem Google (konfiguracja jednorazowa, ok. 15 minut)

CRM pobiera arkusz z Dysku **tylko do odczytu** — sam, przy otwarciu modułu, nie częściej niż co 60 minut,
i tylko wtedy, gdy plik się zmienił. Działa w jedną stronę: Dysk → CRM.

1. Wejdź na **console.cloud.google.com** → u góry **Wybierz projekt → Nowy projekt** → nazwa np. `ip-crm` → **Utwórz**.
2. W wyszukiwarce u góry wpisz **Google Drive API** → **Włącz**.
3. Menu → **IAM i administracja → Konta usługi** (IAM & Admin → Service Accounts) → **Utwórz konto usługi** →
   nazwa np. `ip-crm-dysk` → **Gotowe** (ról nie nadawaj).
4. Kliknij utworzone konto → zakładka **Klucze → Dodaj klucz → Utwórz nowy klucz → JSON** (Keys → Add key →
   Create new key). Pobierze się plik `.json`. Skopiuj z niego adres z pola `client_email` (kończy się na
   `iam.gserviceaccount.com`). Jeśli Google odmówi utworzenia klucza z powodu zasad organizacji
   (`iam.disableServiceAccountKeyCreation`), administrator Google Workspace musi zezwolić na to w tym projekcie.
5. Zamień klucz na jedną linię. W Terminalu (podmień ścieżkę na swoją):
   ```bash
   base64 -i ~/Downloads/nazwa-klucza.json | pbcopy
   ```
   Tekst jest teraz w schowku.
6. **Lokalnie:** otwórz plik `.env` i dopisz na końcu linię (wklej ze schowka między cudzysłowy):
   ```
   GOOGLE_SERVICE_ACCOUNT_JSON="wklejony-tekst"
   ```
   **Na Renderze:** usługa `ip-crm` → **Environment** → dodaj zmienną `GOOGLE_SERVICE_ACCOUNT_JSON` → wklej →
   zapisz (Render sam uruchomi usługę ponownie).
7. Na Dysku Google otwórz arkusz budżetu → **Udostępnij** → wklej adres z kroku 4 → rola **Przeglądający** →
   odznacz „Powiadom” → **Udostępnij**. (Plik na dysku współdzielonym: administrator Google Workspace może blokować
   udostępnianie na zewnątrz — wtedy poproś go o wyjątek dla tego adresu.)
8. Uruchom aplikację ponownie (lokalnie: `Ctrl + C` w Terminalu, potem `npm run dev`; Render robi to sam po zapisaniu).
9. **Finanse → Import i Dysk Google** → wklej link do arkusza → **Połącz plik** → **Synchronizuj teraz**.

Klucz z kroku 4 to hasło: nie wysyłaj go mailem i nie wrzucaj do repozytorium (plik `.env` jest w `.gitignore`).
Pobrany plik `.json` po wklejeniu możesz usunąć.

**Uwaga:** `npm run db:seed` i `npm run db:reset` kasują także budżety wczytane do modułu Finanse. Prawdziwego
budżetu nie wpisuj do danych demo ani do repozytorium — trzymaj go w arkuszu i wczytuj importem.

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
   Dla synchronizacji budżetu z Dyskiem Google dodaj tam też `GOOGLE_SERVICE_ACCOUNT_JSON` (sekcja „Finanse i Dysk Google”).
7. **Przed wprowadzeniem prawdziwych danych klientów** wykonaj listę z sekcji „Bezpieczeństwo i RODO” poniżej —
   w tym płatny plan bazy (plan darmowy nie robi kopii zapasowych i Render usuwa taką bazę po 30 dniach).
   Dotyczy to także budżetu w Finansach (są w nim wynagrodzenia): plik budżetu wczytaj na Render dopiero po zmianie
   planu bazy — **Finanse → Import i Dysk Google → Wczytaj plik**. Prawdziwy budżet nigdy nie trafia do repozytorium.
8. Każda kolejna zmiana wypchnięta na GitHub (gałąź `main`) wdraża się sama w 5–10 minut — postęp w **Events**.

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
- Importu osób kontaktowych z pliku (klientów-organizacje można wczytać z CSV) i eksportu raportów (jest eksport
  danych jednej osoby na żądanie RODO i eksport tabel budżetu do CSV w module Finanse).
- Zapisu z CRM do arkusza na Dysku Google — synchronizacja budżetu działa w jedną stronę (Dysk → CRM).
- Kopii zapasowych poza planem Render (ELEVATE OS ma skrypt `startup-backup.ts`, którego tu nie przeniesiono).

## Polecenia

| Polecenie | Co robi |
| --- | --- |
| `npm run dev` | Aplikacja w trybie deweloperskim na http://localhost:3010 |
| `npm run build` / `npm run start` | Wersja produkcyjna (start najpierw dokłada migracje) |
| `npm run db:seed` | Czyści bazę (także budżety w Finansach) i wczytuje dane demo |
| `npm run db:reset` | Kasuje bazę do zera, zakłada tabele od nowa i wczytuje dane demo |
| `npm run db:bootstrap` | Zakłada / przywraca konto administratora (zmienne `ADMIN_EMAIL`, `ADMIN_PASSWORD`) |
| `npm run db:maintenance` | Usuwa stare dane techniczne (próby logowania, dziennik, niedokończone 2FA); uruchamia się też przy każdym starcie |
| `npm run typecheck`, `npm run lint` | Kontrola kodu |

## Gdzie co jest w kodzie

- `src/lib/domain.ts` — słowniki: segmenty, źródła i ich siła, etapy obu ścieżek, kryteria karty, budżet czasu
- `src/lib/kpi.ts` — katalog wskaźników, cele, zasady oceny; `src/server/services/metrics.ts` — liczenie z danych
- `src/server/services/pipeline.ts` — reguły procesu (bramka, zamknięcie, decyzja zarządu, konwersja na klienta)
- `src/components/clients/OrganizationList.tsx`, `OrganizationView.tsx` — listy Leady / Klienci i wspólna karta firmy
  (`orgArea` w `src/lib/domain.ts` decyduje, czy firma jest leadem, czy klientem)
- `src/server/services/company.ts` — dopasowanie wpisanej firmy (po NIP-ie, potem po nazwie) albo założenie nowej;
  `leadPeople.ts` — osoby leada (powiązanie, osoba główna, odłączenie); `src/app/(app)/contacts/` — lista i karta osoby
- `src/server/services/activities.ts` — zadania, spotkania, telefony (termin od–do, powtarzanie, archiwum);
  `notes.ts` — notatki; `src/server/activityStats.ts` — pasek wskaźników kontaktu na karcie leada i klienta
- `src/server/services/attention.ts` — lista „Wymaga uwagi”
- `src/lib/rbac.ts`, `src/server/access.ts`, `src/lib/redact.ts` — trzy warstwy uprawnień (moduł, rekord, pola)
- `prisma/schema.prisma`, `prisma/migrations/0_init/migration.sql` — model danych i ograniczenia CHECK
- `src/app/globals.css` — warstwa wizualna IP
- `src/lib/company.ts` — dane spółki do klauzul (NIP, KRS); `src/app/(public)/rodo/page.tsx` — publiczna klauzula
- `src/server/services/privacy.ts` — anonimizacja, eksport, sprzeciw, lista wykluczeń, przegląd retencji
- `src/server/services/password.ts`, `totp.ts`, `twoFactor.ts`, `crypto.ts` — hasła, 2FA, szyfrowanie sekretów
- `src/server/api.ts` — bramka API (logowanie, uprawnienia, CSRF, limit rozmiaru zapytań)
- `src/lib/finance/model.ts` — model budżetu (rachunek wyników, gotówka, scenariusze, poprawki wobec arkusza `Fixes`); `ratios.ts` — sprawozdania i wskaźniki; `plan.ts` — plan dojścia do celu marży; `insights.ts` — najważniejsze punkty,
  predykcja i kontrola danych; `budgets.ts` — budżety kategorii (plan z danych, decyzje zarządu, wykonanie);
  `dict.ts` — słowniki, w tym lista kategorii i reguły przypisania pozycji do kategorii
- `src/server/finance/` — odczyt .xlsx bez zewnętrznej biblioteki (`xlsx.ts`, `workbook.ts`), CSV (`csv.ts`),
  zapis do bazy (`store.ts`), Dysk Google (`drive.ts`), synchronizacja i widok (`service.ts`)
