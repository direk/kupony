# kupON dla Home Assistant

Lokalny portfel papierowych kuponów, zaprojektowany przede wszystkim na telefon. Działa też na komputerze. Aplikacja dla Home Assistant OS, dostępna do instalacji bezpośrednio z tego repozytorium.

**Wersja 0.0.5 · aarch64 / amd64**

[![Dodaj repozytorium kupON do Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fdirek%2Fkupony)

[![Sprawdzenia](https://github.com/direk/kupony/actions/workflows/checks.yml/badge.svg)](https://github.com/direk/kupony/actions/workflows/checks.yml)

![Portfel kuponów](https://raw.githubusercontent.com/direk/kupony/main/podglad/komputer.png)

[Podgląd telefonu](https://raw.githubusercontent.com/direk/kupony/main/podglad/telefon.png) · [Tryb jasny](https://raw.githubusercontent.com/direk/kupony/main/podglad/komputer-jasny.png) · [Kod przy kasie](https://raw.githubusercontent.com/direk/kupony/main/podglad/kod-przy-kasie.png)

## Co działa

- Domyślny „Motyw Home Assistant”: dopasowanie kolorów i trybu jasnego/ciemnego do HA. Menu motywu na górnej belce pozwala też wybrać ręcznie tryb jasny lub ciemny i zapamiętuje wybór na urządzeniu.

- Skanowanie kodu aparatem i odczyt ze zdjęcia, bez wysyłania zdjęć do zewnętrznych usług.
- Rozpoznawanie formatu kodu oraz zapis jego treści z zachowaniem zer na początku.
- Sklep, kwota lub procent rabatu, opis, dodatkowe warunki, okres ważności i wybrane dni tygodnia.
- Widoki aktywnych, dostępnych dzisiaj i archiwalnych kuponów, wyszukiwanie i filtr sklepu.
- Duży czarny kod na białym tle przy kasie; próba utrzymania włączonego ekranu, jeśli przeglądarka to obsługuje.
- Edycja, usuwanie, oznaczanie wykorzystania i przywracanie kuponów.
- Eksport danych do JSON. W tej wersji nie ma importowania pliku; odtwarzanie całej aplikacji zapewnia kopia zapasowa Home Assistant.
- SQLite w `/data/coupons.sqlite3`; dane przetrwają restart i aktualizację aplikacji. Portfel jest wspólny dla użytkowników mających dostęp do aplikacji.
- Logowanie przez Home Assistant Ingress, bez publikowania dodatkowego portu.

Opis, rabat i terminy wpisuje się ręcznie z papierowego kuponu. Aplikacja odczytuje kod, nie wykonuje OCR opisu.

## Instalacja w Home Assistant OS

1. Kliknij powyższy przycisk **Add app repository to My Home Assistant**. Jeśli używasz My Home Assistant pierwszy raz, wskaż adres swojej instancji, a następnie potwierdź dodanie repozytorium.
2. Otwórz **Ustawienia → Aplikacje / Apps → Zainstaluj aplikację**. W sekcji **kupON — aplikacje Home Assistant** wybierz **kupON**, a następnie **Zainstaluj**. Pierwsze budowanie potrzebuje internetu i może potrwać kilka minut.
3. Wybierz **Uruchom**, włącz **Uruchamianie przy starcie** i **Pokaż na pasku bocznym**, a następnie **Otwórz interfejs WWW**.
4. Na telefonie otwórz Home Assistant przez **HTTPS**, pozwól na dostęp do aparatu i zeskanuj pierwszy kupon. Jeśli widok osadzony lub aplikacja mobilna blokuje kamerę, spróbuj przeglądarki telefonu albo odczytu ze zdjęcia.

Jeśli przycisk nie otworzy okna dodawania, w sklepie aplikacji wybierz **⋮ → Repozytoria** i dodaj ręcznie adres:

```text
https://github.com/direk/kupony
```

W starszych wersjach Home Assistant sekcja Aplikacje występuje pod nazwą Dodatki. Po dodaniu repozytorium odśwież sklep, jeśli aplikacja nie pojawi się od razu.

Obsługiwane architektury: **aarch64** (np. nowsze Raspberry Pi z systemem 64-bit) i **amd64**. Obraz jest budowany lokalnie przez Home Assistant. Instalacja na fizycznym urządzeniu Home Assistant wymaga jeszcze próby.

### Aktualizacje

Nowa wersja pojawi się w Home Assistant po odświeżeniu informacji o repozytorium. Przed aktualizacją utwórz kopię aplikacji. Baza danych w `/data` pozostaje zachowana.

## Pierwszy kupon

1. Dotknij **Dodaj kupon** i skieruj tylny aparat na cały kod; zadbaj o ostrość i światło.
2. Po odczycie wpisz sklep, rabat i opis. Dodaj datę końcową, ewentualnie początkową albo konkretny dzień: ustaw tę samą datę w obu polach.
3. Jeśli kupon działa tylko w wybrane dni tygodnia, zaznacz je. Brak zaznaczenia oznacza wszystkie dni w podanym okresie.
4. Wybierz **Zapisz kupon**. Przy kasie otwórz **Pokaż kod** i zwiększ jasność telefonu. Po realizacji wybierz **Oznacz jako wykorzystany**.

Daty graniczne są wliczane do okresu ważności. Kupony bez dat nie wygasają automatycznie. Datę „dzisiaj” wyznacza lokalny czas telefonu lub komputera.

## Kody i ograniczenia

Obsługiwane formaty: EAN-13, EAN-8, UPC-A, Code 128, Code 39, Code 93, ITF, Codabar, QR, Data Matrix, PDF417 i Aztec. Automatyczne testy generują i odczytują przykład każdego z tych 12 formatów, porównując treść i format. Code 93 odtwarzany jest z cyframi kontrolnymi; Codabar zachowuje znaki start/stop.

UPC-E oraz GS1 DataBar nie są obecnie obsługiwane. Warianty GS1, dane binarne i nietypowe znaki sterujące wymagają osobnej obsługi. Rozpoznane przez skaner kody ze znacznikami GS1-128 lub znakami sterującymi są odrzucane zamiast zapisywania niepełnej treści. Nie jest to gwarancja obsługi wszystkich wariantów QR/Data Matrix. Zachowaj oryginał dla kodów specjalnych.

Kod odtwarzamy z odczytanej treści, nie ze zdjęcia papieru. Bardzo długi kod może wymagać obrócenia telefonu. Skuteczność skanowania zależy od czytnika przy kasie; starsze czytniki laserowe mogą nie odczytać ekranu. Regulamin sklepu może wymagać oryginału papierowego. Przetestuj pierwszy kupon w danym sklepie, zanim zrezygnujesz z noszenia papieru.

Aplikacja potrzebuje połączenia z Home Assistant podczas używania; nie jest portfelem offline poza zasięgiem serwera. Dostęp poza domem wymaga istniejącego zdalnego dostępu do Home Assistant, np. VPN lub Home Assistant Cloud. Nie otwieraj bezpośrednio portu serwera aplikacji do internetu.

## Motyw aplikacji

Domyślnie kupON używa opcji **Motyw Home Assistant**. Odczytuje kolory z osadzającego go interfejsu HA: tło, karty, tekst, obramowania i akcenty. Zmiana motywu HA jest odwzorowywana automatycznie, bez odświeżania kupON. Integracja odczytuje wyłącznie style strony nadrzędnej; nie wymaga tokena ani dostępu do API HA.

Pod ikoną palety na górnej belce można wybrać **Motyw Home Assistant**, **Ciemny** lub **Jasny**. Wybór jest zapamiętywany osobno na każdym urządzeniu. Nowy tryb HA jest domyślny również dla wcześniejszych instalacji, dopóki użytkownik nie wybierze trybu w nowym menu.

Automatyczne dopasowanie działa podczas osadzenia przez standardowy Ingress, gdy przeglądarka pozwala odczytać style HA z tej samej domeny. Przy otwarciu aplikacji samodzielnie, niepełnym motywie lub blokadzie dostępu do strony nadrzędnej używany jest zapasowy tryb ciemny. Ręczne motywy działają również wtedy. Kod przy kasie zawsze zachowuje białe tło i czarne kreski.

## Kopie zapasowe

Uwzględnij aplikację **kupON** w kopii zapasowej Home Assistant. Zawiera ona katalog `/data` wraz z bazą. Ikona pobierania w prawym górnym rogu dodatkowo eksportuje czytelny plik JSON, który zawiera również kody — przechowuj go prywatnie.

## Uruchomienie na komputerze

Wymagania: Node.js 22+ i Python 3.11+.

```sh
cd kupony
npm ci
npm run build
python3 server/server.py
```

Otwórz http://127.0.0.1:8099. Dane trafiają do `kupony/.local-data`. Serwer lokalny domyślnie nasłuchuje wyłącznie na tym komputerze. W aplikacji Docker ustawia tryb Ingress i katalog `/data`.

Podczas pracy nad interfejsem uruchom dodatkowo `npm run dev`. Vite przekazuje zapytania do lokalnego serwera na porcie 8099.

## Sprawdzenia

```sh
cd kupony
npm run build
npm test
python3 -m unittest discover -s tests -v
```

Testy kodów sprawdzają odtwarzanie i ponowny odczyt 12 formatów; testy serwera sprawdzają trwałość danych, zachowanie zer w kodzie, edycję, usunięcie, walidację dat i ograniczenie dostępu Ingress. Lokalne sprawdzenie przeglądarki obejmuje widok telefonu i komputera, formularz, ekran kodu, archiwum oraz odświeżenie strony. Fizyczny aparat, czytnik kasowy i instalacja na Home Assistant wymagają próby na docelowych urządzeniach.

## Dokumentacja wykorzystanych rozwiązań

- [Home Assistant: Ingress i udostępnienie interfejsu](https://contributors.home-assistant.io/apps/guides/ingress/)
- [ZXing Browser: aparat i odczyt zdjęć](https://github.com/zxing-js/browser)
- [bwip-js: odtwarzanie kodów](https://github.com/metafloor/bwip-js)
