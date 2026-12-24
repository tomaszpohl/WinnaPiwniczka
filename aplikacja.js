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
let ogladany = null;      // otwarte szczegóły: { wino, zdjecie }
let otwiera = false;
let usuwa = false;
let udostepnia = false;
let przewiniecieListy = 0;
let karty = [];           // karty na liście: { wino, li }
let filtry = bezFiltrow();  // włączone filtry; znikają po zamknięciu aplikacji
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
  $('ekran-szczegoly').hidden = nazwa !== 'szczegoly';
  $('ekran-form').hidden = nazwa !== 'form';
  $('ekran-wybor').hidden = nazwa !== 'wybor';
  $('ekran-ustawienia').hidden = nazwa !== 'ustawienia';
  $('ekran-powtorka').hidden = nazwa !== 'powtorka';
  $('ekran-chce-dodaj').hidden = nazwa !== 'chce-dodaj';
}

/* ---------- lista win ---------- */

async function pokazListe() {
  const wina = await Baza.wina();
  wina.sort((a, b) => b.data.localeCompare(a.data) || b.utworzono.localeCompare(a.utworzono));

  adresyMiniatur.forEach((a) => URL.revokeObjectURL(a));
  adresyMiniatur = [];

  karty = wina.map((wino) => ({ wino, li: karta(wino) }));
  $('lista').replaceChildren(...karty.map((k) => k.li));
  $('pusto').hidden = wina.length > 0;
  $('szukanie').hidden = zakladka !== 'wina' || wina.length === 0;
  $('dodaj').textContent = wina.length ? 'Dodaj wino' : 'Dodaj pierwsze wino';
  // Po usunięciu ostatniego wina nic nie zostaje do filtrowania.
  if (!wina.length) { $('szukaj-wina').value = ''; filtry = bezFiltrow(); }
  filtruj();
}

/* ---------- szukanie i filtry (B1, B3, B4, B5) ---------- */

function bezFiltrow() {
  return { ocena: '', kolor: '', rodzaj: '' };
}

function pasuje(wino, fraza) {
  return uprosc(wino.nazwa).includes(fraza)
    && (!filtry.ocena || wino.ocena >= Number(filtry.ocena))
    && (!filtry.kolor || wino.kolor === filtry.kolor)
    && (!filtry.rodzaj || wino.rodzaj === filtry.rodzaj);
}

function filtruj() {
  const wpisane = $('szukaj-wina').value.trim();
  const fraza = uprosc(wpisane);
  let widoczne = 0;
  for (const { wino, li } of karty) {
    li.hidden = !pasuje(wino, fraza);
    if (!li.hidden) widoczne++;
  }

  const opis = [
    filtry.ocena && `Ocena od ${filtry.ocena.replace('.', ',')} ★`, filtry.kolor, filtry.rodzaj,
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
  filtruj();
  $('lista').parentElement.scrollTop = 0;
}

function wyczyscFiltry() {
  filtry = bezFiltrow();
  doGory();
}

function wyczyscBrak() {
  if ($('szukaj-wina').value.trim()) $('szukaj-wina').value = '';
  else filtry = bezFiltrow();
  doGory();
}

function pokazZaznaczenia() {
  for (const pole of ['ocena', 'kolor', 'rodzaj']) {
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
    element('span', 'rocznik', wino.rocznik ? 'Rocznik ' + wino.rocznik : 'Bez rocznika'),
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
  foto.hidden = !obraz;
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
    ['Cena', wino.cena && (/zł/i.test(wino.cena) ? wino.cena : wino.cena + ' zł')],
    ['Miejsce zakupu', wino.miejsce],
  ];
  $('s-pola').replaceChildren(...pola.filter(([, v]) => v).map(([nazwa, v]) => {
    const kafel = element('div');
    kafel.append(element('dt', '', nazwa), element('dd', '', v));
    return kafel;
  }));

  $('s-google').href = SKLEPY.google(wino.nazwa);
  $('s-ws').href = SKLEPY.ws(wino.nazwa);
}

// Zdjęcie idzie przez okno „Udostępnij” telefonu; tam właściciel wybiera Lens.
async function szukajPoZdjeciu() {
  const obraz = ogladany && (ogladany.zdjecie || ogladany.wino.miniatura);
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
  history.back();
}

/* ---------- formularz ---------- */

// Bez argumentów: nowe wino. { wino, zdjecie }: edycja. zListy: „Spróbowałem”.
function otworzFormularz(edytowany, zListy) {
  const w = edytowany && edytowany.wino;
  wpis = {
    id: w ? w.id : nowyNumer(), oryginal: w || null,
    ocena: w ? w.ocena : 0, kupie: w ? w.kupie : null,
    kraj: (w && w.kraj) || '', region: (w && w.region) || '', szczepy: [...((w && w.szczepy) || [])],
    kolor: (w && w.kolor) || '', rodzaj: (w && w.rodzaj) || '',
    zdjecie: edytowany ? edytowany.zdjecie : null, miniatura: w ? w.miniatura : null,
    noweZdjecie: 0, numerZdjecia: 0, czytaZdjecie: false,
    chceId: zListy ? zListy.id : null,
  };
  $('form').reset();
  if (w) for (const p of POLA_TEKSTOWE) $(p).value = w[p] || '';
  else $('data').value = dzisiaj();
  if (zListy) {
    $('nazwa').value = zListy.nazwa;
    $('notatka').value = zListy.notatka;
  }
  $('z-listy').hidden = !zListy;
  wpis.stanPoczatkowy = stan();

  $('tytul-form').textContent = w ? 'Edycja wpisu' : 'Nowe wino';
  czyscBledy();
  rozwin(Boolean(w));  // przy edycji wszystkie pola od razu widoczne (C2)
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
    wpis.noweZdjecie, wpis.czytaZdjecie,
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
    tenWpis.noweZdjecie = numer;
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
  // Gdy brakuje dużego zdjęcia, pokazujemy miniaturę.
  const obraz = wpis.zdjecie || wpis.miniatura;
  const jest = Boolean(obraz);
  podglad.hidden = !jest;
  $('foto-przycisk').classList.toggle('ma-zdjecie', jest);
  if (jest) {
    podglad.src = URL.createObjectURL(new Blob([obraz.dane], { type: obraz.typ }));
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
  };
  // Zdjęcie zapisujemy tylko wtedy, gdy wybrano nowe.
  const zdjecie = wpis.noweZdjecie ? { id: wpis.id, ...wpis.zdjecie } : null;
  if (zdjecie || !stary) {
    wino.zdjecieId = zdjecie ? wpis.id : null;
    wino.miniatura = wpis.miniatura;
  }

  try {
    if (stary) await Baza.zmienWino(wino, zdjecie, stary.zdjecieId);
    else await Baza.dodajWino(wino, zdjecie, wpis.chceId);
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

  // Prośba do przeglądarki, żeby nie usuwała danych przy braku miejsca.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // Nowe wino ma być od razu widoczne na liście.
  if (!stary) { $('szukaj-wina').value = ''; filtry = bezFiltrow(); }
  try { await pokazListe(); } catch (blad) { console.error(blad); }
  if (wpis.chceId) {
    try { await pokazChce(); } catch (blad) { console.error(blad); }
    zapisuje = false;
    pokazZapisaneZListy(wino, zdjecie);
    return;
  }
  zapisuje = false;
  if (stary) {
    ogladany = { wino, zdjecie: zdjecie || ogladany.zdjecie };
    pokazSzczegoly();
  }
  zamknijFormularz();
  if (!stary) $('lista').parentElement.scrollTop = 0;
}

// Po „Spróbowałem” pokazujemy szczegóły nowego wpisu (D3), a „Lista” wraca do „Moich win”.
function pokazZapisaneZListy(wino, zdjecie) {
  $('odrzuc').hidden = true;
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

// Po nowym winie wracamy na listę, po edycji do szczegółów.
function zamknijFormularz() {
  const cel = wpis.oryginal ? 'szczegoly' : 'lista';
  $('odrzuc').hidden = true;
  wpis = null;
  pokaz(cel);
  if (!pozaFormularzem) {
    history.back();
    return;
  }
  pozaFormularzem = false;
  // „Wstecz” dwa razy cofnęło aż do listy, a pokazujemy szczegóły.
  if (cel === 'szczegoly' && (history.state && history.state.e) !== 'szczegoly') history.pushState({ e: 'szczegoly' }, '');
}

// Odtwarza historię po „wstecz”, gdy formularz zostaje na ekranie.
function przywrocHistorie() {
  if (wpis.oryginal && (history.state && history.state.e) !== 'szczegoly') history.pushState({ e: 'szczegoly' }, '');
  history.pushState({ e: 'form' }, '');
  pozaFormularzem = false;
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
  if (pozaFormularzem) przywrocHistorie();
}

window.addEventListener('popstate', (e) => {
  const cel = (e.state && e.state.e) || 'lista';
  if (kopiaWstecz(cel)) return;
  if (chceWstecz(cel)) return;
  if (wybierane) {
    zamknijFiltry();
    if (cel === 'lista') return;
  }
  // „Naprzód” nie otwiera ponownie zamkniętego okna filtrów.
  if (cel === 'filtry') { history.back(); return; }
  if (ekran === 'wybor') {
    pokaz('form');
    pokazWybory();
    if (cel === 'form') return;
  }
  if (ekran === 'form' && cel !== 'form') {
    pozaFormularzem = true;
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
  if ((wpis && wypelniony()) || chceWypelnione()) { e.preventDefault(); e.returnValue = ''; }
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
  $('dodaj-wlasna').hidden = !fraza || pozycjeListy().some((p) => taSamaNazwa(p.nazwa, fraza));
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
  const nazwa = $('szukaj').value.trim().replace(/\s+/g, ' ');
  if (!nazwa || pozycjeListy().some((p) => taSamaNazwa(p.nazwa, nazwa))) return;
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

  $('dodaj').addEventListener('click', () => otworzFormularz());
  $('szukaj-wina').addEventListener('input', doGory);
  $('otworz-filtry').addEventListener('click', otworzFiltry);
  const schowajFiltry = () => {
    if (!wybierane) return;  // drugie dotknięcie nie może cofnąć dalej
    zamknijFiltry();
    history.back();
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
  for (const pole of ['ocena', 'kolor', 'rodzaj']) {
    $('f-' + pole).addEventListener('click', (e) => {
      const p = e.target.closest('.wybor');
      if (!p || !wybierane) return;
      wybierane[pole] = wybierane[pole] === p.dataset.wartosc ? '' : p.dataset.wartosc;
      pokazZaznaczenia();
    });
  }
  $('s-do-listy').addEventListener('click', () => history.back());
  $('s-edytuj').addEventListener('click', () => otworzFormularz(ogladany));
  $('s-usun').addEventListener('click', pytajOUsuniecie);
  $('s-lens').addEventListener('click', szukajPoZdjeciu);
  $('usun-tak').addEventListener('click', usun);
  $('usun-nie').addEventListener('click', () => { $('potwierdz-usuniecie').hidden = true; });
  $('anuluj').addEventListener('click', anuluj);
  $('form').addEventListener('submit', zapisz);
  // To samo pytanie „Odrzucić zmiany?” dla wpisu i dla nowej pozycji na liście.
  $('odrzuc-tak').addEventListener('click', () => (ekran === 'chce-dodaj' ? zamknijDodawanieChce() : zamknijFormularz()));
  $('odrzuc-nie').addEventListener('click', () => (ekran === 'chce-dodaj' ? ($('odrzuc').hidden = true) : wrocDoEdycji()));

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
  przygotujChce();
  // Offline. Nowa wersja włącza się po całkowitym zamknięciu i ponownym otwarciu.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((blad) => console.error(blad));

  try {
    wlasne = await Baza.wlasne();
    await pokazListe();
    await pokazChce();
    for (const id of ['dodaj', 'z-wina', 'z-chce', 'chce-dodaj']) $(id).disabled = false;
    $('ustawienia').disabled = false;
  } catch (blad) {
    console.error(blad);
    $('blad-bazy').textContent = 'Nie można otworzyć zapisu na telefonie. Sprawdź, czy to nie tryb prywatny.';
    $('blad-bazy').hidden = false;
  }
}

start();
