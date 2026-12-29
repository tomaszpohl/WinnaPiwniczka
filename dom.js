// Zakładka „W domu”: butelki, które czekają na otwarcie. Karty, formularz, zwiększanie liczby sztuk, usuwanie i „Otwieram”.
'use strict';

let butelki = [];           // butelki na liście, od najnowszej
let nowaButelka = null;     // otwarty formularz: dodawanie albo edycja (wtedy ma „oryginal”)
let oknoButelki = '';       // okno nad formularzem: 'stoi' („To wino już stoi w domu”) albo 'usun'
let doZwiekszenia = null;   // { stara, nowa, zdjecie }: czeka na „Zwiększ do … szt.”
let butelkaZajeta = false;  // trwa zapis albo usuwanie
let adresyButelek = [];     // miniatury na liście
let adresStoi = '';         // zdjęcie w oknie „To wino już stoi w domu”
let przewiniecieDomu = 0;
let przewiniecieSzczegolow = 0;
let zegarSzkicuButelki = 0;

const POLA_BUTELKI = ['nazwa', 'sztuk', 'rocznik', 'cena', 'miejsce', 'notatka', 'producent', 'profil'];  // do pisania; reszta to POLA_WYBORU
const POLA_ROSNACE = ['but-nazwa', 'but-rocznik', 'but-cena', 'but-miejsce', 'but-notatka', 'but-profil'];
const PRZYCISKI_BUTELKI = ['but-zapisz', 'but-anuluj', 'but-usun'];

const sumaSztuk = (lista) => lista.reduce((suma, b) => suma + b.sztuk, 0);
// Liczba całkowita od 1, inaczej null. Puste pole znaczy 1.
function naSztuki(tekst) {
  const t = tekst.trim();
  if (!t) return 1;
  return /^\d+$/.test(t) && Number.isSafeInteger(Number(t)) && Number(t) >= 1 ? Number(t) : null;
}

/* ---------- lista (G1, G2, G8) ---------- */

async function pokazDom() {
  const wDomu = await Baza.butelki();
  wDomu.sort((a, b) => b.utworzono.localeCompare(a.utworzono));
  adresyButelek.forEach((a) => URL.revokeObjectURL(a));
  adresyButelek = [];
  butelki = wDomu;
  $('dom-lista').replaceChildren(...wDomu.map(kartaButelki));
  $('dom-pusto').hidden = wDomu.length > 0;
  $('dom-dodaj').textContent = wDomu.length ? 'Dodaj butelkę' : 'Dodaj pierwszą butelkę';
  $('dom-ile').textContent = sumaSztuk(wDomu);
  $('z-dom').setAttribute('aria-label', 'W domu, sztuk: ' + sumaSztuk(wDomu));
  pokazPasekKopii();
}

function kartaButelki(butelka) {
  const li = element('li', 'butelka');
  li.dataset.id = butelka.id;
  const edytuj = element('button', 'butelka-dane');
  edytuj.type = 'button';
  edytuj.setAttribute('aria-label', `Edytuj butelkę: ${butelka.nazwa}, ${opisRocznika(butelka)}, ${butelka.sztuk} szt.`);
  edytuj.addEventListener('click', () => edytujButelke(butelka));
  if (butelka.miniatura) {
    const img = element('img', 'miniatura');
    const adres = URL.createObjectURL(new Blob([butelka.miniatura.dane], { type: butelka.miniatura.typ }));
    adresyButelek.push(adres);
    img.src = adres;
    img.alt = 'Etykieta ' + butelka.nazwa;
    edytuj.append(img);
  }
  const opis = element('span', 'butelka-opis');
  opis.append(
    element('b', '', butelka.nazwa),
    element('span', 'butelka-rocznik', opisRocznika(butelka)),
    element('span', 'butelka-sztuk', butelka.sztuk + ' szt.'),
  );
  edytuj.append(opis);

  const otwieram = element('button', 'butelka-otwieram', 'Otwieram');
  otwieram.type = 'button';
  otwieram.setAttribute('aria-label', 'Otwieram: ' + butelka.nazwa);
  otwieram.addEventListener('click', () => otwieramButelke(butelka));
  li.append(edytuj, otwieram);
  return li;
}

/* ---------- „Otwieram”: nowy wpis z danymi butelki ---------- */

// Liczba sztuk maleje dopiero w Baza.dodajWino, razem z zapisem wpisu.
async function otwieramButelke(butelka) {
  if (otwiera || ekran !== 'lista') return;
  otwiera = true;
  try {
    const wpisZrodlowy = butelka.wpisId ? await Baza.wino(butelka.wpisId) : null;
    // Wpis mógł się zmienić. Pod inną nazwą to może być inne wino, więc jego danych nie bierzemy.
    const zrodlo = wpisZrodlowy && taSamaNazwa(wpisZrodlowy.nazwa, butelka.nazwa) ? wpisZrodlowy : null;
    // Od v2.4 butelka ma swoje dane, więc z wpisu może przyjść najwyżej zdjęcie (58.1).
    const skad = !butelka.wpisId || maNowePola(butelka) ? '' : zrodlo ? 'jest' : wpisZrodlowy ? 'inne' : 'brak';
    const zdjecieButelki = butelka.zdjecieId ? await Baza.zdjecie(butelka.zdjecieId) : null;
    const zdjecieWpisu = !butelka.miniatura && zrodlo && zrodlo.zdjecieId ? await Baza.zdjecie(zrodlo.zdjecieId) : null;
    if (ekran !== 'lista') return;
    przewiniecieDomu = $('widok-dom').scrollTop;
    otworzFormularz({
      zDomu: {
        butelka, zrodlo, skad,
        zdjecie: zdjecieButelki || zdjecieWpisu || null,
        miniatura: butelka.miniatura || (zrodlo && zrodlo.miniatura) || null,
      },
    });
  } catch (blad) {
    console.error(blad);
    alert('Nie udało się otworzyć formularza.');
  } finally {
    otwiera = false;
  }
}

// Zdanie nad formularzem wpisu. Butelkę bierzemy z listy, bo po przywróceniu szkicu mogła się zmienić.
function opisOtwierania({ butelkaId, butelkaSkad }) {
  const butelka = butelki.find((b) => b.id === butelkaId);
  const co = butelka && butelka.miniatura ? 'Dane i zdjęcie przeniesione' : 'Dane przeniesione';
  const zdania = [
    !butelka ? 'Tej butelki nie ma już w zakładce „W domu”, więc liczba sztuk się nie zmieni.'
      : butelka.sztuk > 1 ? `${co} z butelki. Po zapisaniu zostanie w domu: ${butelka.sztuk - 1} szt. Po „Anuluj” nic się nie zmieni.`
        : co + ' z butelki. To ostatnia sztuka, więc po zapisaniu zniknie z „W domu”. Po „Anuluj” zostanie.',
    {
      jest: 'Resztę danych wina uzupełnił wcześniejszy wpis.',
      inne: 'Wpis, z którego pochodzi butelka, ma teraz inną nazwę, więc jego danych nie przeniesiono.',
      brak: 'Wpis, z którego pochodzi butelka, został usunięty, więc resztę danych wpisz ręcznie.',
    }[butelkaSkad],
  ];
  return zdania.filter(Boolean).join(' ');
}

/* ---------- formularz: dodawanie (G3, G4) i edycja (G6) ---------- */

const wartosciButelki = () => czytajPola(FORMULARZE.dom, POLA_BUTELKI);

// Czy jest co odrzucić: liczy się to, co różni się od stanu po otwarciu, także gdy na ekranie jest lista tego formularza.
function butelkaZmieniona() {
  if (!nowaButelka) return false;
  const { poczatek, noweZdjecie, usunieteZdjecie, czytaZdjecie } = nowaButelka;
  const zeSztukami = (w) => ({ ...w, sztuk: String(naSztuki(w.sztuk) ?? w.sztuk) });  // puste pole to 1
  return noweZdjecie || usunieteZdjecie || czytaZdjecie || rozniaSie(zeSztukami(wartosciButelki()), zeSztukami(poczatek));
}

function czyscBledyButelki() {
  $('but-alert').hidden = true;
  for (const p of ['nazwa', 'sztuk']) {
    $('but-b-' + p).hidden = true;
    $('but-p-' + p).classList.remove('zle');
    $('but-' + p).removeAttribute('aria-invalid');
  }
}

// dane: { oryginal, obecneZdjecie, pola, zWpisu } przy edycji (zWpisu: butelka sprzed v2.4 pokazuje dane z wpisu, 61.17), { pola, zdjecie, miniatura, chceId, wpisId } przy dodawaniu.
// szkic: formularz przywrócony po zamknięciu aplikacji. zeSzczegolow: po „Anuluj” wracamy do Szczegółów wina.
function otworzButelke({ oryginal = null, obecneZdjecie = null, pola = {}, zdjecie = null, miniatura = null, chceId = null, wpisId = null, zeSzczegolow = false, zWpisu = false, szkic = null } = {}) {
  if (otwiera || ekran !== (zeSzczegolow ? 'szczegoly' : 'lista')) return;
  przewiniecieDomu = $('widok-dom').scrollTop;
  przewiniecieChce = $('widok-chce').scrollTop;
  if (zeSzczegolow) przewiniecieSzczegolow = $('s-tresc').scrollTop;
  const dane = { ...oryginal, ...pola };
  // Szkic sprzed v2.4 nie zna nowych pól, więc bierze je z „pola”.
  const zapisane = { ...Object.fromEntries(POLA_BUTELKI.map((p) => [p, String(dane[p] ?? (p === 'sztuk' ? 1 : ''))])), ...wezPola(dane) };
  const obrazy = (szkic && szkic.obrazy) || {};
  nowaButelka = {
    id: oryginal ? oryginal.id : szkic ? szkic.id : Baza.nowyNumerButelki(), oryginal, obecneZdjecie, chceId, wpisId, zeSzczegolow, zWpisu,
    poczatek: { ...zapisane, ...(szkic && szkic.poczatek) }, sprawdzRocznik: Boolean(szkic && szkic.sprawdzRocznik),
    // noweZdjecie: wybrane w tym formularzu. Zdjęcie z „Kupiłem” i „Mam w domu” jest już w „zdjecie”, ale to nie zmiana.
    noweZdjecie: Boolean(szkic && szkic.noweZdjecie),
    // byloZdjecie: było już po otwarciu formularza. usunieteZdjecie: to zdjęcie ma zniknąć po „Zapisz”.
    byloZdjecie: szkic ? Boolean(szkic.byloZdjecie) : Boolean(zdjecie || miniatura),
    usunieteZdjecie: Boolean(szkic && szkic.usunieteZdjecie),
    zdjecie: szkic ? obrazy.zdjecie || null : zdjecie, miniatura: szkic ? obrazy.miniatura || null : miniatura,
    numerZdjecia: 0, czytaZdjecie: false,
    szkicJest: Boolean(szkic), szkicZawsze: Boolean(szkic), szkicZdjecie: obrazy.miniatura || null,
  };
  wpiszPola(FORMULARZE.dom, POLA_BUTELKI, { ...nowaButelka.poczatek, ...(szkic && szkic.pola) });
  pokazWybory(FORMULARZE.dom);
  $('tytul-butelki').textContent = oryginal ? 'Edycja butelki' : 'Butelka w domu';
  $('but-usun').hidden = !oryginal;
  pokazInformacjeButelki(Boolean(szkic));
  $('but-blad-foto').hidden = true;
  pokazZdjecieButelki();
  czyscBledyButelki();
  for (const p of PRZYCISKI_BUTELKI) $(p).disabled = false;
  pokaz('butelka');
  // Przy edycji pola są od razu widoczne, a po „Kupiłem” i „Mam w domu” tylko wtedy, gdy coś się do nich przeniosło (61.11).
  rozwin(szkic && typeof szkic.rozwiniete === 'boolean' ? szkic.rozwiniete : Boolean(oryginal) || saWypelnione(nowaButelka.poczatek), FORMULARZE.dom);
  dopasujPolaButelki();
  $('but-form').scrollTop = 0;
  history.pushState({ e: 'butelka' }, '');
}

// Skąd są dane w formularzu (G4, G14 i 61.17).
function pokazInformacjeButelki(zeSzkicu) {
  const { oryginal, chceId, zeSzczegolow, zWpisu, byloZdjecie } = nowaButelka;
  const co = byloZdjecie ? 'Dane i zdjęcie przeniesione' : 'Dane przeniesione';
  const teksty = [
    zeSzkicu && (oryginal ? 'Przywrócono niezapisane zmiany.' : 'Przywrócono niezapisaną butelkę.'),
    pozycjeChce.some((p) => p.id === chceId) && co + ' z listy. Po zapisaniu wino zniknie z „Chcę spróbować”. Po „Anuluj” zostanie na liście.',
    zeSzczegolow && co + ' z wcześniejszego wpisu. Tamten wpis się nie zmieni.',
    zWpisu && 'Producent, kraj, region, szczepy, kolor i rodzaj są z wcześniejszego wpisu. Po „Zapisz” zostaną w butelce.',
  ].filter(Boolean);
  $('but-informacja').textContent = teksty.join(' ');
  $('but-informacja').hidden = !teksty.length;
}

// Gdy brakuje dużego zdjęcia, pokazujemy miniaturę.
function obrazButelki() {
  const { zdjecie, miniatura, obecneZdjecie, oryginal, usunieteZdjecie } = nowaButelka;
  return zdjecie || miniatura || (usunieteZdjecie ? null : obecneZdjecie || (oryginal && oryginal.miniatura)) || null;
}

const pokazZdjecieButelki = () => pokazPodglad('but-', obrazButelki(), Boolean(nowaButelka.oryginal && nowaButelka.usunieteZdjecie));

// Znika z formularza od razu, a z bazy dopiero po „Zapisz”. Zdjęcie wpisu albo pozycji, z której pochodzi, zostaje.
function usunZdjecieButelki() {
  if (!nowaButelka || butelkaZajeta || oknoButelki) return;
  const { oryginal, byloZdjecie } = nowaButelka;
  Object.assign(nowaButelka, {
    numerZdjecia: nowaButelka.numerZdjecia + 1,  // przerywa trwające wczytywanie
    czytaZdjecie: false, noweZdjecie: false, zdjecie: null, miniatura: null,
    usunieteZdjecie: byloZdjecie || Boolean(oryginal && (oryginal.zdjecieId || oryginal.miniatura)),
  });
  $('but-zapisz').disabled = false;
  $('but-blad-foto').hidden = true;
  pokazZdjecieButelki();
  zapiszSzkicButelki();
}

const dopasujPolaButelki = (pisane = null) => dopasujPola($('but-form'), POLA_ROSNACE, pisane);

// Odczyt danych przed otwarciem formularza. skad: ekran, na którym musimy nadal być.
async function przygotujButelke(skad, odczyt) {
  if (otwiera || ekran !== skad) return;
  otwiera = true;
  let dane;
  try {
    dane = await odczyt();
  } catch (blad) {
    console.error(blad);
    alert('Nie udało się otworzyć formularza.');
    return;
  } finally {
    otwiera = false;
  }
  if (ekran === skad) otworzButelke(dane);
}

const edytujButelke = (butelka) => przygotujButelke('lista', async () => ({
  oryginal: butelka, obecneZdjecie: (butelka.zdjecieId && await Baza.zdjecie(butelka.zdjecieId)) || null, ...await polaEdycji(butelka),
}));

// Butelka sprzed v2.4 pokazuje dane z wpisu, a po „Zapisz” ma już swoje (61.17).
async function polaEdycji(butelka) {
  const pola = daneButelki(butelka, !maNowePola(butelka) && butelka.wpisId ? await Baza.wino(butelka.wpisId) : null);
  return { pola, zWpisu: !maNowePola(butelka) && saWypelnione(pola) };
}

// „Kupiłem” na liście „Chcę spróbować”. Butelka dostaje kopię zdjęcia, a pozycja znika dopiero przy zapisie.
const kupilem = (pozycja) => przygotujButelke('lista', async () => {
  const zdjecie = (pozycja.zdjecieId && await Baza.zdjecie(pozycja.zdjecieId)) || null;
  const miniatura = (zdjecie && await miniaturaZeZdjecia(zdjecie, MINIATURA)) || pozycja.miniatura || null;
  return { pola: { ...wezPola(pozycja, POLA_POZYCJI), nazwa: pozycja.nazwa, notatka: pozycja.notatka }, zdjecie, miniatura, chceId: pozycja.id };
});

// „Mam w domu” w Szczegółach. Cena, miejsce, notatka i profil zostają puste jak w „Piję ponownie”: to nowy zakup.
const polaZWpisu = (wino) => ({ ...wezPola(wino), profil: '', nazwa: wino.nazwa, rocznik: wino.rocznik });
function mamWDomu() {
  if (ekran !== 'szczegoly' || usuwa || !$('potwierdz-usuniecie').hidden) return;
  const { wino, zdjecie } = ogladany;
  otworzButelke({ pola: polaZWpisu(wino), zdjecie, miniatura: wino.miniatura, wpisId: wino.id, zeSzczegolow: true });
}

function zmienSztuki(o) {
  const teraz = naSztuki($('but-sztuk').value);
  $('but-sztuk').value = teraz ? Math.max(1, teraz + o) : 1;  // z pustego pola „+” daje 2
  czyscBledyButelki();
  planujSzkicButelki();
}

/* ---------- zamykanie ---------- */

// Po zapisie i po odrzuceniu: szkic i podgląd nie są już potrzebne.
function porzucButelke() {
  clearTimeout(zegarSzkicuButelki);
  nowaButelka = null;
  pokazPodglad('but-', null);
  Szkic.dom.usun().catch((blad) => console.error(blad));
}

// Bez zapisu wracamy tam, skąd otwarto formularz: do tej samej zakładki albo do Szczegółów, w to samo miejsce.
function wrocZButelki() {
  const { zeSzczegolow } = nowaButelka;
  $('odrzuc').hidden = true;
  porzucButelke();
  if (!zeSzczegolow) { pokazListeZakladki(); return; }
  pokaz('szczegoly');
  $('s-tresc').scrollTop = przewiniecieSzczegolow;
}

function pokazListeZakladki() {
  pokaz('lista');
  if (zakladka === 'dom') $('widok-dom').scrollTop = przewiniecieDomu;
  if (zakladka === 'chce') $('widok-chce').scrollTop = przewiniecieChce;
}

function zamknijButelke() {
  if (ekran !== 'butelka' || butelkaZajeta) return;
  wrocZButelki();
  if (history.state && history.state.e === 'butelka') cofnij();
  else pominDrugieDotkniecie();
}

// Po zapisie i usunięciu zawsze pokazujemy „W domu”. id: butelka, która ma być widoczna.
async function pokazZapisanaButelke(id) {
  const ileCofnac = (nowaButelka.zeSzczegolow ? 2 : 1) + (oknoButelki ? 1 : 0);
  try { await pokazDom(); await pokazChce(); } catch (blad) { console.error(blad); }
  zamknijOknoButelki();
  porzucButelke();
  butelkaZajeta = false;
  $('odrzuc').hidden = true;
  if (ekran === 'butelka' && ogladany) ogladany = null;
  ustawZakladke('dom');
  pokazListeZakladki();
  const karta = [...$('dom-lista').children].find((li) => li.dataset.id === id);
  if (karta) karta.scrollIntoView({ block: 'nearest' });
  cofnij(ileCofnac);
}

/* ---------- zdjęcie ---------- */

async function wybranoZdjecieButelki(e) {
  const plik = e.target.files[0];
  e.target.value = '';  // ten sam plik można wybrać jeszcze raz
  if (!plik || !nowaButelka || butelkaZajeta) return;

  const ta = nowaButelka;
  const numer = ++ta.numerZdjecia;
  const aktualne = () => nowaButelka === ta && numer === ta.numerZdjecia;
  ta.czytaZdjecie = true;
  $('but-zapisz').disabled = true;
  $('but-blad-foto').hidden = true;
  $('but-foto-opis').textContent = 'Wczytuję…';
  try {
    const { duze, male } = await obrazyZPliku(plik, MINIATURA);
    if (!aktualne()) return;
    ta.zdjecie = duze;
    ta.miniatura = male;
    ta.noweZdjecie = true;
    ta.usunieteZdjecie = false;
  } catch (blad) {
    console.error(blad);
    if (aktualne()) $('but-blad-foto').hidden = false;
  } finally {
    if (aktualne()) {
      ta.czytaZdjecie = false;
      $('but-zapisz').disabled = false;
      pokazZdjecieButelki();
      zapiszSzkicButelki();
    }
  }
}

/* ---------- szkic butelki, osobny od wina i „Chcę spróbować” ---------- */

function planujSzkicButelki() {
  clearTimeout(zegarSzkicuButelki);
  zegarSzkicuButelki = setTimeout(() => zapiszSzkicButelki(), 400);
}

// zawsze = true: zapisz także formularz bez zmian (przed aparatem i galerią).
function zapiszSzkicButelki(zawsze) {
  clearTimeout(zegarSzkicuButelki);
  if (!nowaButelka || butelkaZajeta) return;
  const ta = nowaButelka;
  if (zawsze) ta.szkicZawsze = true;
  if (!ta.szkicZawsze && !butelkaZmieniona()) {
    if (ta.szkicJest) { ta.szkicJest = false; Szkic.dom.usun().catch((blad) => console.error(blad)); }
    return;
  }
  // Zdjęcie jest duże, więc zapisujemy je tylko po zmianie.
  const obrazy = !ta.szkicJest || ta.szkicZdjecie !== ta.miniatura ? { zdjecie: ta.zdjecie, miniatura: ta.miniatura } : undefined;
  ta.szkicJest = true;
  ta.szkicZdjecie = ta.miniatura;
  const { id, poczatek, noweZdjecie, byloZdjecie, usunieteZdjecie, chceId, wpisId, zeSzczegolow, oryginal } = ta;
  const dane = { id, pola: wartosciButelki(), poczatek, noweZdjecie, byloZdjecie, usunieteZdjecie, chceId, wpisId, zeSzczegolow,
    rozwiniete: !$('but-szczegoly').hidden, sprawdzRocznik: ta.sprawdzRocznik };
  // Szkic edycji: po „zmieniono” poznajemy później, czy butelka nie została już zapisana.
  if (oryginal) Object.assign(dane, { edycja: true, zmieniono: oryginal.zmieniono || '' });
  Szkic.dom.zapisz(dane, obrazy).catch((blad) => { ta.szkicJest = false; console.error(blad); });
}

// Po uruchomieniu, gdy nie wrócił formularz wina ani „Chcę spróbować”.
async function przywrocSzkicButelki() {
  if (ekran !== 'lista') return;
  const szkic = await Szkic.dom.wczytaj();
  if (!szkic) return;
  const zapisana = butelki.find((b) => b.id === szkic.id);
  // Butelka zdążyła się zapisać albo dołączyć do innej, a przy edycji: już jej nie ma.
  const nieaktualny = szkic.edycja ? !zapisana || (zapisana.zmieniono || '') !== szkic.zmieniono
    : Boolean(zapisana) || butelki.some((b) => b.dolaczona === szkic.id);
  if (nieaktualny) { await Szkic.dom.usun(); return; }

  if (szkic.edycja) {
    // „Otwieram” mogło w międzyczasie zmniejszyć liczbę sztuk: poprawkę liczymy od obecnej liczby.
    const bylo = Number(szkic.poczatek.sztuk);
    const wpisane = naSztuki(szkic.pola.sztuk);
    if (wpisane && bylo !== zapisana.sztuk) szkic.pola.sztuk = String(Math.max(1, zapisana.sztuk + wpisane - bylo));
    szkic.poczatek.sztuk = String(zapisana.sztuk);
  }
  const obecneZdjecie = zapisana && zapisana.zdjecieId ? await Baza.zdjecie(zapisana.zdjecieId) : null;
  const wpisZrodlowy = szkic.zeSzczegolow ? await Baza.wino(szkic.wpisId) : null;
  const zdjecieWpisu = wpisZrodlowy && wpisZrodlowy.zdjecieId ? await Baza.zdjecie(wpisZrodlowy.zdjecieId) : null;
  const edycja = zapisana ? await polaEdycji(zapisana)
    : { pola: wpisZrodlowy && taSamaNazwa(wpisZrodlowy.nazwa, szkic.poczatek.nazwa) ? polaZWpisu(wpisZrodlowy) : {} };
  if (ekran !== 'lista') return;
  if (wpisZrodlowy) {
    ogladany = { wino: wpisZrodlowy, zdjecie: zdjecieWpisu || null };
    pokazSzczegoly();
    pokaz('szczegoly');
    history.pushState({ e: 'szczegoly' }, '');
  } else ustawZakladke(pozycjeChce.some((p) => p.id === szkic.chceId) ? 'chce' : 'dom');
  // „pola” liczą się tylko w szkicu sprzed v2.4, który nie zna nowych pól.
  otworzButelke({ oryginal: zapisana || null, obecneZdjecie, ...edycja, chceId: szkic.chceId, wpisId: szkic.wpisId, zeSzczegolow: Boolean(wpisZrodlowy), szkic });
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') zapiszSzkicButelki(); });
window.addEventListener('pagehide', () => zapiszSzkicButelki());

/* ---------- zapis ---------- */

function sprawdzButelke() {
  czyscBledyButelki();
  const zle = [];
  if (!$('but-nazwa').value.trim()) zle.push('nazwa');
  if (!naSztuki($('but-sztuk').value)) zle.push('sztuk');
  for (const p of zle) {
    $('but-b-' + p).hidden = false;
    $('but-p-' + p).classList.add('zle');
    $('but-' + p).setAttribute('aria-invalid', 'true');
  }
  if (zle.length) $('but-p-' + zle[0]).scrollIntoView({ block: 'nearest' });
  return !zle.length;
}

const bladZapisuButelki = (blad) => (blad && blad.name === 'QuotaExceededError'
  ? 'Nie zapisano. Brakuje miejsca na telefonie.' : 'Nie zapisano. Spróbuj jeszcze raz.');

async function zapiszButelke(e) {
  e.preventDefault();
  if (butelkaZajeta || ekran !== 'butelka' || oknoButelki || !$('odrzuc').hidden || nowaButelka.czytaZdjecie || !sprawdzButelke()) return;
  const { id, oryginal, obecneZdjecie, zdjecie, miniatura, usunieteZdjecie, chceId, wpisId } = nowaButelka;
  // Edycja bez zmian nie zmienia daty, więc nie liczy się do przypomnienia o kopii.
  if (oryginal && !butelkaZmieniona()) { zamknijButelke(); return; }
  const teraz = new Date().toISOString();
  const nowa = oryginal ? { ...oryginal, zmieniono: teraz } : { id, utworzono: teraz, wpisId: wpisId || null, zdjecieId: null, miniatura: null };
  Object.assign(nowa, przytnijPola(wartosciButelki()));
  nowa.sztuk = naSztuki(nowa.sztuk);
  if (miniatura) Object.assign(nowa, { miniatura, zdjecieId: zdjecie ? Baza.numerEtykiety(id) : null });
  else if (usunieteZdjecie) Object.assign(nowa, { miniatura: null, zdjecieId: null });

  // Takie samo wino (nazwa i rocznik) już stoi w domu. Przy edycji pytamy tylko wtedy, gdy zmieniła się nazwa albo rocznik.
  const takaSama = (!oryginal || kluczWina(oryginal) !== kluczWina(nowa))
    && butelki.filter((b) => b.id !== id && kluczWina(b) === kluczWina(nowa)).pop();  // pierwsza, czyli najstarsza
  if (takaSama) { pytajOZwiekszenie({ stara: takaSama, nowa, zdjecie: miniatura || usunieteZdjecie ? zdjecie : obecneZdjecie }); return; }

  zajmijButelke(true);
  try {
    await Baza.zapiszButelke(nowa, zdjecie, chceId, usunieteZdjecie);
  } catch (blad) {
    console.error(blad);
    zajmijButelke(false);
    $('but-alert').textContent = bladZapisuButelki(blad);
    $('but-alert').hidden = false;
    $('but-form').scrollTop = 0;
    return;
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  await pokazZapisanaButelke(id);
}

function zajmijButelke(tak) {
  butelkaZajeta = tak;
  clearTimeout(zegarSzkicuButelki);
  for (const p of [...PRZYCISKI_BUTELKI, 'stoi-zwieksz', 'stoi-nie', 'but-usun-tak', 'but-usun-nie']) $(p).disabled = tak;
}

/* ---------- „To wino już stoi w domu” (G5) i usuwanie (G7) ---------- */

function otworzOknoButelki(ktore) {
  document.activeElement.blur();
  oknoButelki = ktore;
  zajmijButelke(false);
  $(ktore === 'stoi' ? 'okno-stoi' : 'potwierdz-butelke').hidden = false;
  $(ktore === 'stoi' ? 'stoi-nie' : 'but-usun-nie').focus();
  history.pushState({ e: 'okno-butelki' }, '');
}

function zamknijOknoButelki() {
  oknoButelki = '';
  doZwiekszenia = null;
  $('okno-stoi').hidden = true;
  $('potwierdz-butelke').hidden = true;
  $('stoi-foto').removeAttribute('src');
  if (adresStoi) URL.revokeObjectURL(adresStoi);
  adresStoi = '';
}

// „Anuluj” w oknie: formularz zostaje, nic się nie zmienia.
function anulujOknoButelki() {
  if (!oknoButelki || butelkaZajeta) return;  // drugie dotknięcie nie może cofnąć dalej
  zamknijOknoButelki();
  if (history.state && history.state.e === 'okno-butelki') cofnij();
}

function pytajOZwiekszenie(dane) {
  const { stara, nowa } = dane;
  const edycja = Boolean(nowaButelka.oryginal);
  zapiszSzkicButelki();
  pominDrugieDotkniecie();  // „Anuluj” w oknie leży w miejscu „Zapisz” (Ogólne 59)
  otworzOknoButelki('stoi');
  doZwiekszenia = dane;
  $('stoi-foto').hidden = !stara.miniatura;
  if (stara.miniatura) {
    adresStoi = URL.createObjectURL(new Blob([stara.miniatura.dane], { type: stara.miniatura.typ }));
    $('stoi-foto').src = adresStoi;
    $('stoi-foto').alt = 'Etykieta ' + stara.nazwa;
  }
  $('stoi-nazwa').textContent = stara.nazwa;
  $('stoi-rocznik').textContent = opisRocznika(stara);
  $('stoi-ile').textContent = `Masz: ${stara.sztuk} szt. ${edycja ? 'Dołączasz' : 'Dodajesz'}: ${nowa.sztuk} szt.`;
  $('stoi-edycja').hidden = !edycja;
  $('stoi-blad').hidden = true;
  $('stoi-zwieksz').textContent = `Zwiększ do ${stara.sztuk + nowa.sztuk} szt.`;
}

async function zwieksz() {
  if (butelkaZajeta || !doZwiekszenia) return;
  zajmijButelke(true);
  const { stara, nowa, zdjecie } = doZwiekszenia;
  try {
    await Baza.zwiekszButelke(stara.id, nowa, zdjecie, nowaButelka.chceId, new Date().toISOString());
  } catch (blad) {
    console.error(blad);
    zajmijButelke(false);
    $('stoi-blad').textContent = bladZapisuButelki(blad);
    $('stoi-blad').hidden = false;
    return;
  }
  await pokazZapisanaButelke(stara.id);
}

function pytajOUsuniecieButelki() {
  if (ekran !== 'butelka' || !nowaButelka.oryginal || oknoButelki || butelkaZajeta || !$('odrzuc').hidden) return;
  pominDrugieDotkniecie();  // czerwony przycisk w pytaniu leży prawie w tym samym miejscu
  const { nazwa, sztuk, notatka, miniatura } = nowaButelka.oryginal;
  $('tytul-usun-butelke').textContent = `Usunąć „${nazwa}”?`;
  const znikna = [`wszystkie sztuki (${sztuk})`, notatka && 'notatka', miniatura && 'zdjęcie'].filter(Boolean);
  const ostatnie = znikna.length > 1 ? ' i ' + znikna.pop() : '';
  $('opis-usun-butelke').textContent = `Z zakładki „W domu” znikną ${znikna.join(', ')}${ostatnie}. Tego nie da się cofnąć.`;
  $('blad-usun-butelke').hidden = true;
  otworzOknoButelki('usun');
}

async function usunButelke() {
  if (butelkaZajeta || oknoButelki !== 'usun') return;
  zajmijButelke(true);
  try {
    await Baza.usunButelke(nowaButelka.id);
  } catch (blad) {
    console.error(blad);
    zajmijButelke(false);
    $('blad-usun-butelke').hidden = false;
    return;
  }
  await pokazZapisanaButelke(null);
}

/* ---------- przycisk „wstecz” ---------- */

// Odtwarza historię po „wstecz”, gdy formularz zostaje na ekranie. Dwa razy „wstecz” mogło cofnąć aż do listy.
function przywrocHistorieButelki() {
  if (nowaButelka.zeSzczegolow && (history.state && history.state.e) !== 'szczegoly') history.pushState({ e: 'szczegoly' }, '');
  history.pushState({ e: 'butelka' }, '');
}

// Zwraca true, gdy go obsłużył.
function butelkaWstecz(cel) {
  // „Naprzód” nie otwiera ponownie zamkniętego okna ani formularza.
  if ((cel === 'okno-butelki' && !oknoButelki) || (cel === 'butelka' && ekran !== 'butelka')) { history.back(); return true; }
  if (oknoButelki) {
    if (cel === 'okno-butelki') return true;
    if (cel !== 'butelka') przywrocHistorieButelki();
    // W trakcie zapisu okno zostaje do końca.
    if (butelkaZajeta) history.pushState({ e: 'okno-butelki' }, '');
    else zamknijOknoButelki();
    return true;
  }
  if (ekran !== 'butelka') return false;
  if (cel === 'butelka') return true;  // zamknięto okno nad formularzem
  if (!$('odrzuc').hidden) {
    $('odrzuc').hidden = true;
    przywrocHistorieButelki();
  } else if (butelkaZajeta || butelkaZmieniona()) {
    przywrocHistorieButelki();
    if (!butelkaZajeta) pytajOOdrzucenie();
  } else {
    if (nowaButelka.zeSzczegolow && cel === 'lista') history.pushState({ e: 'szczegoly' }, '');
    wrocZButelki();
  }
  return true;
}

function przygotujDom() {
  $('z-dom').addEventListener('click', () => ustawZakladke('dom'));
  $('dom-dodaj').addEventListener('click', () => otworzButelke());
  $('s-dom').addEventListener('click', mamWDomu);
  $('but-anuluj').addEventListener('click', () => {
    if (butelkaZajeta || oknoButelki) return;
    if (butelkaZmieniona()) pytajOOdrzucenie();
    else zamknijButelke();
  });
  $('but-form').addEventListener('submit', zapiszButelke);
  $('but-form').addEventListener('input', (e) => {
    if (e.target.matches('.jedna-linia')) jednaLinia(e.target, e);
    czyscBledyButelki();
    planujSzkicButelki();
    if (e.target.matches('textarea')) dopasujPolaButelki(e.target);
  });
  $('but-mniej').addEventListener('click', () => zmienSztuki(-1));
  $('but-wiecej').addEventListener('click', () => zmienSztuki(1));
  for (const [przycisk, pole] of [['but-foto-przycisk', 'but-aparat'], ['but-foto-galeria', 'but-foto']]) {
    // Telefon może zamknąć aplikację, gdy otwarty jest aparat albo galeria.
    $(przycisk).addEventListener('click', () => { zapiszSzkicButelki(true); $(pole).click(); });
    $(pole).addEventListener('change', wybranoZdjecieButelki);
  }
  $('but-usun-zdjecie').addEventListener('click', usunZdjecieButelki);
  $('stoi-zwieksz').addEventListener('click', zwieksz);
  $('stoi-nie').addEventListener('click', anulujOknoButelki);
  $('but-usun').addEventListener('click', pytajOUsuniecieButelki);
  $('but-usun-tak').addEventListener('click', usunButelke);
  $('but-usun-nie').addEventListener('click', anulujOknoButelki);
}
