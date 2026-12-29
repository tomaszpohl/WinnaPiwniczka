'use strict';

// Numer działającej wersji: z adresu, pod którym przeglądarka uruchomiła ten plik (index.html, „?v=”).
const WERSJA_APLIKACJI = new URL(document.currentScript.src).searchParams.get('v');

const $ = (id) => document.getElementById(id);
const POLA_TEKSTOWE = ['nazwa', 'data', 'notatka', 'producent', 'rocznik', 'cena', 'miejsce', 'profil'];
const GWIAZDA = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z';

let wlasne = [];          // własne pozycje list
let wpis = null;          // otwarty formularz
let lista = '';           // otwarta lista: kraj / region / szczep
let celListy = null;      // dokąd trafia wybór z listy: formularz albo okno „Wklej opis”
let doOtwarcia = null;    // wpis z podpowiedzi „To wino już masz”, czeka na „Odrzuć zmiany”
let ekran = 'lista';
let zapisuje = false;
let pozaFormularzem = false;  // przycisk „wstecz” cofnął historię, a formularz nadal widać
let adresyMiniatur = [];
let ogladany = null;      // otwarte szczegóły: { wino, zdjecie }
let otwiera = false;
let usuwa = false;
let udostepnia = false;
let przewiniecieListy = 0;
let karty = [];           // karty na liście: { wino, li }
let filtry = bezFiltrow();  // włączone filtry; znikają po zamknięciu aplikacji
let tylkoKupie = false;   // przycisk „Kupię ponownie” nad listą
let doKupienia = new Set();  // numery wpisów, które pokazuje ten przycisk
let wybierane = null;     // zaznaczenia w otwartym oknie filtrów

// Adresy wyszukiwarek w jednym miejscu.
const SKLEPY = {
  google: (nazwa) => 'https://www.google.com/search?q=' + encodeURIComponent(nazwa),
  ws: (nazwa) => 'https://www.wine-searcher.com/find/'
    + nazwa.split(/[\s/\\]+/).filter(Boolean).map(encodeURIComponent).join('+'),
};

/* ---------- pomocnicze ---------- */

// Stały, ukryty numer (UUID v4). Działa też bez https.
function nowyNumer() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function dzisiaj() {
  const d = new Date();
  const dwa = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dwa(d.getMonth() + 1)}-${dwa(d.getDate())}`;
}

// Do wyszukiwania: bez wielkości liter, polskich znaków i akcentów.
const uprosc = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
// Ta sama nazwa na liście: bez względu na wielkość liter, akcenty i podwójne spacje.
const taSamaNazwa = (a, b) => uprosc(a.trim().replace(/\s+/g, ' ')) === uprosc(b.trim().replace(/\s+/g, ' '));
const poPolsku = (a, b) => a.nazwa.localeCompare(b.nazwa, 'pl');
const najnowsze = (a, b) => b.data.localeCompare(a.data) || b.utworzono.localeCompare(a.utworzono);
// Kolejne degustacje: ta sama nazwa i ten sam rocznik.
const kluczWina = (w) => uprosc(w.nazwa.trim().replace(/\s+/g, ' ')) + '|' + (w.rocznik || '').trim();
const liczba = (n) => n.toFixed(1).replace('.', ',');

function element(tag, klasa, tekst) {
  const el = document.createElement(tag);
  if (klasa) el.className = klasa;
  if (tekst !== undefined) el.textContent = tekst;
  return el;
}

/* ---------- cofanie przyciskiem ---------- */

// Szybkie drugie dotknięcie przycisku, który cofa, nic nie robi. Mogłoby trafić w ten sam przycisk, zanim przeglądarka
// się cofnie, albo w to, co na nowym ekranie leży w tym samym miejscu.
const CZAS_DRUGIEGO = 400;     // ms od pokazania nowego ekranu
const NAJDLUZSZE_COFANIE = 3000;  // gdyby przeglądarka nie dała znać, że się cofnęła
const TO_SAMO_MIEJSCE = 40;    // px
let dotkniecie = { x: 0, y: 0 };  // ostatnie przyjęte dotknięcie
let ochrona = null;            // { x, y, od, czeka, koniec }

// Wszystkie przyciski, które cofają, robią to tędy.
function cofnij(ile = 1) {
  pominDrugieDotkniecie();
  ochrona.czeka = true;
  history.go(-ile);
}

// Dla przycisków, które zmieniają ekran albo zamykają okno bez cofania historii.
function pominDrugieDotkniecie() {
  ochrona = { ...dotkniecie, od: performance.now(), czeka: false, koniec: Infinity };
  odliczDrugie(ochrona);
}

// Czas liczymy od chwili, gdy nowy ekran naprawdę widać, więc na wolnym telefonie jest go tyle samo.
function odliczDrugie(ta) {
  ta.koniec = Infinity;
  requestAnimationFrame(() => requestAnimationFrame(() => { ta.koniec = performance.now() + CZAS_DRUGIEGO; }));
}

function pilnujDotkniecia(e) {
  if (ochrona) {
    // „timeStamp” to chwila dotknięcia, także gdy zajęty telefon obsługuje je później.
    const kiedy = e.timeStamp;
    const trwa = kiedy < ochrona.od + NAJDLUZSZE_COFANIE && (ochrona.czeka || kiedy < ochrona.koniec);
    const tuSamo = Math.hypot(e.clientX - ochrona.x, e.clientY - ochrona.y) < TO_SAMO_MIEJSCE;
    if (trwa && (ochrona.czeka || tuSamo)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (!trwa) ochrona = null;
  }
  if (e.type === 'click' && e.isTrusted) dotkniecie = { x: e.clientX, y: e.clientY };
}
// „mousedown”: pominięte dotknięcie nie ustawia też kursora w polu.
for (const rodzaj of ['mousedown', 'click']) window.addEventListener(rodzaj, pilnujDotkniecia, true);
window.addEventListener('popstate', () => {
  if (!ochrona || !ochrona.czeka) return;
  ochrona.czeka = false;
  odliczDrugie(ochrona);
}, true);

function pokaz(nazwa) {
  ekran = nazwa;
  $('ekran-lista').hidden = nazwa !== 'lista';
  $('ekran-szczegoly').hidden = nazwa !== 'szczegoly';
  $('ekran-form').hidden = nazwa !== 'form';
  $('ekran-wybor').hidden = nazwa !== 'wybor';
  $('ekran-ustawienia').hidden = nazwa !== 'ustawienia';
  $('ekran-powtorka').hidden = nazwa !== 'powtorka';
  $('ekran-chce-dodaj').hidden = nazwa !== 'chce-dodaj';
  $('ekran-butelka').hidden = nazwa !== 'butelka';
  $('ekran-wlasne').hidden = nazwa !== 'wlasne';
  $('ekran-popraw').hidden = nazwa !== 'popraw';
}

/* ---------- lista win ---------- */

async function pokazListe() {
  const wina = await Baza.wina();
  wina.sort(najnowsze);

  adresyMiniatur.forEach((a) => URL.revokeObjectURL(a));
  adresyMiniatur = [];

  karty = wina.map((wino) => ({
    wino,
    li: karta(wino),
    tekst: [wino.nazwa, wino.producent, wino.kraj, wino.region, ...(wino.szczepy || [])].map((t) => uprosc(t || '')),
  }));
  policzDoKupienia();
  $('pusto').hidden = wina.length > 0;
  $('szukanie').hidden = zakladka !== 'wina' || wina.length === 0;
  $('dodaj').textContent = wina.length ? 'Dodaj wino' : 'Dodaj pierwsze wino';
  // Po usunięciu ostatniego wina nic nie zostaje do filtrowania.
  if (!wina.length) pokazWszystko();
  $('tylko-kupie').hidden = wina.length === 0;
  ulozListe();
  filtruj();
  pokazPasekKopii();
}

function pokazWszystko() {
  $('szukaj-wina').value = '';
  filtry = bezFiltrow();
  tylkoKupie = false;
}

// Z kilku degustacji liczy się najnowsza, a przy pustej odpowiedzi ostatnia udzielona.
function policzDoKupienia() {
  const grupy = new Map();  // karty są już od najnowszej
  for (const { wino } of karty) {
    const klucz = kluczWina(wino);
    if (!grupy.has(klucz)) grupy.set(klucz, []);
    grupy.get(klucz).push(wino);
  }
  doKupienia = new Set();
  for (const wina of grupy.values()) {
    const odpowiedz = wina.find((w) => typeof w.kupie === 'boolean');
    if (odpowiedz && odpowiedz.kupie) doKupienia.add(wina[0].id);
  }
}

// Cena jest wpisywana jako tekst: „49,99”, „1 200 zł”. Bez liczby zwraca null.
// „2 za 50” i „3 szt. za 100 zł” to cena za jedną butelkę.
function kwota(tekst) {
  const cena = String(tekst || '').replace(/(\d)[\s\u00a0.](?=\d{3}(?!\d))/g, '$1');
  const naLiczbe = (t) => Number(t.replace(',', '.'));
  const kilka = cena.match(/(?:^|[^\d.,])(\d{1,2})\s*(?:szt\p{L}*\.?|but\p{L}*\.?)?\s*za\s*(\d+(?:[.,]\d+)?)/iu);
  // „50 za 2” to zapis odwrotny, więc zostaje pierwsza liczba.
  if (kilka && Number(kilka[1]) > 0 && naLiczbe(kilka[2]) >= Number(kilka[1])) return naLiczbe(kilka[2]) / Number(kilka[1]);
  const m = cena.match(/\d+(?:[.,]\d+)?/);
  return m ? naLiczbe(m[0]) : null;
}

// „zł” dodajemy tylko do liczby: „45” to „45 zł”, a „45 zł” i „prezent” zostają bez zmian.
function cenaZeZl(tekst) {
  const cena = String(tekst || '').trim();
  return !/\d/.test(cena) || /zł/i.test(cena) ? cena : cena + ' zł';
}

// Przy „najtańsze” cena stoi obok rocznika (B8), przy innej kolejności jej nie ma.
function pokazCene({ wino, li }) {
  const linia = li.querySelector('.rocznik');
  linia.textContent = opisRocznika(wino);
  if (filtry.sort !== 'cena') return;
  linia.append(' · ', element('span', kwota(wino.cena) === null ? 'bez-kwoty' : 'cena', cenaZeZl(wino.cena) || 'bez ceny'));
}

function ulozListe() {
  const kolejnosc = [...karty];  // sortowanie nie zmienia kolejności równych, więc zostają od najnowszych
  if (filtry.sort === 'ocena') kolejnosc.sort((a, b) => b.wino.ocena - a.wino.ocena);
  if (filtry.sort === 'cena') {
    const cena = ({ wino }) => kwota(wino.cena) ?? Infinity;
    kolejnosc.sort((a, b) => (cena(a) === cena(b) ? 0 : cena(a) - cena(b)));
  }
  karty.forEach(pokazCene);
  $('lista').replaceChildren(...kolejnosc.map((k) => k.li));
}

/* ---------- szukanie i filtry (B1, B3, B4, B5) ---------- */

function bezFiltrow() {
  return { sort: '', ocena: '', kolor: '', rodzaj: '' };
}

function pasuje({ wino, tekst }, fraza) {
  return tekst.some((t) => t.includes(fraza))
    && (!tylkoKupie || doKupienia.has(wino.id))
    && (!filtry.ocena || wino.ocena >= Number(filtry.ocena))
    && (!filtry.kolor || wino.kolor === filtry.kolor)
    && (!filtry.rodzaj || wino.rodzaj === filtry.rodzaj);
}

function filtruj() {
  const wpisane = $('szukaj-wina').value.trim();
  const fraza = uprosc(wpisane);
  let widoczne = 0;
  for (const k of karty) {
    k.li.hidden = !pasuje(k, fraza);
    if (!k.li.hidden) widoczne++;
  }
  $('tylko-kupie').setAttribute('aria-pressed', String(tylkoKupie));
  $('tylko-kupie').textContent = (tylkoKupie ? '✓ ' : '') + 'Kupię ponownie';

  const opis = [
    filtry.ocena && `Ocena od ${filtry.ocena.replace('.', ',')} ★`, filtry.kolor, filtry.rodzaj,
    { ocena: 'najwyżej ocenione', cena: 'najtańsze' }[filtry.sort],
  ].filter(Boolean);
  $('aktywne').hidden = !opis.length;
  $('aktywne-opis').textContent = opis.join(' · ');
  $('otworz-filtry').textContent = opis.length ? `Filtry (${opis.length})` : 'Filtry';

  const brak = karty.length > 0 && widoczne === 0;
  $('bez-wynikow').hidden = !brak;
  if (!brak) return;
  $('bez-wynikow-tekst').textContent = wpisane
    ? `Nie znaleziono wina „${wpisane}”.`
    : 'Żadne wino nie pasuje do filtrów.';
  $('bez-wynikow-wyczysc').textContent = wpisane ? 'Wyczyść wyszukiwanie' : 'Wyczyść filtry';
}

function doGory() {
  ulozListe();
  filtruj();
  $('lista').parentElement.scrollTop = 0;
}

function wyczyscFiltry() {
  filtry = bezFiltrow();
  doGory();
}

function wyczyscBrak() {
  if ($('szukaj-wina').value.trim()) $('szukaj-wina').value = '';
  else { filtry = bezFiltrow(); tylkoKupie = false; }
  doGory();
}

function pokazZaznaczenia() {
  for (const pole of ['sort', 'ocena', 'kolor', 'rodzaj']) {
    $('f-' + pole).querySelectorAll('.wybor').forEach((p) => {
      p.setAttribute('aria-pressed', String(p.dataset.wartosc === wybierane[pole]));
    });
  }
}

function otworzFiltry() {
  if (ekran !== 'lista' || otwiera) return;
  document.activeElement.blur();
  wybierane = { ...filtry };
  pokazZaznaczenia();
  $('okno-filtrow').hidden = false;
  $('filtry-zamknij').focus();
  history.pushState({ e: 'filtry' }, '');
}

// „Zamknij” i „wstecz” nie zmieniają filtrów, zmienia je tylko „Pokaż wina”.
function zamknijFiltry() {
  $('okno-filtrow').hidden = true;
  wybierane = null;
}

const opisRocznika = (wino) => (wino.rocznik ? 'Rocznik ' + wino.rocznik : 'Bez rocznika');

function karta(wino) {
  const li = element('li');
  const przycisk = element('button', 'wino');
  przycisk.type = 'button';
  przycisk.addEventListener('click', () => otworzSzczegoly(wino.id));

  if (wino.miniatura) {
    const img = element('img', 'miniatura');
    const adres = URL.createObjectURL(new Blob([wino.miniatura.dane], { type: wino.miniatura.typ }));
    adresyMiniatur.push(adres);
    img.src = adres;
    img.alt = 'Etykieta ' + wino.nazwa;
    przycisk.append(img);
  } else {
    przycisk.append(element('span', 'miniatura bez-zdjecia', 'brak zdjęcia'));
  }

  const opis = element('span', 'opis');
  opis.append(
    element('b', '', wino.nazwa),
    element('span', 'rocznik', opisRocznika(wino)),
  );
  if (wino.kupie === true) opis.append(element('span', 'plakietka', 'Kupię ponownie'));

  const nota = element('span', 'nota', liczba(wino.ocena));
  nota.setAttribute('aria-label', `Ocena ${liczba(wino.ocena)} na 5`);
  przycisk.append(opis, nota);
  li.append(przycisk);
  return li;
}

/* ---------- szczegóły wpisu (C1) i usuwanie (C4) ---------- */

async function otworzSzczegoly(id) {
  if (otwiera || ekran !== 'lista') return;
  otwiera = true;
  try {
    const wino = await Baza.wino(id);
    if (!wino || ekran !== 'lista') return;
    const zdjecie = wino.zdjecieId ? await Baza.zdjecie(wino.zdjecieId) : null;
    if (ekran !== 'lista') return;
    ogladany = { wino, zdjecie: zdjecie || null };
    przewiniecieListy = $('lista').parentElement.scrollTop;
    pokazSzczegoly();
    pokaz('szczegoly');
    $('s-tresc').scrollTop = 0;
    history.pushState({ e: 'szczegoly' }, '');
  } catch (blad) {
    console.error(blad);
    alert('Nie udało się otworzyć wpisu.');
  } finally {
    otwiera = false;
  }
}

function pokazSzczegoly() {
  const { wino, zdjecie } = ogladany;

  const foto = $('s-foto');
  if (foto.src) URL.revokeObjectURL(foto.src);
  foto.removeAttribute('src');
  const obraz = zdjecie || wino.miniatura;
  $('s-powieksz').hidden = !obraz;
  $('s-bez-zdjecia').hidden = Boolean(obraz);
  if (obraz) {
    foto.src = URL.createObjectURL(new Blob([obraz.dane], { type: obraz.typ }));
    foto.alt = 'Etykieta ' + wino.nazwa;
  }

  $('s-lens').hidden = !obraz;

  $('s-nazwa').textContent = wino.nazwa;
  $('s-gwiazdki').setAttribute('aria-label', 'Ocena ' + liczba(wino.ocena));
  $('s-pelne').style.width = wino.ocena * 20 + '%';
  $('s-ocena').textContent = liczba(wino.ocena);
  $('s-kupie').hidden = wino.kupie !== true;
  $('s-notatka').textContent = wino.notatka || '';
  $('s-notatka').hidden = !wino.notatka;

  // Puste pola nie dostają kafelka.
  const pola = [
    ['Data degustacji', dataPL(wino.data)],
    ['Rocznik', wino.rocznik],
    ['Producent', wino.producent],
    ['Szczep', (wino.szczepy || []).join(', ')],
    ['Kraj', wino.kraj],
    ['Region', wino.region],
    ['Kolor', wino.kolor],
    ['Rodzaj', wino.rodzaj],
    ['Cena', cenaZeZl(wino.cena)],
    ['Miejsce zakupu', wino.miejsce],
    ['Profil', wino.profil],
  ];
  $('s-pola').replaceChildren(...pola.filter(([, v]) => v).map(([nazwa, v]) => {
    const kafel = element('div', nazwa === 'Profil' ? 'szeroki' : '');
    kafel.append(element('dt', '', nazwa), element('dd', '', v));
    return kafel;
  }));

  $('s-google').href = SKLEPY.google(wino.nazwa);
  $('s-ws').href = SKLEPY.ws(wino.nazwa);

  const inne = karty.map((k) => k.wino).filter((w) => w.id !== wino.id && kluczWina(w) === kluczWina(wino));
  $('s-inne').hidden = !inne.length;
  $('s-inne-lista').replaceChildren(...inne.map((w) => wierszWina(w, dataPL(w.data), w.notatka, liczba(w.ocena), () => pokazInnaDegustacje(w.id))));
}

function wierszWina(wino, tytul, podpis, ocena, akcja) {
  const przycisk = element('button', 'wiersz-wina');
  przycisk.type = 'button';
  const opis = element('span', 'wiersz-opis');
  opis.append(element('b', '', tytul));
  if (podpis) opis.append(element('span', '', podpis));
  const nota = element('b', 'wiersz-ocena', ocena);
  if (ocena === '›') nota.setAttribute('aria-hidden', 'true');
  przycisk.append(opis, nota);
  przycisk.addEventListener('click', akcja);
  return przycisk;
}

async function wczytajWpis(id) {
  const wino = await Baza.wino(id);
  if (!wino) throw new Error('Nie ma takiego wpisu');
  return { wino, zdjecie: (wino.zdjecieId && await Baza.zdjecie(wino.zdjecieId)) || null };
}

// Inna degustacja otwiera się w tym samym miejscu; „Lista” nadal wraca do listy.
async function pokazInnaDegustacje(id) {
  if (otwiera || usuwa || ekran !== 'szczegoly') return;
  otwiera = true;
  try {
    const wczytany = await wczytajWpis(id);
    if (ekran !== 'szczegoly') return;
    ogladany = wczytany;
    pokazSzczegoly();
    $('s-tresc').scrollTop = 0;
  } catch (blad) {
    console.error(blad);
    alert('Nie udało się otworzyć wpisu.');
  } finally {
    otwiera = false;
  }
}

// Zdjęcie idzie przez okno „Udostępnij” telefonu; tam właściciel wybiera Lens.
async function szukajPoZdjeciu(obraz) {
  if (!obraz || udostepnia) return;
  udostepnia = true;
  try {
    const plik = new File([obraz.dane], 'etykieta.jpg', { type: obraz.typ });
    if (!navigator.canShare || !navigator.canShare({ files: [plik] })) {
      alert('Ta przeglądarka nie pozwala udostępnić zdjęcia z aplikacji.');
      return;
    }
    await navigator.share({ files: [plik] });
  } catch (blad) {
    // AbortError: zamknięto okno „Udostępnij” bez wyboru.
    if (blad.name !== 'AbortError') {
      console.error(blad);
      alert('Nie udało się udostępnić zdjęcia.');
    }
  } finally {
    udostepnia = false;
  }
}

function zamknijSzczegoly() {
  $('potwierdz-usuniecie').hidden = true;
  ogladany = null;
  pokaz('lista');
  $('lista').parentElement.scrollTop = przewiniecieListy;
}

function pytajOUsuniecie() {
  pominDrugieDotkniecie();
  $('tytul-usuwania').textContent = `Usunąć „${ogladany.wino.nazwa}”?`;
  $('blad-usuwania').hidden = true;
  $('usun-tak').disabled = false;
  $('usun-nie').disabled = false;
  $('potwierdz-usuniecie').hidden = false;
  $('usun-nie').focus();
}

async function usun() {
  if (usuwa) return;
  usuwa = true;
  $('usun-tak').disabled = true;
  $('usun-nie').disabled = true;
  try {
    await Baza.usunWino(ogladany.wino);
  } catch (blad) {
    console.error(blad);
    usuwa = false;
    $('usun-tak').disabled = false;
    $('usun-nie').disabled = false;
    $('blad-usuwania').hidden = false;
    return;
  }
  try { await pokazListe(); } catch (blad) { console.error(blad); }
  usuwa = false;
  // Przycisk „wstecz” mógł już cofnąć do listy.
  if (ekran !== 'szczegoly') return;
  zamknijSzczegoly();
  cofnij();
}

/* ---------- formularz ---------- */

// Bez argumentów: nowe wino. edytowany: { wino, zdjecie }. zListy: { pozycja, zdjecie, miniatura } dla „Spróbowałem”.
// zDomu: { butelka, zrodlo, skad, zdjecie, miniatura } dla „Otwieram”. ponownie: { wino, zdjecie } dla „Piję ponownie”. szkic: formularz przywrócony po zamknięciu aplikacji.
function otworzFormularz({ edytowany = null, zListy = null, zDomu = null, ponownie = null, szkic = null } = {}) {
  const w = edytowany && edytowany.wino;
  wpis = {
    id: w ? w.id : nowyNumer(), oryginal: w || null,
    ocena: w ? w.ocena : 0, kupie: w ? w.kupie : null,
    kraj: (w && w.kraj) || '', region: (w && w.region) || '', szczepy: [...((w && w.szczepy) || [])],
    kolor: (w && w.kolor) || '', rodzaj: (w && w.rodzaj) || '',
    zdjecie: edytowany ? edytowany.zdjecie : null, miniatura: w ? w.miniatura : null,
    noweZdjecie: 0, numerZdjecia: 0, czytaZdjecie: false,
    byloZdjecie: false, usunieteZdjecie: false,  // było po otwarciu formularza; ma zniknąć po „Zapisz”
    chceId: zListy ? zListy.pozycja.id : null,
    chceZdjecie: Boolean(zListy && zListy.miniatura),  // zdjęcie też przyszło z listy
    butelkaId: zDomu ? zDomu.butelka.id : null,  // „Otwieram”: ta butelka traci sztukę przy zapisie
    butelkaSkad: zDomu ? zDomu.skad : '',  // co z wpisem, z którego pochodzi butelka
    zrodloId: ponownie ? ponownie.wino.id : null,  // „Piję ponownie”: skąd są dane
    sprawdzRocznik: false,
    szkicJest: false, szkicZawsze: false, szkicZdjecie: 0,
  };
  $('form').reset();
  if (w) for (const p of POLA_TEKSTOWE) $(p).value = w[p] || '';
  else $('data').value = dzisiaj();
  if (zListy) {
    $('nazwa').value = zListy.pozycja.nazwa;
    $('notatka').value = zListy.pozycja.notatka;
    wpis.miniatura = zListy.miniatura;
    przejmijZdjecie(zListy.zdjecie);
  }
  if (ponownie) przeniesDane(ponownie);
  if (zDomu) przeniesButelke(zDomu);
  wpis.byloZdjecie = Boolean(wpis.zdjecie || wpis.miniatura);
  wpis.stanPoczatkowy = stan();
  if (szkic) wypelnijZeSzkicu(szkic);
  pokazInformacje(Boolean(szkic));

  $('tytul-form').textContent = w ? 'Edycja wpisu' : 'Nowe wino';
  czyscBledy();
  rozwin(szkic ? szkic.rozwiniete : Boolean(w));  // przy edycji wszystkie pola od razu widoczne (C2)
  $('masz').hidden = true;
  pokazZdjecie();
  pokazOcene();
  pokazWybory();
  $('blad-foto').hidden = true;
  $('zapisz').disabled = false;
  $('anuluj').disabled = false;

  pozaFormularzem = false;
  pokaz('form');
  $('form').scrollTop = 0;
  history.pushState({ e: 'form' }, '');
}

// Data jest dzisiejsza. Ocena, notatka, cena, miejsce i „Kupię ponownie” zostają puste.
function przeniesDane({ wino, zdjecie }) {
  for (const p of ['nazwa', 'producent', 'rocznik']) $(p).value = wino[p] || '';
  for (const p of ['kraj', 'region', 'kolor', 'rodzaj']) wpis[p] = wino[p] || '';
  wpis.szczepy = [...(wino.szczepy || [])];
  wpis.miniatura = wino.miniatura || null;
  przejmijZdjecie(zdjecie);
}

// Nazwa, rocznik i to, co wpisano przy zakupie, są zawsze z butelki. Reszta z wpisu, z którego pochodzi.
function przeniesButelke({ butelka, zrodlo, zdjecie, miniatura }) {
  if (zrodlo) przeniesDane({ wino: zrodlo, zdjecie: null });
  for (const p of ['nazwa', 'rocznik', 'cena', 'miejsce', 'notatka']) $(p).value = butelka[p] || '';
  wpis.miniatura = miniatura;
  przejmijZdjecie(zdjecie);
}

// Nowy wpis dostaje własną kopię zdjęcia. Wspólne dla „Piję ponownie”, „Spróbowałem” i „Otwieram”.
function przejmijZdjecie(zdjecie) {
  if (!zdjecie) return;
  wpis.zdjecie = zdjecie;
  wpis.noweZdjecie = wpis.numerZdjecia = 1;
}

function wypelnijZeSzkicu(szkic) {
  for (const p of POLA_SZKICU) if (szkic[p] !== undefined) wpis[p] = szkic[p];
  for (const p of POLA_TEKSTOWE) if (szkic.pola[p] !== undefined) $(p).value = szkic.pola[p];
  wpis.numerZdjecia = wpis.noweZdjecie;
  if (szkic.obrazy && (szkic.obrazy.zdjecie || !wpis.oryginal)) {
    wpis.zdjecie = szkic.obrazy.zdjecie;
    wpis.miniatura = szkic.obrazy.miniatura;
  }
  if (wpis.usunieteZdjecie) wpis.zdjecie = wpis.miniatura = null;
  wpis.szkicJest = wpis.szkicZawsze = true;
  wpis.szkicZdjecie = wpis.noweZdjecie;
}

function pokazInformacje(zeSzkicu) {
  const teksty = [
    zeSzkicu && 'Przywrócono niezapisany wpis.',
    wpis.chceId && (wpis.chceZdjecie ? 'Nazwa, notatka i zdjęcie' : 'Nazwa i notatka') + ' przeniesione z listy. Po zapisaniu wino zniknie z „Chcę spróbować”. Po „Anuluj” zostanie na liście.',
    wpis.butelkaId && opisOtwierania(wpis),
    wpis.zrodloId && 'Dane wina i zdjęcie przeniesione z wcześniejszego wpisu. Tamten wpis się nie zmieni.',
  ].filter(Boolean);
  $('informacja').textContent = teksty.join(' ');
  $('informacja').hidden = !teksty.length;
}

function stan() {
  return JSON.stringify([
    ...POLA_TEKSTOWE.map((p) => $(p).value),
    wpis.ocena, wpis.kupie, wpis.kraj, wpis.region, wpis.szczepy, wpis.kolor, wpis.rodzaj,
    wpis.noweZdjecie, wpis.czytaZdjecie,
    ...(wpis.usunieteZdjecie ? ['bez zdjęcia'] : []),  // tylko po usunięciu, żeby pasował stan ze szkicu z v2.1
  ]);
}

const wypelniony = () => stan() !== wpis.stanPoczatkowy;

function rozwin(otwarte) {
  $('szczegoly').hidden = !otwarte;
  $('wiecej-pol').setAttribute('aria-expanded', String(otwarte));
  $('wiecej-pol').textContent = 'Więcej szczegółów ' + (otwarte ? '▴' : '▾');
}

function pokazOcene() {
  const o = wpis.ocena;
  [...$('gwiazdki').children].forEach((g, i) => {
    const ile = Math.max(0, Math.min(1, o - i));
    g.querySelector('.pelna').style.width = ile * 100 + '%';
  });
  const tekst = o ? liczba(o) : 'brak';
  $('ocena-liczba').textContent = tekst;
  $('gwiazdki').setAttribute('aria-label', 'Ocena: ' + tekst);
}

function ustawOcene(o) {
  wpis.ocena = Math.max(1, Math.min(5, o));
  planujSzkic();
  $('b-ocena').hidden = true;
  pokazOcene();
}

function zbudujGwiazdki() {
  const svg = (klasa) => `<svg class="${klasa}" viewBox="0 0 24 24" aria-hidden="true"><path d="${GWIAZDA}"/></svg>`;
  for (let i = 0; i < 5; i++) {
    const g = element('div', 'gwiazdka');
    g.innerHTML = `${svg('kontur')}<span class="pelna">${svg('')}</span>`;
    g.addEventListener('click', (e) => {
      // Lewa połowa gwiazdki to pół, prawa to cała.
      const r = g.getBoundingClientRect();
      ustawOcene(i + (e.clientX - r.left < r.width / 2 ? 0.5 : 1));
    });
    $('gwiazdki').append(g);
  }
}

function pokazWybory() {
  const kupie = wpis.kupie === true ? 'tak' : wpis.kupie === false ? 'nie' : '';
  for (const [grupa, wartosc] of [['kupie', kupie], ['kolor', wpis.kolor], ['rodzaj', wpis.rodzaj]]) {
    $(grupa).querySelectorAll('.wybor').forEach((p) => {
      p.setAttribute('aria-pressed', String(p.dataset.wartosc === wartosc));
    });
  }
  $('t-kraj').textContent = wpis.kraj || 'Wybierz';
  $('t-region').textContent = wpis.region || 'Wybierz';
  $('t-szczep').textContent = wpis.szczepy.join(', ') || 'Wybierz';
  pokazPodpowiedzi();
  pokazRocznik();
}

/* ---------- podpowiedzi przy pustych polach (A8) ---------- */

// Kolor podpowiadamy tylko wtedy, gdy wszystkie znane szczepy dają ten sam.
function kolorZeSzczepow() {
  const kolory = wpis.szczepy.map((s) => Object.keys(KOLOR_SZCZEPU).find((k) => KOLOR_SZCZEPU[k].some((n) => taSamaNazwa(n, s)))).filter(Boolean);
  return new Set(kolory).size === 1 ? kolory[0] : '';
}

// Region (albo sam kraj) z najnowszego wpisu tego samego producenta.
function miejsceProducenta() {
  const producent = $('producent').value.trim();
  if (!producent || wpis.region) return null;
  const znane = karty.map((k) => k.wino).filter((w) => w.id !== wpis.id && w.producent && taSamaNazwa(w.producent, producent)
    && (!wpis.kraj || w.kraj === wpis.kraj));
  const zRegionem = znane.find((w) => w.region);
  if (zRegionem) return { region: zRegionem.region, kraj: zRegionem.kraj };
  const zKrajem = !wpis.kraj && znane.find((w) => w.kraj);
  return zKrajem ? { region: '', kraj: zKrajem.kraj } : null;
}

function pokazPodpowiedzi() {
  const kolor = wpis.kolor ? '' : kolorZeSzczepow();
  $('kolor').querySelectorAll('.wybor').forEach((p) => {
    const ta = p.dataset.wartosc === kolor;
    p.classList.toggle('podpowiadany', ta);
    p.textContent = p.dataset.wartosc + (ta ? '?' : '');
  });
  $('kolor-skad').hidden = !kolor;
  $('kolor-skad').textContent = `Podpowiedź ze szczepu: ${wpis.szczepy.join(', ')}. Dotknij, żeby wpisać.`;

  const miejsce = miejsceProducenta();
  $('podpowiedz-region').hidden = !miejsce;
  if (miejsce) $('przyjmij-region').textContent = (miejsce.region || miejsce.kraj) + '?';
}

function przyjmijRegion() {
  const miejsce = miejsceProducenta();
  if (!miejsce) return;
  if (miejsce.region) wpis.region = miejsce.region;
  if (!wpis.kraj) wpis.kraj = miejsce.kraj;
  pokazWybory();
  planujSzkic();
}

// Po „Wklej opis” bez rocznika. Niczego nie blokuje.
function pokazRocznik() {
  const brak = wpis.sprawdzRocznik && !$('rocznik').value.trim();
  $('p-rocznik').classList.toggle('do-sprawdzenia', brak);
  $('rocznik-sprawdz').hidden = !brak;
}

/* ---------- „To wino już masz” (A7) ---------- */

// Od 3 znaków, najwyżej 3 wyniki. bez: numer otwartego wpisu albo pozycji.
function podobne(nazwa, wsrod, bez) {
  const fraza = uprosc(nazwa.trim());
  return fraza.length < 3 ? [] : wsrod.filter((w) => w.id !== bez && uprosc(w.nazwa).includes(fraza)).slice(0, 3);
}

const wierszPodpowiedzi = (w, akcja) => wierszWina(
  w, w.nazwa + (w.rocznik ? ' ' + w.rocznik : ''), `${dataPL(w.data)} · ${liczba(w.ocena)} ★`, '›', akcja,
);

function pokazMasz() {
  const pasujace = podobne($('nazwa').value, karty.map((k) => k.wino), wpis.id);
  $('masz').hidden = !pasujace.length;
  $('masz-lista').replaceChildren(...pasujace.map((w) => wierszPodpowiedzi(w, () => otworzZMasz(w.id))));
}

function otworzZMasz(id) {
  if (zapisuje || !$('odrzuc').hidden) return;
  doOtwarcia = id;
  if (wypelniony()) pytajOOdrzucenie();
  else przejdzDoWpisu();
}

// Zamyka formularz bez zapisu i pokazuje szczegóły wpisu z podpowiedzi.
async function przejdzDoWpisu() {
  const id = doOtwarcia;
  doOtwarcia = null;
  if (otwiera) return;
  otwiera = true;
  try {
    const wczytany = await wczytajWpis(id);
    if (ekran !== 'form' || pozaFormularzem) return;
    const zeSzczegolow = powrotDoSzczegolow();
    $('odrzuc').hidden = true;
    usunSzkic();
    wpis = null;
    ogladany = wczytany;
    if (!zeSzczegolow) przewiniecieListy = $('lista').parentElement.scrollTop;
    pokazSzczegoly();
    pokaz('szczegoly');
    $('s-tresc').scrollTop = 0;
    if (zeSzczegolow) cofnij();
    else { pominDrugieDotkniecie(); history.replaceState({ e: 'szczegoly' }, ''); }
  } catch (blad) {
    console.error(blad);
    alert('Nie udało się otworzyć wpisu.');
  } finally {
    otwiera = false;
  }
}

/* ---------- zdjęcie ---------- */

function zmniejsz(img, bok, jakosc) {
  const skala = Math.min(1, bok / Math.max(img.naturalWidth, img.naturalHeight));
  const plotno = document.createElement('canvas');
  plotno.width = Math.max(1, Math.round(img.naturalWidth * skala));
  plotno.height = Math.max(1, Math.round(img.naturalHeight * skala));
  const c = plotno.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, plotno.width, plotno.height);
  c.drawImage(img, 0, 0, plotno.width, plotno.height);
  return new Promise((dobrze, zle) => {
    plotno.toBlob(async (blob) => {
      if (!blob) { zle(new Error('Nie udało się zapisać obrazu')); return; }
      dobrze({ typ: blob.type, dane: await blob.arrayBuffer(), szerokosc: plotno.width, wysokosc: plotno.height });
    }, 'image/jpeg', jakosc);
  });
}

const MINIATURA = 240;  // „Moje wina”
// „Chcę spróbować” pokazuje zdjęcie 104 × 132 px. Miniatura wypełnia je ostro na ekranie o gęstości 3.
const miniaturaListy = (img) => Math.max(img.naturalWidth, img.naturalHeight)
  * Math.max(312 / img.naturalWidth, 396 / img.naturalHeight);

// Duże zdjęcie i miniatura z pliku. bok: liczba albo funkcja, która policzy ją z obrazu.
async function obrazyZPliku(plik, bok) {
  const adres = URL.createObjectURL(plik);
  try {
    const img = new Image();
    img.src = adres;
    await img.decode();
    const duze = await zmniejsz(img, 1600, 0.85);
    return { duze, male: await malyObraz(img, bok) };
  } finally {
    URL.revokeObjectURL(adres);
  }
}

async function malyObraz(img, bok) {
  const { typ, dane } = await zmniejsz(img, typeof bok === 'function' ? bok(img) : bok, 0.8);
  return { typ, dane };
}

// Miniatura z zapisanego dużego zdjęcia. null, gdy obrazu nie da się odczytać.
async function miniaturaZeZdjecia(zdjecie, bok) {
  const adres = URL.createObjectURL(new Blob([zdjecie.dane], { type: zdjecie.typ }));
  try {
    const img = new Image();
    img.src = adres;
    await img.decode();
    return await malyObraz(img, bok);
  } catch (blad) {
    console.error(blad);
    return null;
  } finally {
    URL.revokeObjectURL(adres);
  }
}

// Aparat i galeria to dwa osobne pola pliku.
async function wybranoZdjecie(e) {
  const plik = e.target.files[0];
  e.target.value = '';  // ten sam plik można wybrać jeszcze raz
  if (!plik || !wpis) return;

  const tenWpis = wpis;
  const numer = ++tenWpis.numerZdjecia;
  const aktualne = () => wpis === tenWpis && numer === tenWpis.numerZdjecia;
  tenWpis.czytaZdjecie = true;
  $('zapisz').disabled = true;
  $('blad-foto').hidden = true;
  $('foto-opis').textContent = 'Wczytuję…';

  try {
    const { duze, male } = await obrazyZPliku(plik, MINIATURA);
    if (!aktualne()) return;
    tenWpis.zdjecie = duze;
    tenWpis.noweZdjecie = numer;
    tenWpis.miniatura = male;
    tenWpis.usunieteZdjecie = false;
  } catch (blad) {
    console.error(blad);
    if (!aktualne()) return;
    $('blad-foto').textContent = 'Nie udało się odczytać zdjęcia.';
    $('blad-foto').hidden = false;
  } finally {
    if (aktualne()) {
      tenWpis.czytaZdjecie = false;
      $('zapisz').disabled = false;
      pokazZdjecie();
      zapiszSzkic();
    }
  }
}

// Znika z formularza od razu, a z bazy dopiero po „Zapisz”. Zdjęcie wpisu, pozycji albo butelki, z której przyszło, zostaje.
function usunZdjecie() {
  if (!wpis || zapisuje) return;
  wpis.numerZdjecia++;  // przerywa trwające wczytywanie
  Object.assign(wpis, { czytaZdjecie: false, noweZdjecie: 0, zdjecie: null, miniatura: null, usunieteZdjecie: wpis.byloZdjecie });
  $('zapisz').disabled = false;
  $('blad-foto').hidden = true;
  pokazZdjecie();
  zapiszSzkic();
}

function pokazZdjecie() {
  // Gdy brakuje dużego zdjęcia, pokazujemy miniaturę.
  const obraz = wpis.zdjecie || wpis.miniatura;
  pokazPodglad('', obraz, Boolean(wpis.oryginal && wpis.usunieteZdjecie));
  $('z-opisu').hidden = !obraz;
}

// przedrostek: '' to formularz wina, 'chce-' to „Chcę spróbować”, 'but-' to butelka.
// zniknie: zapisane zdjęcie usunięto przy edycji, więc mówimy, kiedy zniknie na stałe.
function pokazPodglad(przedrostek, obraz, zniknie = false) {
  $(przedrostek + 'usun-zdjecie').hidden = !obraz;
  $(przedrostek + 'foto-zniknie').hidden = !zniknie;
  const podglad = $(przedrostek + 'foto-podglad');
  if (podglad.src) URL.revokeObjectURL(podglad.src);
  podglad.removeAttribute('src');
  podglad.hidden = !obraz;
  $(przedrostek + 'foto-przycisk').classList.toggle('ma-zdjecie', Boolean(obraz));
  if (obraz) podglad.src = URL.createObjectURL(new Blob([obraz.dane], { type: obraz.typ }));
  $(przedrostek + 'foto-opis').textContent = obraz ? 'Zrób nowe' : 'Zrób zdjęcie';
}

/* ---------- zapis ---------- */

function czyscBledy() {
  $('alert').hidden = true;
  for (const p of ['nazwa', 'data', 'ocena']) $('b-' + p).hidden = true;
  for (const p of ['nazwa', 'data']) {
    $('p-' + p).classList.remove('zle');
    $(p).removeAttribute('aria-invalid');
  }
}

function czyscBlad(p) {
  $('b-' + p).hidden = true;
  $('p-' + p).classList.remove('zle');
  $(p).removeAttribute('aria-invalid');
}

function sprawdz() {
  czyscBledy();
  const braki = [];
  if (!$('nazwa').value.trim()) braki.push(['nazwa', 'nazwę']);
  if (!$('data').value) braki.push(['data', 'datę']);
  if (!wpis.ocena) braki.push(['ocena', 'ocenę']);
  if (!braki.length) return true;

  for (const [pole] of braki) {
    $('b-' + pole).hidden = false;
    if (pole !== 'ocena') {
      $('p-' + pole).classList.add('zle');
      $(pole).setAttribute('aria-invalid', 'true');
    }
  }
  const slowa = braki.map((b) => b[1]);
  const ostatnie = slowa.pop();
  pokazAlert(`Nie zapisano. Uzupełnij ${slowa.length ? slowa.join(', ') + ' i ' : ''}${ostatnie}.`);
  return false;
}

function pokazAlert(tekst) {
  $('alert').textContent = tekst;
  $('alert').hidden = false;
  $('form').scrollTop = 0;
}

async function zapisz(e) {
  e.preventDefault();
  if (zapisuje || wpis.czytaZdjecie || !sprawdz()) return;
  zapisuje = true;
  clearTimeout(zegarSzkicu);
  $('zapisz').disabled = true;
  $('anuluj').disabled = true;

  const tekst = (p) => $(p).value.trim();
  const teraz = new Date().toISOString();
  const stary = wpis.oryginal;
  const wino = {
    ...stary,  // przy edycji zostają pola, których formularz nie zna
    id: wpis.id,
    utworzono: stary ? stary.utworzono : teraz,
    zmieniono: teraz,
    nazwa: tekst('nazwa'),
    data: $('data').value,
    ocena: wpis.ocena,
    kupie: wpis.kupie,
    notatka: tekst('notatka'),
    producent: tekst('producent'),
    kraj: wpis.kraj,
    region: wpis.region,
    szczepy: [...wpis.szczepy],
    rocznik: tekst('rocznik'),
    kolor: wpis.kolor,
    rodzaj: wpis.rodzaj,
    cena: tekst('cena'),
    miejsce: tekst('miejsce'),
    profil: tekst('profil'),
  };
  // Zdjęcie zapisujemy tylko wtedy, gdy wybrano nowe. Usunięte znika z wpisu i z bazy.
  const zdjecie = wpis.noweZdjecie ? { ...wpis.zdjecie, id: wpis.id } : null;
  if (zdjecie || wpis.usunieteZdjecie || !stary) {
    wino.zdjecieId = zdjecie ? wpis.id : null;
    wino.miniatura = wpis.miniatura;
  }

  try {
    if (stary) await Baza.zmienWino(wino, zdjecie, stary.zdjecieId, wpis.usunieteZdjecie);
    else await Baza.dodajWino(wino, zdjecie, wpis.chceId, wpis.butelkaId);
  } catch (blad) {
    console.error(blad);
    zapisuje = false;
    $('zapisz').disabled = false;
    $('anuluj').disabled = false;
    if (pozaFormularzem) przywrocHistorie();
    pokazAlert(blad && blad.name === 'QuotaExceededError'
      ? 'Nie zapisano. Brakuje miejsca na telefonie.'
      : 'Nie zapisano. Telefon nie przyjął danych. Spróbuj jeszcze raz.');
    return;
  }

  usunSzkic();
  // Prośba do przeglądarki, żeby nie usuwała danych przy braku miejsca.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // Nowe wino ma być od razu widoczne na liście.
  if (!stary) pokazWszystko();
  try { await pokazListe(); } catch (blad) { console.error(blad); }
  if (wpis.chceId || wpis.butelkaId) {
    try { await pokazChce(); await pokazDom(); } catch (blad) { console.error(blad); }
    zapisuje = false;
    pokazZapisaneZListy(wino, zdjecie);
    return;
  }
  zapisuje = false;
  if (stary) {
    ogladany = { wino, zdjecie: zdjecie || (wpis.usunieteZdjecie ? null : ogladany.zdjecie) };
    pokazSzczegoly();
  } else if (powrotDoSzczegolow()) {
    // Po „Piję ponownie” pokazujemy nowy wpis.
    ogladany = { wino, zdjecie };
    przewiniecieListy = 0;
    pokazSzczegoly();
    $('s-tresc').scrollTop = 0;
  }
  zamknijFormularz();
  if (!stary) $('lista').parentElement.scrollTop = 0;
}

// Po „Spróbowałem” i „Otwieram” pokazujemy szczegóły nowego wpisu (C1), a „Lista” wraca do „Moich win”.
function pokazZapisaneZListy(wino, zdjecie) {
  $('odrzuc').hidden = true;
  pominDrugieDotkniecie();
  wpis = null;
  ustawZakladke('wina');
  ogladany = { wino, zdjecie };
  przewiniecieListy = 0;
  pokazSzczegoly();
  pokaz('szczegoly');
  $('s-tresc').scrollTop = 0;
  if (pozaFormularzem) history.pushState({ e: 'szczegoly' }, '');
  else history.replaceState({ e: 'szczegoly' }, '');
  pozaFormularzem = false;
}

/* ---------- wychodzenie i przycisk „wstecz” ---------- */

const powrotDoSzczegolow = () => Boolean(wpis.oryginal || (wpis.zrodloId && ogladany));

// Po nowym winie wracamy na listę, po edycji i „Piję ponownie” do szczegółów.
function zamknijFormularz() {
  const cel = powrotDoSzczegolow() ? 'szczegoly' : 'lista';
  $('odrzuc').hidden = true;
  usunSzkic();
  wpis = null;
  if (cel === 'lista') pokazListeZakladki();
  else pokaz(cel);
  if (!pozaFormularzem) {
    cofnij();
    return;
  }
  pominDrugieDotkniecie();
  pozaFormularzem = false;
  // „Wstecz” dwa razy cofnęło aż do listy, a pokazujemy szczegóły.
  if (cel === 'szczegoly' && (history.state && history.state.e) !== 'szczegoly') history.pushState({ e: 'szczegoly' }, '');
}

// Odtwarza historię po „wstecz”, gdy formularz zostaje na ekranie.
function przywrocHistorie() {
  if (powrotDoSzczegolow() && (history.state && history.state.e) !== 'szczegoly') history.pushState({ e: 'szczegoly' }, '');
  history.pushState({ e: 'form' }, '');
  pozaFormularzem = false;
}

function pytajOOdrzucenie() {
  document.activeElement.blur();
  $('odrzuc').hidden = false;
  $('odrzuc-nie').focus();
}

function anuluj() {
  if (!wpis) return;  // drugie dotknięcie: formularz jest już zamknięty
  if (wypelniony()) pytajOOdrzucenie();
  else zamknijFormularz();
}

function wrocDoEdycji() {
  doOtwarcia = null;
  $('odrzuc').hidden = true;
  if (pozaFormularzem) przywrocHistorie();
}

window.addEventListener('popstate', (e) => {
  const cel = (e.state && e.state.e) || 'lista';
  if (zdjecieWstecz(cel)) return;
  if (wlasneWstecz(cel)) return;
  if (kopiaWstecz(cel)) return;
  if (chceWstecz(cel)) return;
  if (butelkaWstecz(cel)) return;
  if (wybierane) {
    zamknijFiltry();
    if (cel === 'lista') return;
  }
  // „Naprzód” nie otwiera ponownie zamkniętego okna filtrów.
  if (cel === 'filtry') { history.back(); return; }
  if (ekran === 'wybor') {
    wrocZListy();
    if (cel === 'form' || cel === 'opis') return;
  }
  if (opisOtwarty && cel !== 'opis') {
    schowajOpis();
    if (cel === 'form') return;
  }
  // „Naprzód” nie otwiera ponownie okna z opisem.
  if (cel === 'opis') {
    if (!opisOtwarty) history.back();
    return;
  }
  if (ekran === 'form' && cel !== 'form') {
    pozaFormularzem = true;
    doOtwarcia = null;
    if (zapisuje) return;
    if (wypelniony()) pytajOOdrzucenie();
    else zamknijFormularz();
    return;
  }
  if (ekran === 'szczegoly' && cel === 'lista') {
    // Przy otwartym pytaniu o usunięcie „wstecz” tylko je zamyka.
    if (!$('potwierdz-usuniecie').hidden && !usuwa) {
      $('potwierdz-usuniecie').hidden = true;
      history.pushState({ e: 'szczegoly' }, '');
    } else zamknijSzczegoly();
  }
});

// Odświeżenie lub zamknięcie karty z niezapisanym wpisem.
window.addEventListener('beforeunload', (e) => {
  if ((wpis && wypelniony()) || chceWypelnione() || butelkaZmieniona() || nazwaZmieniona()) { e.preventDefault(); e.returnValue = ''; }
});

/* ---------- listy: kraj, region, szczepy ---------- */

const wlasneTypu = (typ) => wlasne.filter((w) => w.typ === typ);
const kraje = () => [...Object.keys(REGIONY), ...wlasneTypu('kraj').map((w) => w.nazwa)];

// wszystkieMoje: własne regiony, z którymi porównujemy; przy poprawianiu bez poprawianego.
function regiony(kraj, wszystkieMoje = wlasneTypu('region')) {
  // Region dodany kiedyś przez właściciela nie powtarza się, gdy trafił też na gotową listę.
  // Własny region bez kraju dostaje na liście kraj z gotowej pozycji; zapisane dane się nie zmieniają.
  const ten = (w, nazwa, k) => (!w.kraj || w.kraj === k) && taSamaNazwa(w.nazwa, nazwa);
  const gotowe = Object.entries(REGIONY)
    .filter(([k]) => !kraj || k === kraj)
    .flatMap(([k, r]) => r.map((nazwa) => ({ nazwa: (wszystkieMoje.find((w) => ten(w, nazwa, k)) || { nazwa }).nazwa, kraj: k })));
  const moje = wszystkieMoje.filter((w) => (!kraj || w.kraj === kraj)
    && !Object.entries(REGIONY).some(([k, r]) => r.some((nazwa) => ten(w, nazwa, k))));
  return [...gotowe, ...moje.map((w) => ({ nazwa: w.nazwa, kraj: w.kraj }))];
}

function pozycjeListy() {
  if (lista === 'kraj') return kraje().map((nazwa) => ({ nazwa })).sort(poPolsku);
  if (lista === 'region') {
    return regiony(celListy.kraj).map((r) => ({ ...r, podpis: celListy.kraj ? '' : r.kraj })).sort(poPolsku);
  }
  // Szczep dodany kiedyś przez właściciela nie powtarza się, gdy trafił też na gotową listę.
  const moje = wlasneTypu('szczep').map((w) => w.nazwa);
  return [...SZCZEPY.filter((s) => !moje.some((m) => taSamaNazwa(m, s))), ...moje].map((nazwa) => ({ nazwa }));
}

const wybrana = (nazwa) => (lista === 'szczep' ? celListy.szczepy.includes(nazwa) : celListy[lista] === nazwa);

// cel z funkcją gotowe(): jedna pozycja dla okna „Wklej opis”.
function otworzListe(typ, cel = wpis) {
  lista = typ;
  celListy = cel;
  document.activeElement.blur();
  $('szukaj').value = '';
  $('tytul-wyboru').textContent = typ === 'kraj' ? 'Kraj'
    : typ === 'szczep' ? 'Szczepy'
      : cel.kraj ? 'Region: ' + cel.kraj : 'Region';
  $('okno-opisu').hidden = true;
  $('zamknij').textContent = typ === 'szczep' && !cel.gotowe ? 'Zamknij' : 'Anuluj';
  pokaz('wybor');
  rysujListe();
  $('pozycje').parentElement.scrollTop = 0;
  history.pushState({ e: 'wybor' }, '');
}

function zamknijListe() {
  if (ekran !== 'wybor') return;
  wrocZListy();
  cofnij();
}

function wrocZListy() {
  pokaz('form');
  $('okno-opisu').hidden = !opisOtwarty;
  if (opisOtwarty) { rysujPropozycje(); return; }
  pokazWybory();
  planujSzkic();
}

function rysujListe() {
  const fraza = $('szukaj').value.trim();
  const widoczne = pozycjeListy().filter((p) => uprosc(p.nazwa).includes(uprosc(fraza)));

  $('pozycje').replaceChildren(...widoczne.map((p) => {
    const przycisk = element('button', 'pozycja');
    przycisk.type = 'button';
    const napis = element('span', '', p.nazwa);
    if (p.podpis) napis.append(element('small', '', p.podpis));
    const znak = element('span', '', wybrana(p.nazwa) ? '✓' : '');
    znak.setAttribute('aria-hidden', 'true');
    przycisk.setAttribute('aria-pressed', String(wybrana(p.nazwa)));
    przycisk.append(napis, znak);
    przycisk.addEventListener('click', () => wybierz(p));
    return przycisk;
  }));

  $('brak').hidden = widoczne.length > 0;
  $('dodaj-wlasna').hidden = !fraza || pozycjeListy().some((p) => taSamaNazwa(p.nazwa, fraza));
  $('dodaj-wlasna').textContent = `Dodaj „${fraza}”`;
  $('gotowe').hidden = lista !== 'szczep' || Boolean(celListy.gotowe);
  $('gotowe').textContent = `Gotowe (${celListy.szczepy.length})`;
}

function wybierz(pozycja) {
  const { nazwa } = pozycja;
  if (celListy.gotowe) {
    celListy.gotowe(nazwa, pozycja.kraj);
    zamknijListe();
    return;
  }
  if (lista === 'szczep') {
    wpis.szczepy = wybrana(nazwa) ? wpis.szczepy.filter((s) => s !== nazwa) : [...wpis.szczepy, nazwa];
    rysujListe();
    return;
  }
  // Ponowne dotknięcie zaznaczonej pozycji czyści pole.
  if (wybrana(nazwa)) {
    wpis[lista] = '';
  } else if (lista === 'kraj') {
    wpis.kraj = nazwa;
    if (!regiony(nazwa).some((r) => r.nazwa === wpis.region)) wpis.region = '';
  } else {
    wpis.region = nazwa;
    wpis.kraj = pozycja.kraj || wpis.kraj;
  }
  zamknijListe();
}

async function dodajWlasna() {
  const nazwa = $('szukaj').value.trim().replace(/\s+/g, ' ');
  if (!nazwa || pozycjeListy().some((p) => taSamaNazwa(p.nazwa, nazwa))) return;
  const pozycja = { id: nowyNumer(), typ: lista, nazwa, kraj: lista === 'region' ? celListy.kraj : '' };
  $('dodaj-wlasna').disabled = true;
  try {
    await Baza.dodajWlasna(pozycja);
  } catch (blad) {
    console.error(blad);
    alert('Nie udało się dodać pozycji.');
    return;
  } finally {
    $('dodaj-wlasna').disabled = false;
  }
  wlasne.push(pozycja);
  $('szukaj').value = '';
  wybierz(pozycja);
}

/* ---------- klawiatura na telefonie ---------- */

function dopasujWysokosc(zdarzenie) {
  const v = window.visualViewport;
  if (!v || v.scale > 1.01) return;  // nie przeszkadzaj przy powiększaniu
  document.documentElement.style.setProperty('--wys', v.height + 'px');
  document.documentElement.style.setProperty('--gora', v.offsetTop + 'px');
  const pole = document.activeElement;
  // Tylko przy zmianie wysokości, żeby nie walczyć z przewijaniem palcem.
  if (zdarzenie && zdarzenie.type === 'resize' && pole && pole.matches('input, textarea')) pole.scrollIntoView({ block: 'nearest' });
}

/* ---------- start ---------- */

async function start() {
  history.replaceState({ e: 'lista' }, '');
  $('wersja').textContent = WERSJA_APLIKACJI;
  zbudujGwiazdki();

  $('dodaj').addEventListener('click', () => otworzFormularz());
  $('szukaj-wina').addEventListener('input', doGory);
  $('otworz-filtry').addEventListener('click', otworzFiltry);
  $('tylko-kupie').addEventListener('click', () => { tylkoKupie = !tylkoKupie; doGory(); });
  const schowajFiltry = () => {
    if (!wybierane) return;  // drugie dotknięcie nie może cofnąć dalej
    zamknijFiltry();
    cofnij();
  };
  $('filtry-zamknij').addEventListener('click', schowajFiltry);
  $('filtry-pokaz').addEventListener('click', () => {
    if (!wybierane) return;
    filtry = { ...wybierane };
    doGory();
    schowajFiltry();
  });
  $('filtry-wyczysc').addEventListener('click', () => { wybierane = bezFiltrow(); pokazZaznaczenia(); });
  $('aktywne-wyczysc').addEventListener('click', wyczyscFiltry);
  $('bez-wynikow-wyczysc').addEventListener('click', wyczyscBrak);
  for (const pole of ['sort', 'ocena', 'kolor', 'rodzaj']) {
    $('f-' + pole).addEventListener('click', (e) => {
      const p = e.target.closest('.wybor');
      if (!p || !wybierane) return;
      wybierane[pole] = wybierane[pole] === p.dataset.wartosc ? '' : p.dataset.wartosc;
      pokazZaznaczenia();
    });
  }
  $('s-do-listy').addEventListener('click', () => cofnij());
  $('s-edytuj').addEventListener('click', () => otworzFormularz({ edytowany: ogladany }));
  $('s-ponownie').addEventListener('click', () => { if (ekran === 'szczegoly' && !usuwa) otworzFormularz({ ponownie: ogladany }); });
  $('s-usun').addEventListener('click', pytajOUsuniecie);
  $('s-powieksz').addEventListener('click', () => {
    if (ekran === 'szczegoly' && !usuwa) otworzZdjecie(ogladany.wino.nazwa, ogladany.zdjecie || ogladany.wino.miniatura, $('s-powieksz'));
  });
  $('s-lens').addEventListener('click', () => szukajPoZdjeciu(ogladany.zdjecie || ogladany.wino.miniatura));
  $('form-lens').addEventListener('click', () => {
    zapiszSzkic(true);  // telefon może zamknąć aplikację, gdy właściciel jest w Google
    szukajPoZdjeciu(wpis.zdjecie || wpis.miniatura);
  });
  $('usun-tak').addEventListener('click', usun);
  $('usun-nie').addEventListener('click', () => { $('potwierdz-usuniecie').hidden = true; pominDrugieDotkniecie(); });
  $('anuluj').addEventListener('click', anuluj);
  $('form').addEventListener('submit', zapisz);
  // To samo pytanie „Odrzucić zmiany?” dla wpisu, pozycji na liście i butelki.
  $('odrzuc-tak').addEventListener('click', () => {
    if ($('odrzuc').hidden) return;  // drugie dotknięcie
    if (ekran === 'chce-dodaj') {
      if (doOtwarciaChce) przejdzZChce();
      else zamknijDodawanieChce();
    }
    else if (ekran === 'butelka') zamknijButelke();
    else if (ekran === 'popraw') zamknijPoprawianie();
    else if (doOtwarcia) przejdzDoWpisu();
    else zamknijFormularz();
  });
  $('odrzuc-nie').addEventListener('click', () => {
    pominDrugieDotkniecie();
    if (ekran === 'butelka' || ekran === 'popraw') { $('odrzuc').hidden = true; return; }
    if (ekran !== 'chce-dodaj') { wrocDoEdycji(); return; }
    doOtwarciaChce = null;
    $('odrzuc').hidden = true;
  });

  for (const [przycisk, pole] of [['foto-przycisk', 'aparat'], ['foto-galeria', 'foto']]) {
    $(przycisk).addEventListener('click', () => { zapiszSzkic(true); $(pole).click(); });
    $(pole).addEventListener('change', wybranoZdjecie);
  }
  $('usun-zdjecie').addEventListener('click', usunZdjecie);
  $('mniej').addEventListener('click', () => ustawOcene(wpis.ocena - 0.5));
  $('wiecej').addEventListener('click', () => ustawOcene(wpis.ocena ? wpis.ocena + 0.5 : 1));
  $('wiecej-pol').addEventListener('click', () => rozwin($('szczegoly').hidden));
  for (const p of ['nazwa', 'data']) {
    $(p).addEventListener('input', () => czyscBlad(p));
  }
  $('nazwa').addEventListener('input', pokazMasz);
  $('producent').addEventListener('input', pokazPodpowiedzi);
  $('przyjmij-region').addEventListener('click', przyjmijRegion);
  $('rocznik').addEventListener('input', pokazRocznik);
  $('form').addEventListener('input', planujSzkic);
  for (const grupa of ['kupie', 'kolor', 'rodzaj']) {
    $(grupa).addEventListener('click', (e) => {
      const p = e.target.closest('.wybor');
      if (!p) return;
      // Ponowne dotknięcie odznacza.
      const w = p.getAttribute('aria-pressed') === 'true' ? '' : p.dataset.wartosc;
      if (grupa === 'kupie') wpis.kupie = w ? w === 'tak' : null;
      else wpis[grupa] = w;
      pokazWybory();
      planujSzkic();
    });
  }
  // Enter w polu nie zapisuje wpisu przez przypadek, tylko chowa klawiaturę.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input, #chce-nazwa, .jedna-linia')) { e.preventDefault(); e.target.blur(); }
  });

  document.querySelectorAll('.otworz[data-lista]').forEach((p) => {
    p.addEventListener('click', () => otworzListe(p.dataset.lista));
  });
  $('zamknij').addEventListener('click', zamknijListe);
  $('gotowe').addEventListener('click', zamknijListe);
  $('szukaj').addEventListener('input', rysujListe);
  $('dodaj-wlasna').addEventListener('click', dodajWlasna);

  if (window.visualViewport) {
    visualViewport.addEventListener('resize', dopasujWysokosc);
    visualViewport.addEventListener('scroll', dopasujWysokosc);
    dopasujWysokosc();
  }

  przygotujKopie();
  przygotujChce();
  przygotujDom();
  przygotujOpis();
  przygotujWlasne();
  przygotujZdjecie();
  // Offline. Nowa wersja włącza się po całkowitym zamknięciu i ponownym otwarciu.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((blad) => console.error(blad));

  try {
    wlasne = await Baza.wlasne();
    await pokazListe();
    await pokazChce();
    await pokazDom();
    for (const id of ['dodaj', 'z-wina', 'z-chce', 'z-dom', 'chce-dodaj', 'dom-dodaj']) $(id).disabled = false;
    $('ustawienia').disabled = false;
    try { await przywrocSzkic(); } catch (blad) { console.error(blad); }
    try { await przywrocSzkicChce(); } catch (blad) { console.error(blad); }
    try { await przywrocSzkicButelki(); } catch (blad) { console.error(blad); }
  } catch (blad) {
    console.error(blad);
    $('blad-bazy').textContent = 'Nie można otworzyć zapisu na telefonie. Sprawdź, czy to nie tryb prywatny.';
    $('blad-bazy').hidden = false;
  }
}

start();
