// Pola wspólne dla trzech formularzy: wina, „Chcę spróbować” i butelki „W domu”.
// „Więcej szczegółów” z jednego wzoru, podpowiedzi, listy kraju, regionu i szczepów. „Wklej opis” jest w opis.js.
'use strict';

/* ---------- pola zapisywane w pozycjach i butelkach od v2.4 ---------- */

// Zawsze zapisujemy cały zestaw, także pusty. Brak zestawu znaczy: zapisane przed v2.4.
const POLA_DANYCH = ['producent', 'kraj', 'region', 'szczepy', 'kolor', 'rodzaj', 'profil'];
const POLA_POZYCJI = [...POLA_DANYCH, 'rocznik', 'cena', 'miejsce'];  // „Chcę spróbować”; butelka ma te trzy od v2.1
const POLA_WYBORU = ['kraj', 'region', 'szczepy', 'kolor', 'rodzaj'];  // bez pola do pisania

const maNowePola = (zapis) => typeof zapis.producent === 'string';
const wezPola = (zapis, pola = POLA_DANYCH) => Object.fromEntries(pola.map((p) => [p, p === 'szczepy' ? [...(zapis.szczepy || [])] : zapis[p] || '']));
const saWypelnione = (dane) => POLA_DANYCH.some((p) => dane[p] && dane[p].length > 0);

// Butelka sprzed v2.4 bierze dane z wpisu, z którego pochodzi (61.17). Pod inną nazwą to może być inne wino.
// „Profil” nie przechodzi z wpisu, tak jak w „Piję ponownie”.
function daneButelki(butelka, wpisZrodlowy) {
  if (maNowePola(butelka)) return wezPola(butelka);
  const pasuje = wpisZrodlowy && taSamaNazwa(wpisZrodlowy.nazwa, butelka.nazwa);
  return { ...wezPola(pasuje ? wpisZrodlowy : {}), profil: '' };
}

// „Zwiększ do … szt.” (61.19): zostają dane pierwszej butelki, a nowa uzupełnia tylko puste pola.
// Kraj i region idą parą, żeby nie powstał region z innego kraju.
function uzupelnijButelke(stara, nowa, wpisStarej) {
  const razem = { ...stara, ...daneButelki(stara, wpisStarej) };
  const dane = daneButelki(nowa, null);
  for (const p of ['rocznik', 'cena', 'miejsce', 'notatka', 'wpisId']) if (!razem[p] && nowa[p]) razem[p] = nowa[p];
  for (const p of ['producent', 'kolor', 'rodzaj', 'profil']) if (!razem[p]) razem[p] = dane[p];
  if (!razem.szczepy.length) razem.szczepy = dane.szczepy;
  if (!razem.kraj && !razem.region) Object.assign(razem, { kraj: dane.kraj, region: dane.region });
  else if (razem.kraj && !razem.region && taSamaNazwa(razem.kraj, dane.kraj)) razem.region = dane.region;
  else if (!razem.kraj && taSamaNazwa(razem.region, dane.region)) razem.kraj = dane.kraj;
  return razem;
}

/* ---------- trzy formularze ---------- */

// przed: początek numerów pól w index.html. stan(): otwarty formularz albo null, trzyma m.in. pola wyboru.
// ekran: nazwa ekranu i krok w historii przeglądarki. dopasuj(): wysokość pól, które rosną z tekstem.
const FORMULARZE = {
  wino: {
    ekran: 'form', przed: '', stan: () => wpis, zajety: () => zapisuje,
    zapiszSzkic: (zawsze) => zapiszSzkic(zawsze), planujSzkic: () => planujSzkic(),
    czyscBladNazwy: () => czyscBlad('nazwa'), dopasuj: () => {}, obraz: () => wpis.zdjecie || wpis.miniatura,
  },
  chce: {
    ekran: 'chce-dodaj', przed: 'chce-', stan: () => nowaChce, zajety: () => chceZajete || Boolean(usuwana),
    zapiszSzkic: (zawsze) => zapiszSzkicChce(zawsze), planujSzkic: () => planujSzkicChce(),
    czyscBladNazwy: () => czyscBladChce(), dopasuj: () => dopasujPolaChce(), obraz: () => nowaChce.zdjecie || nowaChce.podglad,
  },
  dom: {
    ekran: 'butelka', przed: 'but-', stan: () => nowaButelka, zajety: () => butelkaZajeta || Boolean(oknoButelki),
    zapiszSzkic: (zawsze) => zapiszSzkicButelki(zawsze), planujSzkic: () => planujSzkicButelki(),
    czyscBladNazwy: () => czyscBledyButelki(), dopasuj: () => dopasujPolaButelki(), obraz: () => obrazButelki(),
  },
};

// Naraz otwarty jest najwyżej jeden formularz, także gdy na ekranie jest jego lista.
const otwartyFormularz = () => Object.values(FORMULARZE).find((f) => f.stan()) || null;

const mozna = (f) => f.stan() && ekran === f.ekran && !f.zajety() && $('odrzuc').hidden;

// Wstawia „Więcej szczegółów” do każdego formularza. Butelka ma rocznik, cenę i miejsce zakupu wyżej (61.4).
function zbudujPola() {
  for (const { przed } of Object.values(FORMULARZE)) {
    const pola = $('wzor-szczegolow').content.cloneNode(true);
    if (przed === 'but-') for (const p of ['rocznik', 'cena', 'miejsce']) pola.getElementById(p).closest('.pole').remove();
    for (const atrybut of ['id', 'for', 'aria-describedby']) {
      pola.querySelectorAll(`[${atrybut}]`).forEach((el) => el.setAttribute(atrybut, przed + el.getAttribute(atrybut)));
    }
    $(przed + 'szczegoly').append(pola);
  }
}

// Wartości formularza „Chcę spróbować” i butelki: pola do pisania i pola wyboru razem.
function czytajPola(f, tekstowe) {
  const stanPol = f.stan();
  return {
    ...Object.fromEntries(tekstowe.map((p) => [p, $(f.przed + p).value])),
    ...Object.fromEntries(POLA_WYBORU.map((p) => [p, p === 'szczepy' ? [...stanPol.szczepy] : stanPol[p]])),
  };
}

function wpiszPola(f, tekstowe, wartosci) {
  for (const p of tekstowe) $(f.przed + p).value = wartosci[p];
  for (const p of POLA_WYBORU) f.stan()[p] = p === 'szczepy' ? [...wartosci.szczepy] : wartosci[p];
}

const rozniaSie = (a, b) => Object.keys(b).some((p) => (Array.isArray(b[p]) ? JSON.stringify(a[p]) !== JSON.stringify(b[p]) : a[p].trim() !== b[p].trim()));
const przytnijPola = (wartosci) => Object.fromEntries(Object.entries(wartosci).map(([p, v]) => [p, typeof v === 'string' ? v.trim() : v]));

function rozwin(otwarte, f = otwartyFormularz()) {
  const przycisk = $(f.przed + 'wiecej-pol');
  $(f.przed + 'szczegoly').hidden = !otwarte;
  przycisk.setAttribute('aria-expanded', String(otwarte));
  przycisk.textContent = 'Więcej szczegółów ' + (otwarte ? '▴' : '▾');
  if (otwarte) f.dopasuj();
}

function zaznaczWybor(grupa, wartosc) {
  $(grupa).querySelectorAll('.wybor').forEach((p) => p.setAttribute('aria-pressed', String(p.dataset.wartosc === wartosc)));
}

function pokazWybory(f = otwartyFormularz()) {
  const { przed } = f;
  const s = f.stan();
  if (f === FORMULARZE.wino) zaznaczWybor('kupie', s.kupie === true ? 'tak' : s.kupie === false ? 'nie' : '');
  for (const p of ['kolor', 'rodzaj']) zaznaczWybor(przed + p, s[p]);
  $(przed + 't-kraj').textContent = s.kraj || 'Wybierz';
  $(przed + 't-region').textContent = s.region || 'Wybierz';
  $(przed + 't-szczep').textContent = s.szczepy.join(', ') || 'Wybierz';
  pokazPodpowiedzi(f);
  pokazRocznik(f);
}

/* ---------- podpowiedzi przy pustych polach (A8) ---------- */

// Kolor podpowiadamy tylko wtedy, gdy wszystkie znane szczepy dają ten sam.
function kolorZeSzczepow(szczepy) {
  const kolory = szczepy.map((s) => Object.keys(KOLOR_SZCZEPU).find((k) => KOLOR_SZCZEPU[k].some((n) => taSamaNazwa(n, s)))).filter(Boolean);
  return new Set(kolory).size === 1 ? kolory[0] : '';
}

// Region (albo sam kraj) z najnowszego wpisu tego samego producenta.
function miejsceProducenta(f) {
  const producent = $(f.przed + 'producent').value.trim();
  const { id, kraj, region } = f.stan();
  if (!producent || region) return null;
  const znane = karty.map((k) => k.wino).filter((w) => w.id !== id && w.producent && taSamaNazwa(w.producent, producent)
    && (!kraj || w.kraj === kraj));
  const zRegionem = znane.find((w) => w.region);
  if (zRegionem) return { region: zRegionem.region, kraj: zRegionem.kraj };
  const zKrajem = !kraj && znane.find((w) => w.kraj);
  return zKrajem ? { region: '', kraj: zKrajem.kraj } : null;
}

function pokazPodpowiedzi(f = otwartyFormularz()) {
  const { przed } = f;
  const s = f.stan();
  const kolor = s.kolor ? '' : kolorZeSzczepow(s.szczepy);
  $(przed + 'kolor').querySelectorAll('.wybor').forEach((p) => {
    const ta = p.dataset.wartosc === kolor;
    p.classList.toggle('podpowiadany', ta);
    p.textContent = p.dataset.wartosc + (ta ? '?' : '');
  });
  $(przed + 'kolor-skad').hidden = !kolor;
  $(przed + 'kolor-skad').textContent = `Podpowiedź ze szczepu: ${s.szczepy.join(', ')}. Dotknij, żeby wpisać.`;

  const miejsce = miejsceProducenta(f);
  $(przed + 'podpowiedz-region').hidden = !miejsce;
  if (miejsce) $(przed + 'przyjmij-region').textContent = (miejsce.region || miejsce.kraj) + '?';
}

function przyjmijRegion(f) {
  const miejsce = mozna(f) && miejsceProducenta(f);
  if (!miejsce) return;
  const s = f.stan();
  if (miejsce.region) s.region = miejsce.region;
  if (!s.kraj) s.kraj = miejsce.kraj;
  pokazWybory(f);
  f.planujSzkic();
}

// Po „Wklej opis” bez rocznika. Niczego nie blokuje.
function pokazRocznik(f = otwartyFormularz()) {
  const brak = Boolean(f.stan().sprawdzRocznik) && !$(f.przed + 'rocznik').value.trim();
  $(f.przed + 'p-rocznik').classList.toggle('do-sprawdzenia', brak);
  $(f.przed + 'rocznik-sprawdz').hidden = !brak;
}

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
function otworzListe(typ, cel = otwartyFormularz().stan()) {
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
  const f = otwartyFormularz();
  pokaz(f.ekran);
  $('okno-opisu').hidden = !opisOtwarty;
  if (opisOtwarty) { rysujPropozycje(); return; }
  pokazWybory(f);
  f.planujSzkic();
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
    celListy.szczepy = wybrana(nazwa) ? celListy.szczepy.filter((s) => s !== nazwa) : [...celListy.szczepy, nazwa];
    rysujListe();
    return;
  }
  // Ponowne dotknięcie zaznaczonej pozycji czyści pole.
  if (wybrana(nazwa)) {
    celListy[lista] = '';
  } else if (lista === 'kraj') {
    celListy.kraj = nazwa;
    if (!regiony(nazwa).some((r) => r.nazwa === celListy.region)) celListy.region = '';
  } else {
    celListy.region = nazwa;
    celListy.kraj = pozycja.kraj || celListy.kraj;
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

/* ---------- przyciski ---------- */

function przygotujPola() {
  for (const f of Object.values(FORMULARZE)) {
    const { przed, ekran: nazwa } = f;
    $(przed + 'wiecej-pol').addEventListener('click', () => rozwin($(przed + 'szczegoly').hidden, f));
    $(przed + 'producent').addEventListener('input', () => pokazPodpowiedzi(f));
    $(przed + 'przyjmij-region').addEventListener('click', () => przyjmijRegion(f));
    $(przed + 'rocznik').addEventListener('input', () => pokazRocznik(f));
    for (const pole of ['kolor', 'rodzaj']) {
      $(przed + pole).addEventListener('click', (e) => {
        const p = e.target.closest('.wybor');
        if (!p || !mozna(f)) return;
        // Ponowne dotknięcie odznacza.
        f.stan()[pole] = p.getAttribute('aria-pressed') === 'true' ? '' : p.dataset.wartosc;
        pokazWybory(f);
        f.planujSzkic();
      });
    }
    $('ekran-' + nazwa).querySelectorAll('.otworz[data-lista]').forEach((p) => {
      p.addEventListener('click', () => { if (mozna(f)) otworzListe(p.dataset.lista); });
    });
    $(przed ? przed + 'lens' : 'form-lens').addEventListener('click', () => {
      if (!mozna(f)) return;
      f.zapiszSzkic(true);  // telefon może zamknąć aplikację, gdy właściciel jest w Google
      szukajPoZdjeciu(f.obraz());
    });
    $(przed + 'wklej-opis').addEventListener('click', wklejOpis);
  }
  $('zamknij').addEventListener('click', zamknijListe);
  $('gotowe').addEventListener('click', zamknijListe);
  $('szukaj').addEventListener('input', rysujListe);
  $('dodaj-wlasna').addEventListener('click', dodajWlasna);
}
