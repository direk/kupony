# kupON dla Home Assistant

Lokalny portfel papierowych kuponów, zaprojektowany przede wszystkim na telefon. Działa też na komputerze. Aplikacja dla Home Assistant OS, dostępna do instalacji bezpośrednio z tego repozytorium.

**Wersja 0.0.7 · aarch64 / amd64**

[![Dodaj repozytorium kupON do Home Assistant](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fdirek%2Fkupony)

[![Sprawdzenia](https://github.com/direk/kupony/actions/workflows/checks.yml/badge.svg)](https://github.com/direk/kupony/actions/workflows/checks.yml)

![Portfel kuponów](https://raw.githubusercontent.com/direk/kupony/main/podglad/komputer.png)

[Podgląd telefonu](https://raw.githubusercontent.com/direk/kupony/main/podglad/telefon.png) · [Tryb jasny](https://raw.githubusercontent.com/direk/kupony/main/podglad/komputer-jasny.png) · [Kod przy kasie](https://raw.githubusercontent.com/direk/kupony/main/podglad/kod-przy-kasie.png)

## Co działa

- Domyślny „Motyw Home Assistant”: dopasowanie kolorów i trybu jasnego/ciemnego do HA. Menu motywu na górnej belce pozwala też wybrać ręcznie tryb jasny lub ciemny i zapamiętuje wybór na urządzeniu.

- Skanowanie kodu aparatem i lokalne OCR zdjęcia kuponu: sklep, rabat i termin jako propozycje do sprawdzenia.
- Rozpoznawanie formatu kodu oraz zapis jego treści z zachowaniem zer na początku.
- Sklep, kwota lub procent rabatu, opis, dodatkowe warunki, okres ważności i wybrane dni tygodnia.
- Widoki aktywnych, dostępnych dzisiaj i archiwalnych kuponów, wyszukiwanie i filtr sklepu.
- Duży czarny kod na białym tle przy kasie; próba utrzymania włączonego ekranu, jeśli przeglądarka to obsługuje.
- Edycja, usuwanie, oznaczanie wykorzystania i przywracanie kuponów.
- Eksport danych do JSON. W tej wersji nie ma importowania pliku; odtwarzanie całej aplikacji zapewnia kopia zapasowa Home Assistant.
- SQLite w `/data/coupons.sqlite3`; dane przetrwają restart i aktualizację aplikacji. Portfel jest wspólny dla użytkowników mających dostęp do aplikacji.
- Logowanie przez Home Assistant Ingress, bez publikowania dodatkowego portu.

Zdjęcie całego kuponu może automatycznie uzupełnić sklep, rabat i termin ważności. Propozycje OCR zawsze sprawdzasz w formularzu przed zapisem. Opis kuponu uzupełniasz ręcznie.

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

## Lokalne OCR zdjęcia kuponu

Wybierz **Dodaj kupon → Odczytaj cały kupon ze zdjęcia** albo **Uzupełnij ze zdjęcia kuponu** w formularzu. Zrób ostre, proste zdjęcie z nazwą sklepu, rabatem, terminem i całym kodem. Obsługiwane są zdjęcia, które przeglądarka potrafi otworzyć (najpewniej JPG/PNG), do 20 MB.

Silnik Tesseract.js i modele polskiego oraz angielskiego są dołączane podczas budowania aplikacji. Odczyt działa w przeglądarce urządzenia, bez usług OCR w chmurze. Podczas pracy pliki silnika i modeli są pobierane wyłącznie z tej samej aplikacji HA. Zdjęcie i pełny odczytany tekst nie są wysyłane do serwera ani zapisywane w bazie; po zatwierdzeniu zapisywane są tylko pola kuponu.

OCR proponuje sklep, rabat i daty ważności. Sklep rozpoznaje z listy popularnych sieci, wcześniej zapisanych sklepów lub etykiety „Sklep:”. Logo bez czytelnej nazwy może wymagać ręcznego uzupełnienia. Obsługiwane są m.in. daty liczbowe, polskie nazwy miesięcy, pojedynczy dzień i zakresy dat. Gdy brakuje roku, formularz wyraźnie ostrzega, że zaproponowany rok trzeba sprawdzić. Kilka różnych rabatów lub sprzeczne daty pozostają do ręcznego wyboru.

Wypełniane są tylko puste pola. Możesz porównać propozycje ze zdjęciem i odczytanym tekstem, poprawić je i uzupełnić opis. Przed **Zapisz kupon** trzeba zaznaczyć potwierdzenie sprawdzenia danych. Import zdjęcia nie zapisuje kuponu automatycznie. Jeśli kod nie zostanie odczytany, uzupełnij go ręcznie albo odczytaj inne zdjęcie. Anulowanie zachowuje wcześniej wpisane pola.

Małe zdjęcia są powiększane przed odczytem. Jeśli pierwszy odczyt jest niepełny lub niepewny, aplikacja wykonuje dodatkowy odczyt z innym układem tekstu, w skali szarości i z poprawionym kontrastem. Propozycje są porównywane osobno dla każdego pola; sprzeczne kwoty i daty pozostają do sprawdzenia ręcznie. Fragmenty tekstu są porządkowane według położenia na zdjęciu.

Vouchery z napisem „do wykorzystania / w dniu” otrzymują tę samą datę początkową i końcową. Nazwa sklepu może zostać odtworzona z dokładnych fragmentów jego adresu strony, także gdy OCR rozdzieli je na wiersze lub odczyta w odwrotnej kolejności. Niepewne rozpoznanie symbolu waluty przy wartości vouchera jest wyraźnie oznaczane. Kwota minimalnych zakupów nie jest proponowana jako rabat.

Przy kilku wykrytych obszarach z kodami aplikacja prosi o zdjęcie jednego kuponu lub ręczne wpisanie właściwego kodu, zamiast automatycznie przypisywać kod z sąsiedniego fragmentu paragonu. Niewyraźny kod może pozostać nieodczytany. Do kodów najlepiej użyć pełnej rozdzielczości zdjęcia, a nie małej miniatury.

Pierwszy odczyt może potrwać dłużej; szybkość zależy od telefonu i zdjęcia. Nieostre zdjęcia, odblaski, zagięcia i kilka kodów na jednym zdjęciu mogą wymagać poprawek. Modeli OCR jest więcej niż samego interfejsu — pliki lokalne zwiększają rozmiar zbudowanej aplikacji o około 55 MB.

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

Testy OCR obejmują rozróżnianie rabatu od minimalnej kwoty zakupów, niejednoznaczne sklepy i rabaty, polskie miesiące, zakresy, brak roku, błędne daty oraz daty wydruku. Lokalny test przeglądarkowy sprawdził rzeczywisty odczyt przygotowanego zdjęcia po polsku, odczyt kodu, wypełnienie formularza, wymagane potwierdzenie, zachowanie ręcznych wpisów, anulowanie, brak modelu oraz brak żądań do zewnętrznych usług. Testy kodów sprawdzają odtwarzanie i ponowny odczyt 12 formatów; testy serwera sprawdzają trwałość danych, zachowanie zer w kodzie, edycję, usunięcie, walidację dat i ograniczenie dostępu Ingress. Lokalne sprawdzenie przeglądarki obejmuje widok telefonu i komputera, formularz, ekran kodu, archiwum oraz odświeżenie strony. Fizyczny aparat, czytnik kasowy i instalacja na Home Assistant wymagają próby na docelowych urządzeniach.

## Dokumentacja wykorzystanych rozwiązań

- [Home Assistant: Ingress i udostępnienie interfejsu](https://contributors.home-assistant.io/apps/guides/ingress/)
- [ZXing Browser: aparat i odczyt zdjęć](https://github.com/zxing-js/browser)
- [bwip-js: odtwarzanie kodów](https://github.com/metafloor/bwip-js)

- [Tesseract.js: lokalny silnik OCR](https://github.com/naptha/tesseract.js)
