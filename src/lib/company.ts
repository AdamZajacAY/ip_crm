/**
 * Administrator danych — dane do klauzul informacyjnych (strona /rodo, eksport danych osoby).
 *
 * Nazwa, adres i e-mail pochodzą ze strony inicjatywaprojektowa.pl (zakładka Kontakt).
 * Strona nie podaje NIP, KRS ani osobnego adresu do spraw danych osobowych —
 * UZUPEŁNIJ je przed wdrożeniem. Puste pole nie jest wyświetlane.
 */
export const COMPANY = {
  legalName: "Inicjatywa Projektowa sp. z o.o.",
  address: "ul. Stępińska 22/30 lok. 510, 00-739 Warszawa",
  /** np. "123-456-78-90" */
  nip: "",
  /** np. "0000123456" */
  krs: "",
  email: "ip@inicjatywaprojektowa.pl",
  phone: "881 771 950",
  /** Adres do spraw danych osobowych — domyślnie ogólny adres pracowni */
  privacyEmail: "ip@inicjatywaprojektowa.pl",
  /** Inspektor ochrony danych — pracownia nie musi go wyznaczać (art. 37). Puste = brak IOD. */
  dpoEmail: "",
  website: "https://inicjatywaprojektowa.pl",
} as const;

/** Czy dane rejestrowe zostały uzupełnione — panel RODO przypomina, jeśli nie. */
export function companyDataComplete(): boolean {
  return COMPANY.nip !== "" && COMPANY.krs !== "";
}

/**
 * Krótka klauzula do pierwszej wiadomości (LinkedIn, e-mail). Art. 14 ust. 3 lit. b:
 * informację przekazujemy najpóźniej przy pierwszej komunikacji z osobą. Pełna treść
 * jest na publicznej stronie /rodo — w wiadomości wystarczy streszczenie i link.
 */
export function shortInfoClause(baseUrl: string, source = "[źródło, np. profil LinkedIn / strona organizacji]"): string {
  return (
    `Informacja RODO: administratorem Pani/Pana danych (imię, nazwisko, stanowisko, dane kontaktowe) jest ${COMPANY.legalName}, ` +
    `${COMPANY.address}. Dane pochodzą z: ${source}; przetwarzamy je, aby zaproponować współpracę biznesową ` +
    `(uzasadniony interes, art. 6 ust. 1 lit. f RODO). Wystarczy odpisać „nie”, a nie będziemy się więcej kontaktować. ` +
    `Pełna informacja: ${baseUrl}/rodo`
  );
}
