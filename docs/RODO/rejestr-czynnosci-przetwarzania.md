# Rejestr czynności przetwarzania (art. 30 ust. 1 RODO) — wersja robocza

**Administrator:** Inicjatywa Projektowa sp. z o.o., ul. Stępińska 22/30 lok. 510, 00-739 Warszawa,
NIP: _[uzupełnić]_, KRS: _[uzupełnić]_, kontakt: ip@inicjatywaprojektowa.pl.
**Inspektor ochrony danych:** nie wyznaczono — brak obowiązku (art. 37).
**Stan na:** grudzień 2026 · **Zakres:** czynności związane ze sprzedażą i systemem IP CRM. Pozostałe czynności pracowni
(kadry, księgowość, realizacja projektów, strona WWW) należy dopisać osobno.

> Pracownia zatrudniająca mniej niż 250 osób musi prowadzić rejestr, gdy przetwarzanie nie ma charakteru sporadycznego —
> a sprzedaż i marketing są ciągłe. Rejestr przedstawia się Prezesowi UODO na żądanie.

| | 1. Pozyskiwanie klientów i marketing bezpośredni | 2. Prowadzenie rozmów, oferty, umowy | 3. Program poleceń (partnerzy) | 4. Newsletter | 5. Konta użytkowników CRM | 6. Realizacja praw osób |
|---|---|---|---|---|---|---|
| **Cel** | Nawiązanie kontaktu z decydentami u zamawiających publicznych, SIM/TBS, deweloperów i firm; outreach LinkedIn; konferencje | Spotkania, analizy chłonności, oferty, konkursy i przetargi, umowy i odbiory | Utrzymywanie relacji z osobami polecającymi pracownię, podziękowania, referencje | Wysyłka kwartalnego newslettera | Dostęp do systemu, bezpieczeństwo, rozliczalność zmian, ewidencja czasu sprzedaży | Odpowiedzi na żądania z art. 15–22, lista wykluczeń |
| **Podstawa** | art. 6 ust. 1 lit. f (uzasadniony interes — [test](test-rownowagi-interesow.md)) | lit. b (działania przed umową / umowa), lit. f (kontakt z przedstawicielem strony) | lit. f | lit. a (zgoda) | lit. b (umowa z pracownikiem/współpracownikiem), lit. f (bezpieczeństwo) | lit. c (art. 12–22 RODO), lit. f (wykazanie zgodności) |
| **Kategorie osób** | Przedstawiciele potencjalnych klientów | Przedstawiciele klientów | Partnerzy polecający (branżyści, kancelarie, rzeczoznawcy, wykonawcy) | Subskrybenci | Pracownicy i współpracownicy pracowni | Osoby zgłaszające żądania |
| **Kategorie danych** | Imię, nazwisko, stanowisko, organizacja, e-mail i telefon służbowy, profil LinkedIn, źródło danych, historia kontaktów, notatki biznesowe | jw. + treść ustaleń handlowych | Imię, nazwisko, firma, e-mail, telefon, historia kontaktów i poleceń | Imię, nazwisko, e-mail, data i źródło zgody, data wypisania | Imię, nazwisko, e-mail, rola, historia logowań z IP, dziennik operacji, godziny pracy nad sprzedażą | Imię, nazwisko, e-mail, treść żądania, sposób odpowiedzi; skrót SHA-256 adresu na liście wykluczeń |
| **Źródło danych** | LinkedIn, strony organizacji, KRS/BIP, polecenia, konferencje, osoba | Osoba | Osoba, polecenie | Osoba | Pracodawca, osoba | Osoba |
| **Odbiorcy** | Render Services, Inc. (hosting, podmiot przetwarzający) | jw.; doradcy prawni w razie sporu | jw. | jw.; dostawca narzędzia do wysyłki (_[uzupełnić]_) | Render | Render |
| **Przekazanie poza EOG** | Serwery we Frankfurcie (UE); dostawca z USA — standardowe klauzule umowne | jw. | jw. | jw. + dostawca wysyłki | jw. | jw. |
| **Okres przechowywania** | 24 mies. od ostatniego kontaktu albo do sprzeciwu | Czas umowy + 6 lat od ostatniego kontaktu (przedawnienie roszczeń) | 24 mies. od ostatniego kontaktu | Do wycofania zgody | Konto do końca współpracy, potem anonimizacja; logowania 30 dni; dziennik 24 mies. | Rejestr żądań — 3 lata od zamknięcia; lista wykluczeń — bezterminowo (warunek skuteczności sprzeciwu) |
| **Zabezpieczenia** | Patrz niżej | | | | | |

## Środki techniczne i organizacyjne (art. 32)

- Dostęp tylko dla zalogowanych; hasła min. 12 znaków, bcrypt; weryfikacja dwuetapowa (obowiązkowa dla administratora
  i wspólników zgodnie z polityką); blokada prób logowania; sesja 12 h, unieważniana przy zmianie hasła i dezaktywacji.
- Uprawnienia według ról w trzech warstwach (moduł, rekord, pola finansowe), egzekwowane na serwerze.
- Szyfrowanie transmisji (TLS, HSTS); sekrety 2FA szyfrowane AES-256-GCM; baza w UE.
- Dziennik audytu każdego zapisu, eksportu i anonimizacji.
- Ochrona przed typowymi atakami: CSP, ochrona przed CSRF i clickjackingiem, walidacja danych wejściowych.
- Kopie zapasowe bazy w planie płatnym Render (_[potwierdzić po zmianie planu]_).
- Minimalizacja: bez danych szczególnych, notatki ograniczone do faktów biznesowych; anonimizacja zamiast przechowywania
  bez końca; automatyczne usuwanie danych technicznych.
- Organizacyjnie: [polityka ochrony danych](polityka-ochrony-danych.md), osoba odpowiedzialna, rejestr żądań
  i naruszeń, przegląd retencji raz na kwartał.
