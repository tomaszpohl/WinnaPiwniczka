'use strict';

const $ = (id) => document.getElementById(id);
const POLA_TEKSTOWE = ['nazwa', 'data', 'notatka', 'producent', 'rocznik', 'cena', 'miejsce'];
const GWIAZDA = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z';

let wlasne = [];          // własne pozycje list
let wpis = null;          // otwarty formularz
let lista = '';           // otwarta lista: kraj / region / szczep
let ekran = 'lista';
let zapisuje = false;
let pozaFormularzem = false;  // przycisk „wstecz” cofnął historię, a formularz nadal widać
let adresyMiniatur = [];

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
const poPolsku = (a, b) => a.nazwa.localeCompare(b.nazwa, 'pl');
const liczba = (n) => n.toFixed(1).replace('.', ',');

function element(tag, klasa, tekst) {
  const el = document.createElement(tag);
  if (klasa) el.className = klasa;
  if (tekst !== undefined) el.textContent = tekst;
  return el;
}

function pokaz(nazwa) {
  ekran = nazwa;
  $('ekran-lista').hidden = nazwa !== 'lista';
  $('ekran-form').hidden = nazwa !== 'form';
  $('ekran-wybor').hidden = nazwa !== 'wybor';
  $('ekran-ustawienia').hidden = nazwa !== 'ustawienia';
  $('ekran-powtorka').hidden = nazwa !== 'powtorka';
}

/* ---------- lista win ---------- */

async function pokazListe() {
  const wina = await Baza.wina();
  wina.sort((a, b) => b.data.localeCompare(a.data) || b.utworzono.localeCompare(a.utworzono));

  adresyMiniatur.forEach((a) => URL.revokeObjectURL(a));
  adresyMiniatur = [];

  $('lista').replaceChildren(...wina.map(karta));
  $('pusto').hidden = wina.length > 0;
  $('dodaj').textContent = wina.length ? 'Dodaj wino' : 'Dodaj pierwsze wino';
}

function karta(wino) {
  const li = element('li', 'wino');

  if (wino.miniatura) {
    const img = element('img', 'miniatura');
    const adres = URL.createObjectURL(new Blob([wino.miniatura.dane], { type: wino.miniatura.typ }));
    adresyMiniatur.push(adres);
    img.src = adres;
    img.alt = 'Etykieta ' + wino.nazwa;
    li.append(img);
  } else {
    li.append(element('span', 'miniatura bez-zdjecia', 'brak zdjęcia'));
  }

  const opis = element('span', 'opis');
  opis.append(
    element('b', '', wino.nazwa),
    element('span', 'rocznik', wino.rocznik ? 'Rocznik ' + wino.rocznik : 'Bez rocznika'),
  );
  if (wino.kupie === true) opis.append(element('span', 'plakietka', 'Kupię ponownie'));

  const nota = element('span', 'nota', liczba(wino.ocena));
  nota.setAttribute('aria-label', `Ocena ${liczba(wino.ocena)} na 5`);
  li.append(opis, nota);
  return li;
}

/* ---------- formularz ---------- */

function otworzFormularz() {
  wpis = {
    id: nowyNumer(), ocena: 0, kupie: null, kraj: '', region: '', szczepy: [],
    kolor: '', rodzaj: '', zdjecie: null, miniatura: null, numerZdjecia: 0, czytaZdjecie: false,
  };
  $('form').reset();
  $('data').value = dzisiaj();
  wpis.stanPoczatkowy = stan();

  czyscBledy();
  rozwin(false);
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

function stan() {
  return JSON.stringify([
    ...POLA_TEKSTOWE.map((p) => $(p).value),
    wpis.ocena, wpis.kupie, wpis.kraj, wpis.region, wpis.szczepy, wpis.kolor, wpis.rodzaj,
    Boolean(wpis.zdjecie) || wpis.czytaZdjecie,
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

async function wybranoZdjecie() {
  const plik = $('foto').files[0];
  $('foto').value = '';  // ten sam plik można wybrać jeszcze raz
  if (!plik) return;

  const tenWpis = wpis;
  const numer = ++tenWpis.numerZdjecia;
  const aktualne = () => wpis === tenWpis && numer === tenWpis.numerZdjecia;
  tenWpis.czytaZdjecie = true;
  $('zapisz').disabled = true;
  $('blad-foto').hidden = true;
  $('foto-opis').textContent = 'Wczytuję…';

  const adres = URL.createObjectURL(plik);
  try {
    const img = new Image();
    img.src = adres;
    await img.decode();
    const duze = await zmniejsz(img, 1600, 0.85);
    const male = await zmniejsz(img, 240, 0.8);
    if (!aktualne()) return;
    tenWpis.zdjecie = duze;
    tenWpis.miniatura = { typ: male.typ, dane: male.dane };
  } catch (blad) {
    console.error(blad);
    if (!aktualne()) return;
    $('blad-foto').textContent = 'Nie udało się odczytać zdjęcia.';
    $('blad-foto').hidden = false;
  } finally {
    URL.revokeObjectURL(adres);
    if (aktualne()) {
      tenWpis.czytaZdjecie = false;
      $('zapisz').disabled = false;
      pokazZdjecie();
    }
  }
}

function pokazZdjecie() {
  const podglad = $('foto-podglad');
  if (podglad.src) URL.revokeObjectURL(podglad.src);
  podglad.removeAttribute('src');
  const jest = Boolean(wpis.zdjecie);
  podglad.hidden = !jest;
  $('foto-przycisk').classList.toggle('ma-zdjecie', jest);
  if (jest) {
    podglad.src = URL.createObjectURL(new Blob([wpis.zdjecie.dane], { type: wpis.zdjecie.typ }));
    $('foto-opis').textContent = 'Zmień zdjęcie';
  } else {
    $('foto-opis').replaceChildren('Zdjęcie etykiety', element('small', '', 'aparat lub galeria'));
  }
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
  $('zapisz').disabled = true;
  $('anuluj').disabled = true;

  const tekst = (p) => $(p).value.trim();
  const teraz = new Date().toISOString();
  const wino = {
    id: wpis.id,
    utworzono: teraz,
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
    zdjecieId: wpis.zdjecie ? wpis.id : null,
    miniatura: wpis.miniatura,
  };

  try {
    await Baza.dodajWino(wino, wpis.zdjecie && { id: wpis.id, ...wpis.zdjecie });
  } catch (blad) {
    console.error(blad);
    zapisuje = false;
    $('zapisz').disabled = false;
    $('anuluj').disabled = false;
    if (pozaFormularzem) { history.pushState({ e: 'form' }, ''); pozaFormularzem = false; }
    pokazAlert(blad && blad.name === 'QuotaExceededError'
      ? 'Nie zapisano. Brakuje miejsca na telefonie.'
      : 'Nie zapisano. Telefon nie przyjął danych. Spróbuj jeszcze raz.');
    return;
  }

  // Prośba do przeglądarki, żeby nie usuwała danych przy braku miejsca.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  try { await pokazListe(); } catch (blad) { console.error(blad); }
  zapisuje = false;
  zamknijFormularz();
  $('lista').parentElement.scrollTop = 0;
}

/* ---------- wychodzenie i przycisk „wstecz” ---------- */

function zamknijFormularz() {
  $('odrzuc').hidden = true;
  wpis = null;
  if (pozaFormularzem) {
    pozaFormularzem = false;
    pokaz('lista');
  } else {
    pokaz('lista');
    history.back();
  }
}

function pytajOOdrzucenie() {
  document.activeElement.blur();
  $('odrzuc').hidden = false;
  $('odrzuc-nie').focus();
}

function anuluj() {
  if (wypelniony()) pytajOOdrzucenie();
  else zamknijFormularz();
}

function wrocDoEdycji() {
  $('odrzuc').hidden = true;
  if (pozaFormularzem) {
    history.pushState({ e: 'form' }, '');
    pozaFormularzem = false;
  }
}

window.addEventListener('popstate', (e) => {
  const cel = (e.state && e.state.e) || 'lista';
  if (kopiaWstecz(cel)) return;
  if (ekran === 'wybor') {
    pokaz('form');
    pokazWybory();
    if (cel === 'form') return;
  }
  if (ekran === 'form' && cel === 'lista') {
    pozaFormularzem = true;
    if (zapisuje) return;
    if (wypelniony()) pytajOOdrzucenie();
    else zamknijFormularz();
  }
});

// Odświeżenie lub zamknięcie karty z niezapisanym wpisem.
window.addEventListener('beforeunload', (e) => {
  if (wpis && wypelniony()) { e.preventDefault(); e.returnValue = ''; }
});

/* ---------- listy: kraj, region, szczepy ---------- */

const wlasneTypu = (typ) => wlasne.filter((w) => w.typ === typ);
const kraje = () => [...Object.keys(REGIONY), ...wlasneTypu('kraj').map((w) => w.nazwa)];

function regiony(kraj) {
  const gotowe = Object.entries(REGIONY)
    .filter(([k]) => !kraj || k === kraj)
    .flatMap(([k, r]) => r.map((nazwa) => ({ nazwa, kraj: k })));
  const moje = wlasneTypu('region').filter((w) => !kraj || w.kraj === kraj);
  return [...gotowe, ...moje.map((w) => ({ nazwa: w.nazwa, kraj: w.kraj }))];
}

function pozycjeListy() {
  if (lista === 'kraj') return kraje().map((nazwa) => ({ nazwa })).sort(poPolsku);
  if (lista === 'region') {
    return regiony(wpis.kraj).map((r) => ({ ...r, podpis: wpis.kraj ? '' : r.kraj })).sort(poPolsku);
  }
  return [...SZCZEPY, ...wlasneTypu('szczep').map((w) => w.nazwa)].map((nazwa) => ({ nazwa }));
}

const wybrana = (nazwa) => (lista === 'szczep' ? wpis.szczepy.includes(nazwa) : wpis[lista] === nazwa);

function otworzListe(typ) {
  lista = typ;
  document.activeElement.blur();
  $('szukaj').value = '';
  $('tytul-wyboru').textContent = typ === 'kraj' ? 'Kraj'
    : typ === 'szczep' ? 'Szczepy'
      : wpis.kraj ? 'Region: ' + wpis.kraj : 'Region';
  $('zamknij').textContent = typ === 'szczep' ? 'Zamknij' : 'Anuluj';
  pokaz('wybor');
  rysujListe();
  $('pozycje').parentElement.scrollTop = 0;
  history.pushState({ e: 'wybor' }, '');
}

function zamknijListe() {
  if (ekran !== 'wybor') return;
  pokaz('form');
  pokazWybory();
  history.back();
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
  $('dodaj-wlasna').hidden = widoczne.length > 0 || !fraza;
  $('dodaj-wlasna').textContent = `Dodaj „${fraza}”`;
  $('gotowe').hidden = lista !== 'szczep';
  $('gotowe').textContent = `Gotowe (${wpis.szczepy.length})`;
}

function wybierz(pozycja) {
  const { nazwa } = pozycja;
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
  const nazwa = $('szukaj').value.trim();
  if (!nazwa) return;
  const pozycja = { id: nowyNumer(), typ: lista, nazwa, kraj: lista === 'region' ? wpis.kraj : '' };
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
  zbudujGwiazdki();

  $('dodaj').addEventListener('click', otworzFormularz);
  $('anuluj').addEventListener('click', anuluj);
  $('form').addEventListener('submit', zapisz);
  $('odrzuc-tak').addEventListener('click', zamknijFormularz);
  $('odrzuc-nie').addEventListener('click', wrocDoEdycji);

  $('foto-przycisk').addEventListener('click', () => $('foto').click());
  $('foto').addEventListener('change', wybranoZdjecie);
  $('mniej').addEventListener('click', () => ustawOcene(wpis.ocena - 0.5));
  $('wiecej').addEventListener('click', () => ustawOcene(wpis.ocena ? wpis.ocena + 0.5 : 1));
  $('wiecej-pol').addEventListener('click', () => rozwin($('szczegoly').hidden));
  for (const p of ['nazwa', 'data']) {
    $(p).addEventListener('input', () => {
      $('b-' + p).hidden = true;
      $('p-' + p).classList.remove('zle');
      $(p).removeAttribute('aria-invalid');
    });
  }
  for (const grupa of ['kupie', 'kolor', 'rodzaj']) {
    $(grupa).addEventListener('click', (e) => {
      const p = e.target.closest('.wybor');
      if (!p) return;
      // Ponowne dotknięcie odznacza.
      const w = p.getAttribute('aria-pressed') === 'true' ? '' : p.dataset.wartosc;
      if (grupa === 'kupie') wpis.kupie = w ? w === 'tak' : null;
      else wpis[grupa] = w;
      pokazWybory();
    });
  }
  // Enter w polu nie zapisuje wpisu przez przypadek, tylko chowa klawiaturę.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); }
  });

  document.querySelectorAll('.otworz').forEach((p) => {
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
  // Offline. Nowa wersja włącza się po całkowitym zamknięciu i ponownym otwarciu.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((blad) => console.error(blad));

  try {
    wlasne = await Baza.wlasne();
    await pokazListe();
    $('dodaj').disabled = false;
    $('ustawienia').disabled = false;
  } catch (blad) {
    console.error(blad);
    $('blad-bazy').textContent = 'Nie można otworzyć zapisu na telefonie. Sprawdź, czy to nie tryb prywatny.';
    $('blad-bazy').hidden = false;
  }
}

start();
