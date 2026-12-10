import type { LegalText } from "./types";

/** Polski. Tłumaczenie; rozstrzyga wersja angielska. */
export const PL: LegalText = {
  ui: {
    updated: "Ostatnia aktualizacja",
    prevails: "To jest tłumaczenie. Wiążąca jest {english}; w razie rozbieżności ona rozstrzyga.",
    englishVersion: "wersja angielska",
    country: "Czarnogóra",
    operator: {
      company: "Spółka",
      legalForm: "Forma prawna",
      legalFormValue: "Spółka z ograniczoną odpowiedzialnością prawa czarnogórskiego",
      office: "Siedziba",
      register: "Rejestr",
      registerValue: "Centralny Rejestr Podmiotów Gospodarczych (CRPS), Czarnogóra",
      registrationNumber: "Numer rejestrowy",
      taxId: "Numer identyfikacji podatkowej (PIB)",
      director: "Dyrektor zarządzający",
      contact: "E-mail",
      brand: "Marka",
      brandValue: "{brand} (produkt: DentVideo)",
    },
    table: { provider: "Dostawca", purpose: "Cel", data: "Dane", location: "Lokalizacja" },
  },

  subprocessors: {
    hostinger: {
      purpose: "Wirtualny serwer prywatny, na którym działają dentvideo.com, przetwarzanie wideo, nasza baza danych, logowanie i przechowywanie plików (nasza własna instalacja oprogramowania open source Supabase).",
      data: "Wszystkie dane usługi: konto, profil gabinetu, przesłane pliki, filmy, referencje rozliczeniowe, logi.",
      location: "Niemcy (UE)",
    },
    anthropic: {
      purpose: "Pisze i sprawdza scenariusze oraz tekst do każdego posta, a także przeprowadza automatyczne kontrole scenariuszy. Odpowiada na pytania wpisane w asystencie w aplikacji. Anthropic nie wykorzystuje danych przesyłanych przez swoje API do trenowania swoich modeli.",
      data: "Dane profilu gabinetu użyte w scenariuszach, tekst scenariuszy i postów, transkrypcje przesłanych nagrań oraz to, co wpisuje się w asystencie w aplikacji, wraz z ustawieniami i informacjami o filmach, które asystent sprawdza, aby odpowiedzieć.",
      location: "Stany Zjednoczone",
    },
    elevenlabs: {
      purpose: "Tworzy syntetyczną narrację i transkrybuje przesłane nagrania, gdy nasza własna usługa transkrypcji jest niedostępna.",
      data: "Tekst narracji (scenariusz), dźwięk nagrań (do transkrypcji).",
      location: "Stany Zjednoczone",
    },
    resend: {
      purpose: "Wysyła e-maile usługi (kody weryfikacyjne, „Państwa filmy są gotowe”, powiadomienia o płatnościach).",
      data: "Adres e-mail, nazwa gabinetu, treść wiadomości.",
      location: "Stany Zjednoczone",
    },
    dodo: {
      purpose: "Płatności, subskrypcje, faktury, podatki i zwroty jako sprzedawca (merchant of record). W zakresie danych płatniczych Dodo Payments jest odrębnym administratorem.",
      data: "Adres e-mail, imię i nazwisko oraz dane rozliczeniowe, dane płatnicze, status subskrypcji.",
      location: "Zob. politykę prywatności Dodo Payments",
    },
  },

  docs: {
    terms: {
      title: "Regulamin",
      description: "Regulamin DentVideo, usługi filmów dla pacjentów gabinetów stomatologicznych, prowadzonej przez BLS AI Automation DOO (Bulsu Labs), Podgorica, Czarnogóra.",
      intro: [
        "Niniejszy regulamin jest umową między {legalName} („my”), która prowadzi DentVideo pod marką {brand}, a gabinetem lub lekarzem, który zakłada konto DentVideo („Państwo”). Zakładając konto lub opłacając plan, akceptują Państwo regulamin. Akceptując go w imieniu gabinetu, potwierdzają Państwo umocowanie do jego reprezentowania.",
        "Napisaliśmy go prostym językiem. Jeśli coś jest niejasne, prosimy o wiadomość na {email} przed wykupieniem subskrypcji.",
      ],
      sections: [
        { heading: "1. Kim jesteśmy", blocks: [{ operator: true }] },
        {
          heading: "2. Tylko dla firm",
          blocks: [
            "DentVideo to narzędzie dla gabinetów stomatologicznych i lekarzy dentystów. Jest oferowane wyłącznie firmom i profesjonalistom działającym na rzecz swojej praktyki, a nie konsumentom ani pacjentom. Korzystając z niego, potwierdzają Państwo, że działają w ramach swojej działalności gospodarczej lub zawodowej.",
          ],
        },
        {
          heading: "3. Usługa",
          blocks: [
            "DentVideo tworzy krótkie filmy edukacyjne dla pacjentów, z narracją i napisami, dla gabinetów stomatologicznych. Co tydzień planuje tematy na podstawie oferowanych przez Państwa usług, pisze scenariusze, nagrywa je syntetycznym głosem, generuje filmy z nazwą, kolorami i logo gabinetu oraz automatycznie sprawdza sformułowania pod kątem przepisów o reklamie usług zdrowotnych i wiarygodności klinicznej. W planach, które to obejmują, zamienia też przesłane nagrania w krótkie klipy z napisami.",
            "DentVideo nie jest wyrobem medycznym i nie udziela porad medycznych, prawnych ani regulacyjnych.",
          ],
        },
        {
          heading: "4. Wszystko zatwierdzają Państwo przed publikacją",
          blocks: [
            "Nic, co tworzy DentVideo, nie jest publikowane automatycznie, a DentVideo nie publikuje w mediach społecznościowych. To Państwo decydują, czy zatwierdzić, pobrać i udostępnić każdy film, i to Państwo są wydawcą tego, co udostępniają.",
            "Nasze kontrole są pomocą, a nie gwarancją. Scenariusze piszą i sprawdzają modele AI, które mogą się mylić. Przed publikacją odpowiadają Państwo za to, by każdy film był prawidłowy dla Państwa gabinetu i zgodny z obowiązującymi Państwa zasadami: kodeksem etyki zawodowej, przepisami o reklamie usług zdrowotnych i regulaminami platform.",
          ],
        },
        {
          heading: "5. Konto",
          blocks: [
            "Prosimy podawać prawdziwe dane gabinetu i chronić dane logowania. Odpowiadają Państwo za to, co dzieje się na koncie. Jeśli podejrzewają Państwo, że ktoś inny z niego korzystał, prosimy o wiadomość na {email}.",
          ],
        },
        {
          heading: "6. Plany, ceny i płatności",
          blocks: [
            "DentVideo jest płatne z góry; nie ma darmowego okresu próbnego. Przed płatnością widzą Państwo podgląd na żywo filmów z nazwą, kolorami i logo gabinetu. Aktualne miesięczne ceny katalogowe, bez podatków. Płacą Państwo w walucie kraju rozliczenia: w euro w strefie euro, w lirach tureckich w Turcji, w dolarach amerykańskich w pozostałych krajach:",
            {
              list: [
                "Starter: {starter} miesięcznie. Pięć filmów tygodniowo.",
                "Practice: {practice} miesięcznie. Siedem filmów tygodniowo, każdy także w wybranym drugim języku (z lektorem i napisami w tym języku oraz tymi samymi automatycznymi kontrolami), oraz klipy z przesłanych nagrań. Po zmianie planu te dodatki kończą się od następnej cotygodniowej dostawy.",
                "Group (grupy i gabinety z wieloma lokalizacjami): indywidualne warunki po uzgodnieniu (kontakt: {email}). Planu Group nie można kupić na stronie.",
              ],
            },
            "Płatności obsługuje Dodo Payments, które działa jako sprzedawca (merchant of record) i autoryzowany odsprzedawca: sprzedaje Państwu subskrypcję, obciąża środek płatności, widnieje na wyciągu z karty, nalicza i pobiera należne podatki oraz wystawia fakturę. Do zakupu stosuje się także warunki dla kupujących Dodo Payments. Nigdy nie widzimy pełnych danych karty.",
            "Subskrypcje odnawiają się automatycznie na koniec każdego miesięcznego okresu rozliczeniowego aż do anulowania. Jeśli płatność się nie powiedzie, możemy wstrzymać nowe filmy do czasu jej uregulowania.",
            "Możemy zmieniać ceny cennikowe. Poinformujemy o tym e-mailem co najmniej 30 dni wcześniej, a nowa cena obowiązuje dopiero od najbliższego odnowienia po tym powiadomieniu.",
          ],
        },
        {
          heading: "7. Anulowanie i zwroty",
          blocks: [
            "Mogą Państwo anulować w każdej chwili; anulowanie działa na koniec opłaconego okresu, a do tego czasu dostęp pozostaje. Płatności za rozpoczęty okres nie są zwracane częściowo, chyba że wymaga tego prawo lub usługa zawiodła. Szczegóły zawiera nasza [Polityka zwrotów](refunds), która jest częścią regulaminu.",
          ],
        },
        {
          heading: "8. Państwa treści i dane pacjentów",
          blocks: [
            "Wszystkie prawa do przesłanych treści (logo, danych gabinetu i nagrań) pozostają przy Państwu. Udzielają nam Państwo zgody na ich przechowywanie i przetwarzanie wyłącznie w celu świadczenia DentVideo, w tym przekazywanie ich dostawcom wymienionym w [Polityce prywatności](privacy).",
            "Potwierdzają Państwo, że mają prawo do korzystania z przesyłanych treści i że każda osoba widoczna lub słyszalna na nagraniu wyraziła zgodę.",
            "DentVideo jest zaprojektowane tak, by działać bez danych pacjentów. Prosimy nie przesyłać dokumentacji medycznej. Jeśli nagranie pokazuje lub wymienia pacjenta, potrzebna jest jego wyraźna, udokumentowana zgoda. W odniesieniu do danych osobowych w przesłanych treściach są Państwo administratorem, a my działamy jako podmiot przetwarzający na podstawie naszej [Umowy powierzenia przetwarzania danych](dpa), która jest częścią regulaminu.",
            "DentVideo nie jest zaprojektowane do działania jako „business associate” w rozumieniu HIPAA i nie może być używane do przechowywania ani przetwarzania chronionych informacji zdrowotnych w rozumieniu prawa USA.",
          ],
        },
        {
          heading: "9. Co Państwo otrzymują",
          blocks: [
            "Filmy, scenariusze i napisy przygotowane dla gabinetu mogą Państwo wykorzystywać w komunikacji gabinetu, także po anulowaniu, w odniesieniu do wszystkiego, co zostało pobrane.",
            "Niektóre filmy zawierają materiały stockowe z Pexels, używane na licencji Pexels, oraz syntetyczny głos. Można ich używać jako części filmów, ale nie osobno (np. wycinając i odsprzedając materiały).",
            "Nie używamy Państwa treści ani filmów do trenowania modeli AI i nie pokazujemy filmów gabinetu innym klientom.",
            "Samo DentVideo (oprogramowanie, projekt, szablony i marka) pozostaje naszą własnością.",
          ],
        },
        {
          heading: "10. Dozwolone korzystanie",
          blocks: [
            "Prosimy nie używać DentVideo do tworzenia treści wprowadzających w błąd, niezgodnych z prawem lub obiecujących efekty leczenia oraz nie próbować zakłócać, przeciążać, kopiować ani odsprzedawać usługi ani uzyskiwać dostępu do danych innych gabinetów.",
            "Możemy zawiesić lub zamknąć konto naruszające regulamin. W miarę możliwości uprzedzimy o tym i damy szansę na naprawę.",
          ],
        },
        {
          heading: "11. Dostępność i zmiany",
          blocks: [
            "Staramy się dostarczać filmy co tydzień, ale nie możemy zagwarantować, że usługa będzie zawsze dostępna lub wolna od błędów. Cotygodniowa dostawa może się opóźnić, np. z powodu awarii u jednego z naszych dostawców.",
            "Stale rozwijamy DentVideo i możemy zmieniać sposób jego działania. Jeśli usuniemy coś istotnego z Państwa planu, uprzedzimy o tym, a Państwo będą mogli anulować.",
          ],
        },
        {
          heading: "12. Odpowiedzialność",
          blocks: [
            "Nic w regulaminie nie ogranicza odpowiedzialności, której nie można ograniczyć z mocy prawa, np. za winę umyślną lub rażące niedbalstwo.",
            "Poza tym nie odpowiadamy za szkody pośrednie lub następcze (np. utracone zyski, utraconych pacjentów lub szkody wizerunkowe), a nasza łączna odpowiedzialność za wszystkie roszczenia jest ograniczona do kwoty zapłaconej nam w ciągu 12 miesięcy przed powstaniem roszczenia.",
            "Ponieważ to Państwo zatwierdzają i publikują każdy film, odpowiadają Państwo za roszczenia wynikające z opublikowanych treści, w tym za skargi na gruncie przepisów o reklamie usług zdrowotnych.",
          ],
        },
        {
          heading: "13. Zakończenie umowy",
          blocks: [
            "Mogą Państwo zakończyć umowę, anulując plan i usuwając konto w Ustawieniach. Możemy ją zakończyć z 30-dniowym wyprzedzeniem lub natychmiast na podstawie punktu 10. Po usunięciu konta usuwamy jego dane zgodnie z [Polityką prywatności](privacy).",
          ],
        },
        {
          heading: "14. Zmiany regulaminu",
          blocks: [
            "Możemy aktualizować regulamin. O istotnych zmianach poinformujemy e-mailem co najmniej 30 dni przed ich wejściem w życie. Dalsze korzystanie z DentVideo oznacza obowiązywanie nowego regulaminu; jeśli go Państwo nie akceptują, mogą Państwo anulować przed jego wejściem w życie.",
          ],
        },
        {
          heading: "15. Prawo właściwe i sądy",
          blocks: [
            "Regulamin podlega prawu Czarnogóry, a właściwe są sądy w Podgoricy. Nie pozbawia to Państwa ochrony przyznanej przez bezwzględnie obowiązujące przepisy kraju siedziby, której nie można wyłączyć umową.",
            "Wiążący jest angielski tekst regulaminu. Tłumaczenia służą wygodzie; w razie rozbieżności rozstrzyga wersja angielska.",
          ],
        },
        { heading: "16. Kontakt", blocks: ["Pytania dotyczące DentVideo: {email}. Sprawy spółki: {companyEmail}."] },
      ],
    },

    privacy: {
      title: "Polityka prywatności",
      description: "Jakie dane osobowe przetwarza DentVideo, dlaczego, którzy dostawcy je otrzymują, jak długo są przechowywane i jakie mają Państwo prawa.",
      intro: [
        "Ta polityka wyjaśnia, jakie dane osobowe przetwarza {legalName} („my”), gdy gabinet korzysta z DentVideo lub ktoś odwiedza dentvideo.com, dlaczego, kto jeszcze je otrzymuje i jak długo je przechowujemy.",
        "DentVideo działa bez danych pacjentów. Pacjenci nie mają konta w DentVideo i nigdy o nic nie są proszeni (pacjent może obejrzeć film przez link wysłany przez gabinet, zob. punkt 2), a gabinety prosimy, by nie przesyłały niczego, co pozwala zidentyfikować pacjenta bez jego zgody.",
      ],
      sections: [
        {
          heading: "1. Administrator",
          blocks: [
            "Administratorem danych konta, rozliczeń i strony jest:",
            { operator: true },
            "W przypadku nagrań i innych materiałów przesyłanych przez gabinet to gabinet decyduje, co i w jakim celu przesyła: jest administratorem, a my przetwarzamy te dane w jego imieniu na podstawie [Umowy powierzenia przetwarzania danych](dpa).",
            "Pytania i wnioski dotyczące prywatności: {email}.",
          ],
        },
        {
          heading: "2. Jakie dane zbieramy",
          blocks: [
            {
              list: [
                "Konto: adres e-mail i dane logowania (przechowujemy skrót hasła, nigdy samo hasło) oraz informacja, czy adres został potwierdzony.",
                "Profil gabinetu: nazwa, miasto i kraj, język, oferowane zabiegi, ton, nazwa w mediach społecznościowych, link do rezerwacji, kolory marki i logo.",
                "Przesłane nagrania (w planach, które je obejmują): obraz i dźwięk z głosem i wizerunkiem nagranych osób oraz transkrypcja.",
                "To, co dla Państwa tworzymy: tematy, scenariusze, napisy, narracja, wygenerowane filmy, wyniki kontroli i Państwa zatwierdzenia.",
                "Rozliczenia: plan, status subskrypcji, data odnowienia oraz identyfikatory subskrypcji, klienta i płatności w Dodo Payments. Dane karty obsługuje Dodo Payments; nigdy do nas nie trafiają.",
                "E-maile: jakie wiadomości usługi wysłaliśmy do gabinetu i czy wypisali się Państwo z przypomnień.",
                "Zdarzenia użycia: niewielki własny zapis kroków, takich jak „wyświetlono stronę” czy „wybrano plan”, z językiem strony, tagami kampanii (utm), domeną strony odsyłającej i rodzajem urządzenia (telefon, tablet lub komputer). Nie zawierają identyfikatora cookie, adresu IP, danych przeglądarki, imienia ani e-maila. Tagi kampanii z wizyty, podczas której założyli Państwo konto, są też przechowywane przy koncie, aby późniejsze kroki na innym urządzeniu lub w innej przeglądarce były liczone dla tej samej kampanii.",
                "Kliknięcia reklam: identyfikator kliknięcia, który Google dodaje do linku (gclid, gbraid lub wbraid), oraz czas kliknięcia, jeśli trafią Państwo na dentvideo.com z jednej z naszych reklam Google. Jeśli następnie założą Państwo konto, zapisujemy go przy koncie. W UE/EOG, Wielkiej Brytanii i Szwajcarii tylko wtedy, gdy wyrażą Państwo na to zgodę w pytaniu wyświetlanym tym odwiedzającym.",
                "Pomiar reklam Meta, tam gdzie najpierw pytamy (sekcja 3), i wyłącznie za Państwa zgodą: jeśli trafią Państwo na dentvideo.com z jednej z naszych reklam na Facebooku lub Instagramie, najpierw pytamy, czy może działać piksel Meta. Po wyrażeniu zgody przechowujemy identyfikator kliknięcia, który Meta dodaje do linku (fbclid), oraz identyfikator przeglądarki Meta (pliki cookie _fbp i _fbc). Jeśli następnie założą Państwo konto, te identyfikatory i identyfikator przeglądarki (user agent) zapisujemy przy koncie, aby po potwierdzeniu adresu e-mail można było zgłosić założenie konta, a także pierwszą płatność. Tam, gdzie piksel Meta działa bez komunikatu (sekcja 3), sami przechowujemy tylko datę tej wizyty w Państwa przeglądarce i nie zapisujemy przy koncie niczego od Meta.",
                "Dane techniczne: adres IP i dane żądania są przetwarzane, aby wyświetlać strony, chronić usługę i ograniczać nadużycia (krótkotrwałe liczniki limitów zapytań). Aby pokazać ceny w Państwa walucie i ustalić, czy przed zapisaniem kliknięcia reklamy trzeba zapytać o zgodę, sprawdzamy jedynie kraj Państwa adresu IP w bazie danych na naszym własnym serwerze ({dbip}); w tym celu adres IP nie jest ani zapisywany, ani nikomu przekazywany.",
                "Linki do poczekalni i dla pacjentów: gabinet może utworzyć link do strony, która odtwarza jego zatwierdzone filmy na ekranie w poczekalni, oraz link do jednego zatwierdzonego filmu, który wysyła pacjentowi. Strony te pokazują wyłącznie nazwę, logo i filmy gabinetu. Osoba, która je otwiera, nie jest o nic proszona ani identyfikowana: strony nie zapisują plików cookie, nie uruchamiają skryptów analitycznych ani reklamowych i nie zawierają formularzy. Jak przy każdej stronie, adres IP jest przetwarzany, aby wyświetlić stronę, oraz na potrzeby krótkotrwałego licznika ograniczającego liczbę żądań; nie jest zapisywany razem z linkiem. Nie wiemy, komu gabinet wysyła link. Gabinet może w każdej chwili wyłączyć link; przestaje on wtedy działać od razu.",
              ],
            },
          ],
        },
        {
          heading: "3. Pliki cookie i pamięć przeglądarki",
          blocks: [
            "Używamy tylko tego, czego usługa potrzebuje: sesyjnych plików cookie do logowania, pliku cookie zapamiętującego język, pliku cookie zapamiętującego postęp rejestracji i krótkotrwałej pamięci przeglądarki podczas rejestracji. Nie używamy analitycznych plików cookie podmiotów trzecich, a reklamowych tylko w sposób opisany poniżej dla piksela Meta. Jeśli przyszli Państwo z jednej z naszych reklam Google, pamięć przeglądarki tej witryny przechowuje też identyfikator kliknięcia reklamy przez maksymalnie 90 dni. W UE/EOG, Wielkiej Brytanii i Szwajcarii dzieje się to dopiero po wyrażeniu zgody, a po odmowie identyfikator nie jest zapisywany. Nie wczytujemy tagu Google ani analitycznych skryptów podmiotów trzecich; jedynym reklamowym skryptem podmiotu trzeciego jest piksel Meta, i to tylko w sposób opisany poniżej.",
            "Piksela Meta używamy tylko wobec odwiedzających, którzy przychodzą z jednej z naszych reklam na Facebooku lub Instagramie. Gdzie najpierw pytamy, opisuje następny akapit. We wszystkich pozostałych krajach (na przykład w Stanach Zjednoczonych) skrypt Meta (z connect.facebook.net) wczytuje się bez komunikatu na naszych stronach publicznych, nigdy w aplikacji gabinetu, i zapisuje pliki cookie Meta _fbp i _fbc (do 90 dni); Państwa przeglądarka pamięta wizytę z reklamy przez 90 dni, więc w tym czasie piksel działa także podczas kolejnych wizyt. Przy tych wizytach Meta otrzymuje tylko to, co piksel wysyła z Państwa przeglądarki (sekcja 5): nic z naszego serwera i nigdy Państwa adresu e-mail, nawet w postaci zahashowanej. W każdym kraju piksel nie wczytuje się, jeśli Państwa przeglądarka wysyła sygnał Global Privacy Control lub Do Not Track, ani po wyłączeniu go przyciskiem poniżej („Proszę nie używać mojej wizyty do pomiaru reklam”); ten wybór obowiązuje do czasu usunięcia danych tej witryny w tej przeglądarce.",
            "Piksel Meta w UE/EOG, Wielkiej Brytanii, Szwajcarii, Turcji i Czarnogórze oraz zawsze wtedy, gdy nie możemy ustalić Państwa kraju: jeśli przyjdą Państwo z jednej z naszych reklam na Facebooku lub Instagramie, krótki komunikat zapyta, czy możemy zmierzyć tę wizytę z pomocą Meta. Zanim Państwo odpowiedzą, nic od Meta się nie wczytuje, a po odmowie nie wczytuje się wcale. Po wyrażeniu zgody skrypt Meta (z connect.facebook.net) działa na naszych stronach publicznych, nigdy w aplikacji gabinetu, i zapisuje pliki cookie Meta _fbp i _fbc (do 90 dni). Państwa odpowiedź zapamiętujemy w pamięci przeglądarki tej witryny: zgodę na 180 dni, a odmowę do czasu usunięcia danych tej witryny w tej przeglądarce. Zgodę można tu wycofać, a pomiar reklam Meta wyłączyć, w każdej chwili:",
            { metaConsent: true },
          ],
        },
        {
          heading: "4. Cele i podstawy prawne",
          blocks: [
            {
              list: [
                "Świadczenie DentVideo na podstawie umowy: tworzenie filmów, przetwarzanie nagrań, wyświetlanie ich w bibliotece i informowanie e-mailem (umowa).",
                "Pobieranie płatności i zarządzanie subskrypcją (umowa).",
                "Bezpieczeństwo usługi, zapobieganie nadużyciom i usuwanie błędów (prawnie uzasadniony interes).",
                "Zrozumienie, które strony i kanały przyciągają gabinety, na podstawie zdarzeń użycia opisanych wyżej i tagów kampanii przechowywanych przy koncie (prawnie uzasadniony interes).",
                "Przypomnienia o niedokończonej rejestracji, które można wyłączyć linkiem rezygnacji (prawnie uzasadniony interes).",
                "Wypełnianie obowiązków prawnych, np. prowadzenie ksiąg i dokumentacji podatkowej (obowiązek prawny).",
                "Aby mierzyć, które nasze reklamy Google przynoszą rejestracje i płacące gabinety: gdy powstaje konto lub gabinet płaci po raz pierwszy, zgłaszamy to zdarzenie wraz z identyfikatorem kliknięcia do Google Ads (zgoda w UE/EOG, Wielkiej Brytanii i Szwajcarii; prawnie uzasadniony interes w pozostałych przypadkach).",
                "Aby mierzyć, które nasze reklamy na Facebooku i Instagramie przynoszą odwiedziny, rejestracje i płacące gabinety: odsłony stron, obejrzenie podglądu i jego uruchomienie przez dodanie logo lub wpisanie nazwy gabinetu, założenie konta i pierwsza płatność są zgłaszane Meta przez jej piksel i interfejs Conversions API (zgoda tam, gdzie najpierw pytamy, zob. sekcja 3; w pozostałych krajach prawnie uzasadniony interes, tam wyłącznie przez piksel i bez zgłaszania pierwszej płatności).",
              ],
            },
            "Nie sprzedajemy danych osobowych, sami nie tworzymy profili reklamowych i nie trenujemy modeli AI na Państwa treściach ani filmach. Tam, gdzie działa pomiar reklam Meta, Meta może także sama wykorzystywać otrzymane dane na własnych warunkach, na przykład do wyświetlania Państwu reklam.",
          ],
        },
        {
          heading: "5. Odbiorcy",
          blocks: [
            "Współpracujemy z niewielką liczbą dostawców. Każdy otrzymuje tylko to, czego potrzebuje do swojego zadania:",
            { subprocessors: true },
            "Wyszukujemy też ogólne hasła (np. nazwę zabiegu i język) w publicznych podpowiedziach wyszukiwania Google i w bibliotece materiałów wideo Pexels. Te zapytania nie zawierają danych osobowych. Baza danych, logowanie i przechowywanie plików działają na naszej własnej instalacji oprogramowania open source Supabase na naszym serwerze; Supabase Inc. nie otrzymuje danych.",
            "Jeśli przyszli Państwo z jednej z naszych reklam Google, przekazujemy Google Ads (Google) identyfikator kliknięcia, informację, jaka konwersja nastąpiła (założenie konta lub pierwsza płatność), kiedy, oraz stałą wartość, którą jej przypisujemy. Przesyłamy to sami: na naszych stronach nie działa żaden skrypt Google i nie przekazujemy Google imienia i nazwiska, adresu e-mail ani danych płatniczych. Google przetwarza te dane zgodnie z własnymi warunkami reklamowymi i polityką prywatności.",
            "Jeśli zgodzą się Państwo na pomiar reklam Meta, Meta Platforms Ireland Limited (Meta) otrzymuje przez swój piksel na naszych stronach publicznych oraz przez Conversions API z naszego serwera: którą stronę Państwo wyświetlili; że obejrzeli Państwo podgląd lub uruchomili go, dodając logo lub wpisując nazwę gabinetu, założyli konto i że gabinet po raz pierwszy zapłacił, wraz z ceną katalogową i walutą planu; identyfikatory Meta (fbclid, _fbc, _fbp); identyfikator przeglądarki (user agent), Państwa adres IP i adres strony, z której Państwo przyszli; a wyłącznie przy założeniu konta (po potwierdzeniu adresu e-mail) i pierwszej płatności także adres e-mail w postaci jednokierunkowego skrótu SHA-256, nigdy otwartym tekstem. Nie przekazujemy imion i nazwisk, nazwy gabinetu, filmów, nagrań, scenariuszy ani danych płatniczych. W zakresie zbierania i przekazywania tych danych Meta i my jesteśmy współadministratorami na podstawie Controller Addendum Meta; następnie Meta przetwarza je jako odrębny administrator na własnych warunkach i zgodnie ze swoją polityką danych i może je przekazywać do Meta Platforms, Inc. w Stanach Zjednoczonych (ramy ochrony danych UE-USA, standardowe klauzule umowne). Tam, gdzie piksel działa bez komunikatu (sekcja 3), Meta otrzymuje tylko to, co piksel wysyła z Państwa przeglądarki: którą stronę Państwo obejrzeli, że obejrzeli Państwo podgląd lub uruchomili go, dodając logo lub wpisując nazwę gabinetu oraz że założyli Państwo konto, wraz z identyfikatorami Meta, identyfikatorem przeglądarki (user agent), Państwa adresem IP i adresem strony, z której Państwo przyszli. Z naszego serwera nic wtedy nie jest wysyłane: ani płatność, ani adres e-mail w jakiejkolwiek postaci.",
          ],
        },
        {
          heading: "6. Przekazywanie danych za granicę",
          blocks: [
            "Mamy siedzibę w Czarnogórze, poza UE/EOG. Niektórzy dostawcy przetwarzają dane w innych krajach, w tym w Stanach Zjednoczonych. Gdy prawo właściwe dla danych wymaga zabezpieczenia takiego przekazania, opieramy się na decyzji stwierdzającej odpowiedni stopień ochrony, jeśli istnieje, lub na standardowych klauzulach umownych (dla Wielkiej Brytanii z brytyjskim aneksem) w umowach z tymi dostawcami.",
          ],
        },
        {
          heading: "7. Okres przechowywania",
          blocks: [
            {
              list: [
                "Filmy, nagrania, pliki z napisami i inne przesłane pliki: dopóki plan jest aktywny i przez 90 dni po jego zakończeniu, aby mogli Państwo nadal je oglądać i pobierać. Potem są usuwane; piszemy do Państwa 14 dni i 1 dzień wcześniej. Jeśli wcześniej ponownie wybiorą Państwo plan, wszystko zostaje.",
                "Konto, profil gabinetu i logo: dopóki istnieje konto. Gdy usuną Państwo konto w Ustawieniach, natychmiast usuwamy z systemów produkcyjnych pliki, filmy, profil gabinetu i referencje rozliczeniowe, a także login, chyba że używają go Państwo również w innej aplikacji {brand}. Kopie w kopiach zapasowych serwera są nadpisywane w miarę ich rotacji; najpóźniej 30 dni po usunięciu nie przechowujemy żadnych danych DentVideo dotyczących konta, poza wymienionymi niżej. Nie przywracamy usuniętych kont z kopii zapasowych.",
                "Zdarzenia użycia: pozostają jako anonimowa statystyka; usunięcie konta usuwa ich powiązanie z gabinetem. Tagi kampanii przechowywane przy koncie są przechowywane, dopóki istnieje konto, i usuwane razem z nim (lub gdy wspólny login opuszcza DentVideo).",
                "Faktury i dokumenty płatności: przechowuje je Dodo Payments jako sprzedawca zgodnie z własnymi obowiązkami prawnymi, a my w zakresie wymaganym przez przepisy rachunkowe i podatkowe.",
                "Liczniki limitów zapytań: od minut do godzin.",
                "Gabinety, z którymi kontaktujemy się z indywidualnym demo: demo tworzymy sami na podstawie publicznych informacji o firmie (nazwa gabinetu, miasto, kraj, kolor marki i logo) i przechowujemy je najwyżej 60 dni, chyba że gabinet się zarejestruje. Aby usunąć demo wcześniej, prosimy napisać na {email}.",
                "Identyfikatory kliknięć reklam i zarejestrowane z nimi konwersje: usuwane 90 dni po kliknięciu. To, co już przekazaliśmy Google Ads, Google przechowuje zgodnie z własnymi zasadami.",
                "Pomiar Meta: Państwa odpowiedź na komunikat pozostaje w tej przeglądarce (zgoda 180 dni, a odmowa do czasu usunięcia danych tej witryny); identyfikator kliknięcia Meta usuwamy 90 dni po kliknięciu; identyfikatory Meta i user agent zapisane przy koncie 90 dni po kliknięciu (lub udzieleniu zgody) oraz wraz z kontem. To, co Meta już otrzymała, Meta przechowuje zgodnie z własnymi zasadami. Tam, gdzie piksel działa bez komunikatu, Państwa przeglądarka pamięta wizytę z reklamy przez 90 dni; jeśli wyłączą Państwo pomiar Meta, ten wybór pozostaje w przeglądarce do czasu usunięcia danych tej witryny.",
              ],
            },
          ],
        },
        {
          heading: "8. Prawa",
          blocks: [
            "Zależnie od prawa, które Państwa dotyczy, mogą Państwo żądać dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania i kopii w formacie umożliwiającym przeniesienie, a także sprzeciwić się przetwarzaniu opartemu na prawnie uzasadnionym interesie. Konto mogą Państwo usunąć samodzielnie w Ustawieniach. Prosimy pisać na {email}; odpowiadamy w ciągu miesiąca. Zgodę na pomiar reklam mogą Państwo w każdej chwili wycofać, pisząc na {email} albo, przed rejestracją, usuwając dane tej witryny w przeglądarce; wtedy usuwamy przechowywany identyfikator kliknięcia. Wycofanie zgody nie wpływa na wcześniejsze przetwarzanie.",
            "Zgodę na pomiar reklam Meta mogą Państwo w każdej chwili wycofać przyciskiem w sekcji 3 tej polityki: piksel Meta od razu przestaje działać, a jego pliki cookie są usuwane. Wycofanie obejmuje tę przeglądarkę i Państwa konto: od razu, jeśli są Państwo zalogowani, a w przeciwnym razie przy następnym logowaniu (lub założeniu konta) w tej przeglądarce. Wtedy usuwamy identyfikatory Meta zapisane przy koncie i nie przekazujemy Meta już nic na Państwa temat. Usunięcie danych tej witryny w przeglądarce również zatrzymuje w niej piksel Meta, ale nie obejmuje konta. Można też napisać na {email}. Aby Meta usunęła to, co już otrzymała, prosimy skorzystać z narzędzi prywatności Meta. Tam, gdzie piksel Meta działa bez komunikatu, ten sam przycisk go wyłącza („Proszę nie używać mojej wizyty do pomiaru reklam”): w ten sposób wnoszą Państwo sprzeciw wobec tego przetwarzania, a wybór obowiązuje do czasu usunięcia danych tej witryny w tej przeglądarce. Jeśli Państwa przeglądarka wysyła sygnał Global Privacy Control lub Do Not Track, piksel w ogóle się nie wczytuje.",
            "Mogą Państwo także złożyć skargę do organu ochrony danych: w Czarnogórze do Agencji Ochrony Danych Osobowych i Swobodnego Dostępu do Informacji; w UE/EOG do organu w swoim kraju (w Polsce do Prezesa UODO); w Wielkiej Brytanii do Information Commissioner's Office; w Turcji do Urzędu Ochrony Danych Osobowych (KVKK).",
            "Stosujemy czarnogórskie przepisy o ochronie danych osobowych oraz, w zakresie, w jakim mają zastosowanie do naszego przetwarzania, ogólne rozporządzenie UE o ochronie danych (RODO), UK GDPR i turecką ustawę nr 6698 o ochronie danych osobowych (KVKK).",
          ],
        },
        {
          heading: "9. Bezpieczeństwo",
          blocks: [
            "Połączenia są szyfrowane (HTTPS). Dane każdego gabinetu są w bazie odseparowane regułami dostępu, pliki są udostępniane wyłącznie przez krótkotrwałe podpisane linki, a dostęp do serwerów mają tylko osoby prowadzące DentVideo. Żaden system nie jest w pełni bezpieczny; jeśli naruszenie dotknie Państwa danych, poinformujemy o tym bez zbędnej zwłoki.",
          ],
        },
        { heading: "10. Dzieci", blocks: ["DentVideo jest usługą dla firm i nie jest przeznaczone dla osób poniżej 18 roku życia."] },
        {
          heading: "11. Zmiany",
          blocks: [
            "Aktualizujemy tę politykę, gdy zmienia się to, co robimy, i zmieniamy datę na górze strony. O istotnych zmianach informujemy posiadaczy kont e-mailem.",
          ],
        },
      ],
    },

    refunds: {
      title: "Polityka zwrotów",
      description: "Jak działa anulowanie i zwroty w subskrypcjach DentVideo.",
      intro: ["Ta polityka jest częścią naszego [Regulaminu](terms). W skrócie: można anulować w każdej chwili, dostęp trwa do końca opłaconego okresu, a jeśli usługa zawiodła, naprawimy to."],
      sections: [
        {
          heading: "1. Anulowanie",
          blocks: [
            "Mogą Państwo anulować w każdej chwili w Ustawieniach (Zarządzaj płatnościami) lub pisząc na {email}. Anulowanie zatrzymuje kolejne odnowienie; działa na koniec już opłaconego okresu miesięcznego, a do tego czasu dostęp pozostaje pełny. Pobrane filmy pozostają Państwa. Usunięcie konta również anuluje subskrypcję, ze skutkiem natychmiastowym.",
          ],
        },
        {
          heading: "2. Brak zwrotów za część okresu",
          blocks: [
            "Nie zwracamy niewykorzystanej części rozpoczętego okresu miesięcznego, chyba że wymaga tego prawo albo usługa zawiodła w sposób opisany niżej. Przy zmianie planu różnica za resztę bieżącego okresu jest od razu pobierana lub zaliczana na Państwa korzyść.",
          ],
        },
        {
          heading: "3. Gdy usługa zawiodła",
          blocks: [
            "Jeśli z naszej winy filmy z danego tygodnia nie zostały dostarczone lub nie nadawały się do użytku, prosimy o informację na {email} w ciągu 14 dni. Według naszego wyboru przygotujemy filmy z tego tygodnia ponownie albo zwrócimy część płatności za ten okres. Kilkudniowe opóźnienia spowodowane awarią u jednego z dostawców ani filmy odrzucone ze względów gustu nie są uznawane za błąd usługi.",
          ],
        },
        {
          heading: "4. Jak wypłacane są zwroty",
          blocks: [
            "Sprzedawcą (merchant of record) przy każdym zakupie DentVideo jest Dodo Payments, dlatego zwroty wypłaca Dodo Payments na pierwotny środek płatności, łącznie z podatkiem pobranym od zwracanej kwoty. Prosimy najpierw napisać do nas na {email}; można też zwrócić się do Dodo Payments na podstawie jego warunków dla kupujących. Bank może potrzebować kilku dni, by pokazać zwrot.",
          ],
        },
        {
          heading: "5. Prawa ustawowe",
          blocks: [
            "DentVideo jest sprzedawane firmom i profesjonalistom. Jeśli mimo to bezwzględnie obowiązujące przepisy przyznają Państwu prawo odstąpienia lub zwrotu, przysługuje ono niezależnie od tej polityki.",
          ],
        },
      ],
    },

    dpa: {
      title: "Umowa powierzenia przetwarzania danych",
      description: "Umowa powierzenia przetwarzania danych DentVideo zgodnie z art. 28 RODO: co przetwarzamy dla gabinetów, w jaki sposób i lista podprocesorów.",
      intro: [
        "Niniejsza Umowa powierzenia przetwarzania danych („DPA”) jest częścią [Regulaminu](terms) zawartego między gabinetem („administrator”) a {legalName} („podmiot przetwarzający”). Ma zastosowanie, gdy materiały wprowadzane przez gabinet do DentVideo zawierają dane osobowe, których administratorem jest gabinet. Zostaje zawarta z chwilą akceptacji Regulaminu; podpis nie jest potrzebny. Na życzenie udostępniamy ją również w formie podpisanej.",
      ],
      sections: [
        { heading: "1. Podmiot przetwarzający", blocks: [{ operator: true }] },
        {
          heading: "2. Przedmiot, charakter i cel",
          blocks: [
            "Przetwarzamy dane osobowe gabinetu wyłącznie w celu świadczenia DentVideo: przechowywania przesłanych plików, transkrypcji nagrań, pisania, nagrywania narracji i generowania filmów, przeprowadzania kontroli, wyświetlania wyników w bibliotece gabinetu i wysyłania e-maili usługi. Przetwarzanie trwa, dopóki gabinet korzysta z DentVideo, oraz przez okres usuwania z punktu 9.",
            {
              list: [
                "Osoby, których dane dotyczą: lekarze i personel gabinetu; osoby widoczne lub słyszalne na nagraniach przesłanych przez gabinet; pacjenci tylko wtedy, gdy gabinet prześle materiały pozwalające ich zidentyfikować.",
                "Kategorie danych: imiona i nazwiska, adresy e-mail, wizerunek i głos, transkrypcje, dane profilu gabinetu. DentVideo nie potrzebuje danych o zdrowiu; są przetwarzane tylko, jeśli gabinet je prześle. Wtedy gabinet odpowiada za podstawę prawną i wyraźną zgodę pacjenta.",
              ],
            },
          ],
        },
        {
          heading: "3. Polecenia",
          blocks: [
            "Przetwarzamy dane wyłącznie na udokumentowane polecenie gabinetu (czyli zgodnie z Regulaminem, niniejszą DPA i ustawieniami usługi, z których gabinet korzysta), chyba że prawo wymaga inaczej; wtedy informujemy o tym gabinet z wyprzedzeniem, o ile prawo tego nie zabrania. Jeśli uznamy, że polecenie narusza przepisy o ochronie danych, poinformujemy gabinet.",
          ],
        },
        { heading: "4. Poufność", blocks: ["Wszystkie osoby w {shortName} mające dostęp do danych są zobowiązane do zachowania poufności."] },
        {
          heading: "5. Środki bezpieczeństwa",
          blocks: [
            {
              list: [
                "Szyfrowanie w transmisji (HTTPS) dla każdego połączenia ze stroną, aplikacją i naszą bazą danych.",
                "Separacja danych każdego gabinetu regułami dostępu w bazie danych; gabinet może odczytać tylko własne wiersze i pliki.",
                "Pliki udostępniane wyłącznie przez krótkotrwałe podpisane linki; przesyłanie ograniczone typem i rozmiarem.",
                "Dostęp do serwerów i kont dostawców tylko dla osób prowadzących DentVideo.",
                "Limity zapytań i wydatków dla każdego płatnego etapu przetwarzania.",
                "Samodzielne usuwanie konta, które usuwa dane gabinetu zgodnie z punktem 9.",
              ],
            },
          ],
        },
        {
          heading: "6. Podprocesorzy",
          blocks: [
            "Gabinet udziela ogólnej zgody na korzystanie z podprocesorów wymienionych niżej. Nakładamy na każdego z nich obowiązki ochrony danych nie mniej ochronne niż niniejsza DPA, w zakresie, w jakim pozwalają na to ich standardowe warunki, i pozostajemy za nich odpowiedzialni.",
            { subprocessors: true },
            "Informujemy gabinet e-mailem co najmniej 30 dni przed dodaniem lub zmianą podprocesora. Jeśli gabinet sprzeciwi się z uzasadnionych przyczyn związanych z ochroną danych, a nie znajdziemy rozwiązania, może anulować subskrypcję, a my zwrócimy opłaty wniesione z góry za okres po zmianie.",
            "Nie są podprocesorami: Supabase to oprogramowanie open source, które sami uruchamiamy na wskazanym serwerze (Supabase Inc. nie otrzymuje danych). Podpowiedzi wyszukiwania Google i biblioteka wideo Pexels otrzymują tylko ogólne hasła wyszukiwania, nigdy dane osobowe. Dodo Payments działa w zakresie danych płatniczych jako odrębny administrator na podstawie własnych warunków.",
          ],
        },
        {
          heading: "7. Przekazywanie danych za granicę",
          blocks: [
            "Mamy siedzibę w Czarnogórze, poza UE/EOG, a niektórzy podprocesorzy przetwarzają dane w Stanach Zjednoczonych. Gdy RODO, UK GDPR lub inne właściwe prawo wymaga mechanizmu przekazania dla danych przesyłanych do nas lub do podprocesora, strony opierają się na decyzji stwierdzającej odpowiedni stopień ochrony, jeśli istnieje, a w przeciwnym razie na standardowych klauzulach umownych Komisji Europejskiej (moduł administrator–podmiot przetwarzający lub podmiot przetwarzający–podmiot przetwarzający, w razie potrzeby z brytyjskim aneksem), które podpisujemy na życzenie.",
          ],
        },
        {
          heading: "8. Pomoc, naruszenia i audyty",
          blocks: [
            {
              list: [
                "Pomagamy gabinetowi odpowiadać na żądania osób, których dane dotyczą, np. odnajdując lub usuwając materiały, w zakresie, na jaki pozwala usługa.",
                "Pomagamy gabinetowi w zakresie bezpieczeństwa, ocen skutków dla ochrony danych i konsultacji z organami, gdy dotyczą naszego przetwarzania.",
                "Zgłaszamy gabinetowi naruszenie ochrony danych osobowych dotyczące jego danych bez zbędnej zwłoki po jego stwierdzeniu, wraz z posiadanymi informacjami.",
                "Udostępniamy informacje niezbędne do wykazania zgodności z niniejszą DPA i umożliwiamy audyty po rozsądnym uprzedzeniu, nie częściej niż raz w roku, chyba że organ wymaga więcej, na koszt gabinetu.",
              ],
            },
          ],
        },
        {
          heading: "9. Usunięcie po zakończeniu",
          blocks: [
            "Gabinet może pobierać swoje filmy, dopóki plan jest aktywny, i przez 90 dni po jego zakończeniu; po tych 90 dniach usuwamy jego filmy i przesłane pliki, a gabinet otrzymuje e-mail 14 dni i 1 dzień wcześniej. Gdy gabinet usunie konto, natychmiast usuwamy jego dane z systemów produkcyjnych; kopie w kopiach zapasowych są nadpisywane w miarę rotacji i najpóźniej po 30 dniach nie przechowujemy żadnych danych gabinetu, chyba że prawo wymaga ich zachowania.",
          ],
        },
        {
          heading: "10. Prawo i pierwszeństwo",
          blocks: [
            "Niniejsza DPA podlega prawu i jurysdykcji Regulaminu, bez ograniczania praw osób, których dane dotyczą, ani organów na podstawie RODO lub innych właściwych przepisów o ochronie danych. W razie sprzeczności z Regulaminem w sprawach ochrony danych pierwszeństwo ma niniejsza DPA. Wiążący jest tekst angielski.",
          ],
        },
      ],
    },

    imprint: {
      title: "Nota prawna",
      description: "Nota prawna dentvideo.com: rejestr, numer podatkowy, dyrektor zarządzający i kontakt spółki BLS AI Automation DOO, Podgorica, Czarnogóra.",
      intro: ["Informacje o usługodawcy dentvideo.com (zgodnie z § 5 niemieckiej ustawy o usługach cyfrowych, DDG, i art. 5 unijnej dyrektywy o handlu elektronicznym)."],
      sections: [
        { heading: "Usługodawca", blocks: [{ operator: true }] },
        { heading: "Odpowiedzialny za treść", blocks: ["{director}, {address}."] },
        {
          heading: "Rozstrzyganie sporów",
          blocks: [
            "DentVideo jest oferowane firmom i profesjonalistom. Nie mamy obowiązku ani zamiaru uczestniczyć w postępowaniach w sprawie rozstrzygania sporów przed konsumenckim sądem polubownym.",
          ],
        },
      ],
    },
  },
};
