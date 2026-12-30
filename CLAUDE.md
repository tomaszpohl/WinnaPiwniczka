# Winna piwniczka – zasady pracy dla modelu

Prywatna aplikacja PWA na telefon: pamiętnik win z wyszukiwaniem ich w sklepach.
Właściciel pisze po polsku. Odpowiadaj po polsku; teksty w aplikacji i nazwy w kodzie są po polsku.

## Zanim zaczniesz

1. Pracuj na aktualnym kodzie z https://github.com/tomaszpohl/WinnaPiwniczka, gałąź `main`, nie na wcześniejszych kopiach.
2. Przeczytaj dokumenty. Są w projekcie Claude „Winna piwniczka”, a nie w repozytorium. Jeśli ich nie widzisz, poproś o wklejenie; nie zgaduj treści.
   - `backlog.md`, sekcja „Zdecydowane”: zakres pracy.
   - `spec/winna-piwniczka.md`: jak aplikacja działa teraz.
   - `decyzje.md`: gdy chcesz zaproponować inne rozwiązanie.
   - `wydawanie.md`: gdy przygotowujesz wersję.
3. Uruchom testy, żeby znać stan przed zmianą (sekcja „Testy”).

Pierwszeństwo przy sprzeczności: decyzja właściciela, potem specyfikacja, potem kod. Sprzeczność zgłoś.

## Jak pracować

- Realizuj tylko pozycje z sekcji „Zdecydowane”. Inne problemy i pomysły tylko zgłoś.
- Najpierw plan, potem czekaj na zgodę. Kod dopiero po niej.
- Decyzje: ponumerowane warianty i rekomendacja. Nie rozstrzygaj sam. Najwyżej jedno pytanie naraz.
- Zmiana wyglądu: najpierw makieta (link w `karta-projektu.md`), potem kod.
- Mów wprost, czego nie sprawdziłeś, np. telefonu, aparatu, Google Lens, schowka.
- Komendy dla właściciela podawaj w rozmowie jako bloki do wklejenia w PowerShell, z folderem `C:\Users\Tomek\Projects\WinnaPiwniczka`. Bez plików `.ps1`.

## Technika

- HTML, CSS i JavaScript, bez kompilacji i bibliotek. Nowe zależności tylko za zgodą właściciela.
- Bez API, kosztów i pobierania danych ze stron. Sieci używają tylko linki do wyszukiwarek i Lens przez „Udostępnij”.
- Skrypty dzielą jeden zakres, więc kolejność w `index.html` ma znaczenie: `aplikacja.js` jest ostatni.
- Dane: IndexedDB. Klucze i nazwy są w specyfikacji, punkt 6.
- Zmiana układu bazy: podnieś `WERSJA` w `baza.js` i tylko dodawaj magazyny lub pola. Stare dane i stare kopie muszą się wczytywać. Uprzedź właściciela, że po takiej zmianie nie da się wrócić do poprzedniej wersji.
- Butelki „W domu” leżą w magazynie `zdjecia` jako rekordy z polem `butelka`, żeby v2.0 nadal otwierała bazę (`decyzje.md`, 2026-12-29). Czytaj je przez `Baza.butelki()`, a same zdjęcia przez `Baza.zdjecia()`, które butelki pomija. Rekord musi mieć `typ` i `dane`, bo inaczej v2.0 nie wczyta własnej kopii.
- Tekst od użytkownika i ze schowka wstawiaj przez `textContent`, nigdy jako HTML.
- Przycisk „wstecz” w telefonie obsługuje historia przeglądarki (`popstate`). Nowe okno albo ekran musi go obsłużyć.
- Przycisk, który cofa, woła `cofnij()`, a zamykający okno bez zmiany historii albo otwierający pytanie o usunięcie `pominDrugieDotkniecie()` (oba w `aplikacja.js`). Dopisz go do listy w `b-dotkniecia.spec.js`.
- Własne pozycje zmieniaj razem z winami, butelkami i „Chcę spróbować” tylko przez `Baza.zmienWlasne()`: jedna transakcja, wszystko albo nic. Kraj przy regionie może mieć inną pisownię niż na liście krajów, więc porównuj go przez `taSama()`, a nie znak w znak.
- Pola producent, kraj, region, szczepy, kolor, rodzaj i profil doszły do butelek i „Chcę spróbować” w v2.4 (w „Chcę spróbować” także rocznik, cena i miejsce). Zapisuj zawsze cały zestaw, także pusty. Brak zestawu (`maNowePola()`) znaczy „zapisane przed v2.4”: taka butelka bierze dane z wpisu (ale nigdy zdjęcie), a kopia bez zestawu niczego nie kasuje. Nie dopisuj zestawu przy okazji.
- Listy, podpowiedzi, „Szukaj po zdjęciu” i „Wklej opis” są wspólne dla trzech formularzy. Który jest otwarty, mówi `otwartyFormularz()`. Nowe pole dopisz do wzoru `wzor-szczegolow` w `index.html`.
- „Usuń zdjęcie” to osobna informacja (`usunieteZdjecie`), bo brak nowego zdjęcia znaczy „bez zmian”.
- Publikacja: GitHub Pages z gałęzi `main`, https://tomaszpohl.github.io/WinnaPiwniczka/.

## Mapa plików

| Obszar | Pliki |
| --- | --- |
| Ekrany i okna | `index.html`, `style.css` |
| Lista, szczegóły, formularz wina, filtry, start | `aplikacja.js` |
| „Chcę spróbować” i przełączanie zakładek | `chce.js` |
| „W domu”: butelki, „Otwieram”, „Kupiłem”, „Mam w domu” | `dom.js` |
| „Własne pozycje”: poprawianie i usuwanie | `wlasne.js` |
| Zdjęcie na cały ekran | `zdjecie.js` |
| Wspólne pola trzech formularzy, listy, podpowiedzi, dane butelki i łączenie | `pola.js` |
| Kopia danych i ustawienia | `kopia.js` |
| „Wklej opis”: rozpoznawanie i okno | `opis.js` |
| Szkice formularzy | `szkic.js` (szkic butelki także w `dom.js`, pozycji w `chce.js`) |
| Kraje, regiony, szczepy, kolory szczepów | `listy.js` |
| Baza na telefonie | `baza.js` |
| Offline i instalacja | `sw.js`, `manifest.webmanifest`, `ikona-*.png` |
| Testy | `testy/`, `playwright.config.js`, `package.json` (wspólne kroki: `testy/pomoc.js`) |

## Testy

- Uruchomienie wszystkich: `npm test`. Jeden plik: `npx playwright test 5-`. Pierwszy raz: `npm ci`, potem `npm run test:instalacja` (przeglądarka do testów).
- Gdy przeglądarka jest już w systemie, a nie da się jej pobrać, podaj ścieżkę w zmiennej `PRZEGLADARKA_TESTOW`.
- **Szybciej w środowisku Claude (2 rdzenie):** podaj w tej zmiennej `chrome-headless-shell`, a nie pełne `chrome`, i uruchom `npx playwright test --workers=8`. Pełny zestaw (494 testy) trwał tak 6,4 min zamiast ok. 11,5. Ścieżkę znajdziesz przez `find /opt/pw-browsers/chromium_headless_shell-* -name chrome-headless-shell -type f`. Polecenie dłuższe niż 10 minut jest przerywane.
- **Kiedy co uruchamiać:** przed zmianami nic, jeśli poprzednia wersja jest sprawdzona, a kod w repozytorium się od niej nie różni. W trakcie pracy tylko pliki dla zmienianych części. Na końcu raz pełny zestaw, zawsze przed oddaniem paczki i po ostatniej zmianie w kodzie.
- Test, który przy 8 naraz przekroczy limit czasu, uruchom osobno. Gdy wtedy przejdzie, to obciążenie, ale napisz o tym właścicielowi. Inny czerwony wynik to błąd do wyjaśnienia.
- Playwright to jedyna zależność i służy tylko do testów. Aplikacja nadal nie ma zależności.
- `testy/dane` powstało prawdziwym kodem v1.3, v1.5, v1.6, v1.8, v1.9, v2.0, v2.1, v2.3 i v2.4. Nie poprawiaj tych plików ręcznie. Gdy nowa wersja zmienia dane, dodaj dane z poprzedniej: `node testy/przygotuj-dane.js v[numer]`, i dopisz ją do pętli w `1-aktualizacja.spec.js` i `2-kopia.spec.js`.
- `0-powrot.spec.js` uruchamia prawdziwą v1.9, v2.0, v2.1, v2.2, v2.3 i v2.4 z historii repozytorium: aktualizacja, powrót i kopie w obie strony. Od v2.0 także z butelkami, a dla v2.1 z poprawionymi pozycjami i usuniętymi zdjęciami, a dla v2.3 z nowymi polami i szkicami, a dla v2.4 z powtórzonym regionem i szkicem „Otwieram”. Potrzebuje pełnej historii (`git log`).
- Zwykłe kliknięcie w teście czeka, aż minie ochrona przed drugim dotknięciem (`pomoc.js`). Podwójne dotknięcia sprawdzaj przez `touchscreen.tap`.
- Testy nie sprawdzają telefonu: aparatu, galerii, „Udostępnij” z Lens, prawdziwego schowka, klawiatury, instalacji ani pobrania nowej wersji. To sprawdza właściciel.
- Testy zapisuj w repozytorium i dołączaj do paczki. Test, który został tylko w rozmowie, przepada.
- Nowa funkcja ma nowy test. Naprawiony błąd ma test, który by go wykrył.
- Najpierw to, co najwięcej kosztuje przy błędzie: aktualizacja ze starszych danych, zapis i wczytanie kopii, usuwanie, szkic. Potem rozpoznawanie opisów, na końcu wygląd.
- „Wklej opis”: poproś właściciela o 3–5 prawdziwych opisów. Do repozytorium wpisz zmyślone o tym samym układzie: taki sam początek zdania, kolejność i odmiana. Na prawdziwych sprawdź przed oddaniem i podaj wynik, np. „4 z 4”.
- `f-regiony.spec.js` sprawdza poprawki nazw na losowych, zmyślonych danych, bez funkcji aplikacji, które je liczą. Uruchom go po każdej zmianie w `policzPoprawke()`.
- Test nie może zależeć od dzisiejszej daty. Datę ustaw jawnie.
- Czerwony test to błąd do wyjaśnienia. Nie osłabiaj sprawdzeń, żeby przeszedł.

## Nowa wersja

1. Podnieś numer w dwóch plikach: `WERSJA` w `sw.js` i każde `?v=` w `index.html`. Bez tego telefon pokaże starą wersję. „Ustawienia” czytają numer z `?v=`, więc nie wpisuj go nigdzie indziej.
2. Nowe pliki aplikacji dopisz do `PLIKI` w `sw.js`. Testów tam nie dopisuj.
3. Uruchom testy: `npm test`.
4. Zaktualizuj dokumenty i przygotuj paczkę według `wydawanie.md`.

## Nie rób

- Nie wysyłaj zmian do repozytorium bez wyraźnej prośby. Commit i wypchnięcie robi właściciel.
- Repozytorium jest publiczne: bez prawdziwych win, zdjęć, opisów z Google, kopii danych, zrzutów ekranu, haseł, kluczy i prywatnego e-maila.
- Nie zmieniaj nazw baz, magazynów i kluczy ani adresu aplikacji. Użytkownik straciłby dane.
- Nie zmieniaj ani nie usuwaj wpisów i własnych pozycji list właściciela przy aktualizacji.
