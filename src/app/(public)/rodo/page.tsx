import Link from "next/link";
import { LogoMark } from "@/components/ui/Logo";
import { COMPANY } from "@/lib/company";
import { RETENTION } from "@/lib/domain";

export const metadata = { title: "Informacja o przetwarzaniu danych osobowych — Inicjatywa Projektowa" };

/**
 * Klauzula informacyjna (art. 13 i 14 RODO) — publiczna, bez logowania. Link do niej
 * dołączamy do pierwszej wiadomości do osoby, której dane pozyskaliśmy z innego źródła.
 * Treść do zatwierdzenia przez osobę odpowiedzialną za zgodność w pracowni.
 */
export default function PrivacyNoticePage() {
  const company = [COMPANY.legalName, COMPANY.address, COMPANY.nip && `NIP ${COMPANY.nip}`, COMPANY.krs && `KRS ${COMPANY.krs}`]
    .filter(Boolean)
    .join(", ");

  return (
    <main className="mx-auto max-w-[760px] px-5 py-12">
      <div className="mb-10 flex items-center gap-3">
        <LogoMark size={36} />
        <div className="text-[16px] leading-[1.05]">
          inicjatywa
          <br />
          projektowa
        </div>
      </div>

      <p className="eyebrow">RODO</p>
      <h1 className="mt-2 text-[30px] leading-tight">Informacja o przetwarzaniu danych osobowych</h1>
      <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
        Ta strona wyjaśnia, jak przetwarzamy dane osób, z którymi kontaktujemy się w sprawach zawodowych: przedstawicieli
        zamawiających, inwestorów i deweloperów, partnerów polecających oraz subskrybentów newslettera. Realizuje obowiązek
        z art. 13 i 14 rozporządzenia (UE) 2016/679 (RODO).
      </p>

      <div className="mt-8 space-y-7 text-[14px] leading-relaxed">
        <Section title="1. Administrator danych">
          <p>
            Administratorem Pani/Pana danych jest <strong>{company}</strong>. Kontakt w sprawach danych osobowych:{" "}
            <a className="link" href={`mailto:${COMPANY.privacyEmail}`}>
              {COMPANY.privacyEmail}
            </a>
            {COMPANY.phone && <>, tel. {COMPANY.phone}</>}.
            {COMPANY.dpoEmail ? (
              <>
                {" "}
                Inspektor ochrony danych:{" "}
                <a className="link" href={`mailto:${COMPANY.dpoEmail}`}>
                  {COMPANY.dpoEmail}
                </a>
                .
              </>
            ) : (
              " Nie wyznaczyliśmy inspektora ochrony danych — nie mamy takiego obowiązku (art. 37 RODO)."
            )}
          </p>
        </Section>

        <Section title="2. Jakie dane i skąd je mamy">
          <p>
            Przetwarzamy dane służbowe: imię i nazwisko, stanowisko, nazwę organizacji, służbowy adres e-mail i telefon, adres profilu
            LinkedIn oraz informacje o naszych rozmowach i spotkaniach. Nie zbieramy danych szczególnych kategorii (art. 9 RODO).
          </p>
          <p>
            Jeśli nie otrzymaliśmy danych bezpośrednio od Pani/Pana, pochodzą one z jednego z tych źródeł: strona internetowa
            organizacji, publiczny profil LinkedIn, rejestry publiczne (KRS, Biuletyn Informacji Publicznej), polecenie osoby trzeciej,
            lista uczestników lub prelegentów wydarzenia branżowego. Na życzenie wskażemy konkretne źródło.
          </p>
        </Section>

        <Section title="3. Cele i podstawy prawne">
          <table className="tbl">
            <thead>
              <tr>
                <th>Cel</th>
                <th>Podstawa (art. 6 ust. 1 RODO)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Nawiązanie kontaktu biznesowego i przedstawienie oferty pracowni (marketing bezpośredni)</td>
                <td>lit. f — nasz uzasadniony interes: pozyskiwanie klientów i rozwój pracowni</td>
              </tr>
              <tr>
                <td>Przygotowanie oferty, analizy chłonności, udział w konkursie lub przetargu, realizacja umowy</td>
                <td>lit. b — działania przed zawarciem umowy i jej wykonanie; lit. f — kontakt z przedstawicielem strony umowy</td>
              </tr>
              <tr>
                <td>Utrzymywanie relacji z partnerami polecającymi i prośby o referencje</td>
                <td>lit. f — uzasadniony interes</td>
              </tr>
              <tr>
                <td>Wysyłka newslettera</td>
                <td>lit. a — zgoda, którą można w każdej chwili wycofać</td>
              </tr>
              <tr>
                <td>Ustalenie, dochodzenie lub obrona roszczeń; dokumentacja rozliczalności</td>
                <td>lit. f — uzasadniony interes; lit. c — obowiązek prawny</td>
              </tr>
            </tbody>
          </table>
          <p>
            Wiadomości z informacją handlową drogą elektroniczną wysyłamy tylko wtedy, gdy pozwalają na to przepisy o świadczeniu usług
            drogą elektroniczną i prawo komunikacji elektronicznej — w razie potrzeby najpierw pytamy o zgodę.
          </p>
        </Section>

        <Section title="4. Odbiorcy danych">
          <p>
            Dane przechowujemy w systemie CRM utrzymywanym przez dostawcę hostingu (Render Services, Inc.) na serwerach we Frankfurcie
            (Unia Europejska), na podstawie umowy powierzenia przetwarzania. Dane mogą otrzymać także nasi doradcy prawni i księgowi —
            w zakresie, w jakim to konieczne. Nie sprzedajemy danych i nie przekazujemy ich do celów marketingowych innym firmom.
          </p>
          <p>
            Dostawca hostingu jest spółką z USA. Na wypadek dostępu do danych spoza Unii stosujemy standardowe klauzule umowne
            zatwierdzone przez Komisję Europejską (art. 46 ust. 2 lit. c RODO).
          </p>
        </Section>

        <Section title="5. Jak długo przechowujemy dane">
          <ul className="list-disc space-y-1 pl-5">
            <li>kontakt biznesowy bez współpracy — do {RETENTION.prospectContactMonths} miesięcy od ostatniego kontaktu albo do sprzeciwu;</li>
            <li>
              przedstawiciel klienta, z którym zawarliśmy umowę — przez czas umowy i {RETENTION.clientContactMonths / 12} lat od ostatniego
              kontaktu (przedawnienie roszczeń);
            </li>
            <li>partner polecający — do {RETENTION.partnerMonths} miesięcy od ostatniego kontaktu;</li>
            <li>newsletter — do wycofania zgody;</li>
            <li>
              jeśli zażąda Pani/Pan usunięcia danych albo wniesie sprzeciw — zachowujemy wyłącznie jednokierunkowy skrót (hash) adresu
              e-mail, z którego nie da się odczytać adresu, żeby nie skontaktować się ponownie.
            </li>
          </ul>
        </Section>

        <Section title="6. Pani/Pana prawa">
          <p>Ma Pani/Pan prawo do:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>dostępu do danych i otrzymania ich kopii (art. 15),</li>
            <li>sprostowania danych (art. 16),</li>
            <li>usunięcia danych (art. 17),</li>
            <li>ograniczenia przetwarzania (art. 18),</li>
            <li>przeniesienia danych (art. 20),</li>
            <li>
              <strong>sprzeciwu</strong> wobec przetwarzania na podstawie uzasadnionego interesu (art. 21) — sprzeciw wobec marketingu
              bezpośredniego uwzględniamy zawsze, bez uzasadniania,
            </li>
            <li>wycofania zgody w dowolnym momencie — bez wpływu na zgodność z prawem wcześniejszego przetwarzania (art. 7 ust. 3),</li>
            <li>
              wniesienia skargi do Prezesa Urzędu Ochrony Danych Osobowych, ul. Stawki 2, 00-193 Warszawa (
              <a className="link" href="https://uodo.gov.pl" rel="noreferrer">
                uodo.gov.pl
              </a>
              ).
            </li>
          </ul>
          <p>
            Wystarczy napisać na{" "}
            <a className="link" href={`mailto:${COMPANY.privacyEmail}`}>
              {COMPANY.privacyEmail}
            </a>{" "}
            albo odpowiedzieć na naszą wiadomość. Odpowiadamy w ciągu miesiąca.
          </p>
        </Section>

        <Section title="7. Czy podanie danych jest obowiązkowe">
          <p>
            Nie. Bez danych kontaktowych nie możemy jednak przygotować oferty ani prowadzić rozmów o współpracy. Nie podejmujemy decyzji
            wyłącznie w sposób zautomatyzowany i nie profilujemy.
          </p>
        </Section>

        <Section title="8. Użytkownicy systemu CRM (pracownicy pracowni)">
          <p>
            Przetwarzamy dane konta (imię i nazwisko, e-mail, rola), historię logowań z adresem IP (przez {RETENTION.loginAttemptDays}{" "}
            dni — ochrona przed przejęciem konta) oraz dziennik zmian w systemie (przez {RETENTION.auditLogMonths} miesięcy —
            rozliczalność). Podstawa: umowa (art. 6 ust. 1 lit. b) i uzasadniony interes — bezpieczeństwo systemu (lit. f). Kopię
            swoich danych każdy użytkownik pobiera sam w zakładce „Moje konto”.
          </p>
          <p>
            System używa wyłącznie niezbędnych plików cookie: sesji logowania i zabezpieczenia formularza. Nie używamy plików
            analitycznych ani reklamowych, dlatego nie prosimy o zgodę na cookies.
          </p>
        </Section>
      </div>

      <p className="mt-12 border-t border-line pt-4 text-[12px] text-muted">
        <Link href="/login" className="link">
          Logowanie do CRM
        </Link>{" "}
        ·{" "}
        <a href={COMPANY.website} className="link" rel="noreferrer">
          inicjatywaprojektowa.pl
        </a>
      </p>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-[18px]">{title}</h2>
      {children}
    </section>
  );
}
