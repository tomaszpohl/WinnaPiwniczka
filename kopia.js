// Kopia danych: zapis do pliku, wczytanie i łączenie z obecnymi wpisami.
// Plik ma w każdej linii jeden rekord JSON: nagłówek, własne pozycje, wina, zdjęcia, „Chcę spróbować”, butelki, koniec.
'use strict';

const Kopia = (() => {
  const APLIKACJA = 'winna-piwniczka';
  // 1: bez listy „Chcę spróbować” (czyta go też wersja 1.3). 2: z listą. 3: na liście są zdjęcia.
  // 4: są butelki „W domu”. 5: choć jedna pozycja albo butelka ma pola dodane w v2.4 (61.14).
  // Zapisujemy najniższy, który wystarcza. Wersja 1.8 odrzuca format 3, 2.0 format 4, a 2.3 format 5, zamiast po cichu zgubić dane.
  const FORMATY = [1, 2, 3, 4, 5];

  function doBase64(bufor) {
    const b = new Uint8Array(bufor);
    let t = '';
    for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(t);
  }

  function zBase64(tekst) {
    const t = atob(tekst);
    const b = new Uint8Array(t.length);
    for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
    return b.buffer;
  }

  async function utworz() {
    const [wlasne, wina, zdjecia, chce, butelki] = await Promise.all([Baza.wlasne(), Baza.wina(), Baza.zdjecia(), Baza.chce(), Baza.butelki()]);
    const linie = [];
    const linia = (rekord, dane) => linie.push(JSON.stringify({ rekord, dane }) + '\n');

    const format = [...chce, ...butelki].some(maNowePola) ? 5 : butelki.length ? 4 : chce.some((p) => p.zdjecieId) ? 3 : chce.length ? 2 : 1;
    linia('naglowek', { aplikacja: APLIKACJA, format, utworzono: new Date().toISOString() });
    wlasne.forEach((w) => linia('wlasna', w));
    wina.forEach((w) => linia('wino', {
      ...w,
      miniatura: w.miniatura && { typ: w.miniatura.typ, dane: doBase64(w.miniatura.dane) },
    }));
    zdjecia.forEach((z) => linia('zdjecie', { ...z, dane: doBase64(z.dane) }));
    const zMiniatura = (p) => (p.miniatura ? { ...p, miniatura: { typ: p.miniatura.typ, dane: doBase64(p.miniatura.dane) } } : p);
    chce.forEach((p) => linia('chce', zMiniatura(p)));
    butelki.forEach((b) => linia('butelka', zMiniatura(b)));
    const ile = { wlasne: wlasne.length, wina: wina.length, zdjecia: zdjecia.length };
    if (chce.length) ile.chce = chce.length;
    if (butelki.length) ile.butelki = butelki.length;
    linia('koniec', ile);

    return new File(linie, `winna-piwniczka-kopia-${dzisiaj()}.txt`, { type: 'text/plain' });
  }

  /* ---------- odczyt pliku ---------- */

  class ZlyPlik extends Error {}
  const wymagaj = (warunek, powod) => { if (!warunek) throw new ZlyPlik(powod || 'To nie jest kopia z tej aplikacji albo plik jest uszkodzony.'); };
  const napis = (t) => (typeof t === 'string' ? t : '');

  async function* linie(plik) {
    const czytnik = plik.stream().pipeThrough(new TextDecoderStream()).getReader();
    let kawalki = [];
    for (;;) {
      const { value, done } = await czytnik.read();
      if (done) break;
      const czesci = value.split('\n');
      kawalki.push(czesci.shift());
      while (czesci.length) {
        yield kawalki.join('');
        kawalki = [czesci.shift()];
      }
    }
    const reszta = kawalki.join('');
    if (reszta) yield reszta;
  }

  const obraz = (o) => {
    wymagaj(o && typeof o.dane === 'string' && /^image\/(jpeg|png|webp)$/.test(o.typ));
    return { ...o, dane: zBase64(o.dane) };
  };

  function sprawdzWino(w) {
    wymagaj(typeof w.id === 'string' && w.id && napis(w.nazwa).trim() && typeof w.utworzono === 'string');
    wymagaj(/^\d{4}-\d{2}-\d{2}$/.test(w.data) && typeof w.ocena === 'number' && w.ocena >= 1 && w.ocena <= 5);
    const wino = { ...w, kupie: typeof w.kupie === 'boolean' ? w.kupie : null };
    for (const p of ['notatka', 'producent', 'kraj', 'region', 'rocznik', 'kolor', 'rodzaj', 'cena', 'miejsce', 'profil']) wino[p] = napis(w[p]);
    wino.szczepy = Array.isArray(w.szczepy) ? w.szczepy.filter((s) => typeof s === 'string') : [];
    wino.miniatura = w.miniatura ? obraz(w.miniatura) : null;
    return wino;
  }

  // Pola z v2.4 mogą być w każdym formacie, bo v2.3 po powrocie zapisuje je w kopii w formacie 3 albo 4.
  // Ich brak zostaje brakiem: to zapis sprzed v2.4.
  function nowePola(zapis, pola) {
    if (!maNowePola(zapis)) return {};
    const wynik = Object.fromEntries(pola.map((p) => [p, napis(zapis[p])]));
    wynik.szczepy = Array.isArray(zapis.szczepy) ? zapis.szczepy.filter((s) => typeof s === 'string') : [];
    return wynik;
  }

  function sprawdzButelke(b) {
    wymagaj(b && Baza.jestNumeremButelki(b.id) && napis(b.nazwa).trim() && typeof b.utworzono === 'string');
    wymagaj(Number.isSafeInteger(b.sztuk) && b.sztuk >= 1);
    const butelka = { ...b, ...nowePola(b, POLA_DANYCH) };
    for (const p of ['rocznik', 'cena', 'miejsce', 'notatka']) butelka[p] = napis(b[p]);
    if (b.zdjecieId) wymagaj(b.zdjecieId === Baza.numerEtykiety(b.id));
    // Wersja 2.0 po powrocie zapisuje w kopii duże zdjęcie, ale gubi miniaturę. Odtwarzamy ją niżej.
    butelka.miniatura = b.miniatura && typeof b.miniatura.dane === 'string' ? obraz(b.miniatura) : null;
    if (typeof b.wpisId !== 'string') butelka.wpisId = null;
    return butelka;
  }

  // Zwraca całą zawartość kopii albo błąd. Niczego nie zapisuje.
  async function czytaj(plik) {
    const wina = new Map();
    const zdjecia = new Map();
    const wlasne = new Map();
    const chce = new Map();
    const butelki = new Map();
    const ile = { wina: 0, zdjecia: 0, wlasne: 0, chce: 0, butelki: 0 };
    let naglowek = false;
    let koniec = null;

    try {
      for await (const tekst of linie(plik)) {
        if (!tekst.trim()) continue;
        wymagaj(!koniec);
        const { rekord, dane } = JSON.parse(tekst);
        wymagaj(dane && typeof dane === 'object');
        if (!naglowek) {
          wymagaj(rekord === 'naglowek' && dane.aplikacja === APLIKACJA);
          wymagaj(FORMATY.includes(dane.format), 'Ta kopia pochodzi z innej wersji aplikacji. Zaktualizuj aplikację.');
          naglowek = true;
        } else if (rekord === 'wino') {
          ile.wina++;
          wina.set(dane.id, sprawdzWino(dane));
        } else if (rekord === 'zdjecie') {
          ile.zdjecia++;
          // Kopia zrobiona w v2.0 po powrocie ma butelki wśród zdjęć.
          if (dane.butelka) butelki.set(dane.butelka.id, sprawdzButelke(dane.butelka));
          else zdjecia.set(dane.id, obraz(dane));
        } else if (rekord === 'butelka') {
          ile.butelki++;
          butelki.set(dane.id, sprawdzButelke(dane));
        } else if (rekord === 'wlasna') {
          ile.wlasne++;
          wymagaj(typeof dane.id === 'string' && ['kraj', 'region', 'szczep'].includes(dane.typ) && napis(dane.nazwa));
          wlasne.set(dane.id, { ...dane, kraj: napis(dane.kraj) });
        } else if (rekord === 'chce') {
          ile.chce++;
          wymagaj(typeof dane.id === 'string' && dane.id && napis(dane.nazwa).trim() && typeof dane.utworzono === 'string');
          const pozycja = { id: dane.id, nazwa: dane.nazwa, notatka: napis(dane.notatka), utworzono: dane.utworzono, ...nowePola(dane, POLA_POZYCJI) };
          if (typeof dane.zmieniono === 'string') pozycja.zmieniono = dane.zmieniono;  // od v2.0, tylko po edycji
          if (dane.zdjecieId) {
            wymagaj(dane.zdjecieId === dane.id);
            pozycja.zdjecieId = dane.id;
            // Wersja 1.8 zapisuje w kopii duże zdjęcie, ale gubi miniaturę. Odtwarzamy ją niżej.
            pozycja.miniatura = dane.miniatura && typeof dane.miniatura.dane === 'string' ? obraz(dane.miniatura) : null;
          }
          chce.set(dane.id, pozycja);
        } else if (rekord === 'koniec') {
          koniec = dane;
        } else {
          wymagaj(false);
        }
      }
    } catch (blad) {
      if (blad instanceof ZlyPlik) throw blad;
      console.error(blad);
      wymagaj(false);
    }

    wymagaj(koniec && ['wina', 'zdjecia', 'wlasne', 'chce', 'butelki'].every((k) => (koniec[k] || 0) === ile[k]), 'Plik kopii jest niepełny albo uszkodzony.');

    const wpisy = [...wina.values()].map((wino) => {
      const zdjecie = wino.zdjecieId ? zdjecia.get(wino.zdjecieId) : null;
      wymagaj(zdjecie !== undefined, 'W kopii brakuje zdjęcia. Plik jest uszkodzony.');
      return { wino, zdjecie };
    });
    const naListe = [];
    for (const pozycja of chce.values()) {
      const zdjecie = pozycja.zdjecieId ? zdjecia.get(pozycja.zdjecieId) : null;
      wymagaj(zdjecie !== undefined, 'W kopii brakuje zdjęcia. Plik jest uszkodzony.');
      if (zdjecie && !pozycja.miniatura) pozycja.miniatura = await miniaturaZeZdjecia(zdjecie, miniaturaListy) || { typ: zdjecie.typ, dane: zdjecie.dane };
      naListe.push({ pozycja, zdjecie });
    }
    const wDomu = [];
    for (const butelka of butelki.values()) {
      const zdjecie = butelka.zdjecieId ? zdjecia.get(butelka.zdjecieId) : null;
      wymagaj(zdjecie !== undefined, 'W kopii brakuje zdjęcia. Plik jest uszkodzony.');
      if (zdjecie && !butelka.miniatura) butelka.miniatura = await miniaturaZeZdjecia(zdjecie, MINIATURA) || { typ: zdjecie.typ, dane: zdjecie.dane };
      wDomu.push({ butelka, zdjecie });
    }
    return { wpisy, wlasne: [...wlasne.values()], chce: naListe, butelki: wDomu };
  }

  /* ---------- porównanie ---------- */

  // Pola techniczne nie świadczą o różnicy.
  const TECHNICZNE = ['id', 'utworzono', 'zmieniono', 'miniatura', 'zdjecieId'];
  const porownywalne = (v) => (Array.isArray(v) ? JSON.stringify([...v].sort()) : JSON.stringify(v ?? ''));

  function teSameBajty(a, b) {
    if (!a || !b) return !a && !b;
    const x = new Uint8Array(a.dane);
    const y = new Uint8Array(b.dane);
    return x.length === y.length && x.every((v, i) => v === y[i]);
  }

  function roznice(stary, nowy) {
    const pola = new Set([...Object.keys(stary.wino), ...Object.keys(nowy.wino)]);
    const inne = [...pola].filter((p) => !TECHNICZNE.includes(p) && porownywalne(stary.wino[p]) !== porownywalne(nowy.wino[p]));
    if (!teSameBajty(stary.zdjecie, nowy.zdjecie)) inne.push('zdjecie');
    return inne;
  }

  // Pozycja „Chcę spróbować” albo butelka. Daty nie są różnicą, więc starsze pozycje bez daty zmiany są takie same.
  const POLA_CHCE = ['nazwa', 'notatka'];
  const POLA_BUTELKI = ['nazwa', 'sztuk', 'rocznik', 'cena', 'miejsce', 'notatka'];
  const wartoscPola = (zapis, p) => porownywalne(p === 'szczepy' ? zapis[p] || [] : zapis[p]);
  function roznicePol(pola, stara, nowa) {
    const inne = pola.filter((p) => wartoscPola(stara.wino, p) !== wartoscPola(nowa.wino, p));
    if (!teSameBajty(stara.zdjecie, nowa.zdjecie)) inne.push('zdjecie');
    return inne;
  }

  // Porównanie pozycji albo butelki. Kopia sprzed v2.4 nie zna nowych pól, więc ich brak nie jest różnicą,
  // a po „Zastąp” zostają z telefonu (61.21). „zostaja”: ekran ma o tym powiedzieć.
  function porownajZapis(stary, nowy, pola, dodane, skad) {
    const zna = maNowePola(nowy.wino);
    const zachowaj = !zna && maNowePola(stary.wino);
    return {
      stary, skad, pola: roznicePol(zna ? [...pola, ...dodane] : pola, stary, nowy),
      nowy: zachowaj ? { ...nowy, wino: { ...nowy.wino, ...wezPola(stary.wino, dodane) } } : nowy,
      zostaja: zachowaj && dodane.some((p) => stary.wino[p].length > 0),
    };
  }

  // Dzieli zawartość kopii na: nowe, identyczne i różniące się.
  async function porownaj(kopia) {
    const [wina, zdjecia, wlasne, chce, butelki] = await Promise.all([Baza.wina(), Baza.zdjecia(), Baza.wlasne(), Baza.chce(), Baza.butelki()]);
    const obecneZdjecia = new Map(zdjecia.map((z) => [z.id, z]));
    const obecne = new Map(wina.map((w) => [w.id, { wino: w, zdjecie: w.zdjecieId ? obecneZdjecia.get(w.zdjecieId) : null }]));

    const wynik = { nowe: [], rozne: [], pominiete: 0, wlasne: [], chce: [], zdjeciaChce: [], butelki: [] };
    for (const wpis of kopia.wpisy) {
      const stary = obecne.get(wpis.wino.id);
      if (!stary) { wynik.nowe.push(wpis); continue; }
      const pola = roznice(stary, wpis);
      if (pola.length) wynik.rozne.push({ stary, nowy: wpis, pola });
      else wynik.pominiete++;
    }

    const naLiscie = new Map(chce.map((p) => [p.id, p]));
    for (const { pozycja, zdjecie } of kopia.chce) {
      const obecna = naLiscie.get(pozycja.id);
      if (!obecna) { wynik.chce.push({ pozycja, zdjecie }); continue; }
      const stary = { wino: obecna, zdjecie: (obecna.zdjecieId && obecneZdjecia.get(obecna.zdjecieId)) || null };
      const powtorka = porownajZapis(stary, { wino: pozycja, zdjecie }, POLA_CHCE, POLA_POZYCJI, 'chce');
      const { pola } = powtorka;
      // Jedyna różnica to zdjęcie, którego nie ma w telefonie: dodajemy je bez pytania (48.11).
      if (pola.length === 1 && pola[0] === 'zdjecie' && !stary.zdjecie) {
        wynik.zdjeciaChce.push({ pozycja: { ...obecna, zdjecieId: pozycja.zdjecieId, miniatura: pozycja.miniatura }, zdjecie });
      } else if (pola.length) wynik.rozne.push(powtorka);
    }

    const wDomu = new Map(butelki.map((b) => [b.id, b]));
    for (const { butelka, zdjecie } of kopia.butelki) {
      const obecna = wDomu.get(butelka.id);
      if (!obecna) { wynik.butelki.push({ butelka, zdjecie }); continue; }
      // Butelka sprzed v2.4 bierze te dane z wpisu, więc z nimi ją porównujemy i pokazujemy.
      const wpisButelki = obecna.wpisId ? (obecne.get(obecna.wpisId) || {}).wino : null;
      const wino = maNowePola(butelka) ? { ...obecna, ...daneButelki(obecna, wpisButelki) } : obecna;
      const stary = { wino, zdjecie: (obecna.zdjecieId && obecneZdjecia.get(obecna.zdjecieId)) || null };
      const powtorka = porownajZapis(stary, { wino: butelka, zdjecie }, POLA_BUTELKI, POLA_DANYCH, 'dom');
      if (powtorka.pola.length) wynik.rozne.push(powtorka);
    }

    // Własna pozycja o tej samej nazwie nie pojawia się na liście drugi raz.
    const klucz = (w) => [w.typ, uprosc(w.nazwa), w.kraj || ''].join('|');
    const numery = new Set(wlasne.map((w) => w.id));
    const nazwy = new Set(wlasne.map(klucz));
    for (const w of kopia.wlasne) {
      if (numery.has(w.id) || nazwy.has(klucz(w))) continue;
      nazwy.add(klucz(w));
      wynik.wlasne.push(w);
    }
    return wynik;
  }

  return { utworz, czytaj, porownaj, ZlyPlik };
})();

/* ---------- ekrany: Ustawienia (E1), potwierdzenie (E2), powtórka (E3) ---------- */

const KLUCZ_KOPII = 'winna-piwniczka-ostatnia-kopia';
const KLUCZ_CZASU = 'winna-piwniczka-ostatnia-kopia-czas';  // dokładny czas, od wersji 1.6
const ILE_BEZ_KOPII = 5;
const NAZWY_POL = {
  nazwa: 'Nazwa', data: 'Data degustacji', ocena: 'Ocena', kupie: 'Kupię ponownie', notatka: 'Notatka',
  producent: 'Producent', kraj: 'Kraj', region: 'Region', szczepy: 'Szczepy', rocznik: 'Rocznik',
  kolor: 'Kolor', rodzaj: 'Rodzaj', cena: 'Cena (zł)', miejsce: 'Miejsce zakupu', profil: 'Profil', zdjecie: 'Zdjęcie', sztuk: 'Liczba sztuk',
};

let gotowyPlik = null;     // iPhone: plik czeka na drugie dotknięcie
let czasPliku = '';        // kiedy zaczęło się tworzenie pliku kopii
let pasekZamkniety = false;  // do następnego uruchomienia
let kopiaPracuje = false;
const ZAKLADKI_POWTOREK = { chce: 'Chcę spróbować', dom: 'W domu' };  // „skad” w powtórce; wina go nie mają
let decyzja = null;        // czeka na odpowiedź przy powtórce
let adresyPowtorki = [];

const jestIPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const dataPL = (d) => d.split('-').reverse().join('.');

function komunikatKopii(tekst, blad) {
  $('komunikat').textContent = tekst;
  $('komunikat').className = blad ? 'alert' : 'udane';
  $('komunikat').hidden = !tekst;
}

function pokazOstatnia() {
  let data = null;
  try { data = localStorage.getItem(KLUCZ_KOPII); } catch (blad) { console.error(blad); }
  $('ostatnia-kopia').textContent = 'Ostatnia kopia: ' + (data ? dataPL(data) : 'jeszcze nie było');
}

function zajety(tak) {
  kopiaPracuje = tak;
  for (const id of ['zapisz-kopie', 'wczytaj-kopie', 'do-listy', 'do-wlasnych']) $(id).disabled = tak;
}

function zapomnijPlik() {
  gotowyPlik = null;
  $('zapisz-kopie').textContent = 'Zapisz kopię do pliku';
}

function otworzUstawienia() {
  zapomnijPlik();
  komunikatKopii('');
  pokazOstatnia();
  pokazLiczbeWlasnych();
  pokaz('ustawienia');
  history.pushState({ e: 'ustawienia' }, '');
}

function zanotujKopie() {
  try {
    localStorage.setItem(KLUCZ_KOPII, dzisiaj());
    localStorage.setItem(KLUCZ_CZASU, czasPliku);
  } catch (blad) { console.error(blad); }
  pokazOstatnia();
  pokazPasekKopii();
}

/* ---------- przypomnienie o kopii (B6) ---------- */

// Wersje do 1.5 zapisywały sam dzień kopii. Liczymy wtedy od początku tego dnia:
// lepiej przypomnieć za wcześnie niż pominąć wpis.
function czasKopii() {
  try {
    const czas = localStorage.getItem(KLUCZ_CZASU);
    if (czas) return czas;
    const dzien = localStorage.getItem(KLUCZ_KOPII);
    return dzien ? new Date(dzien + 'T00:00:00').toISOString() : '';
  } catch (blad) { console.error(blad); return ''; }
}

function pokazPasekKopii() {
  const od = czasKopii();
  // Wina, „Chcę spróbować” i butelki razem. Pozycja bez daty zmiany liczy się od dodania.
  const ile = [...karty.map((k) => k.wino), ...pozycjeChce, ...butelki].filter((w) => (w.zmieniono || w.utworzono) > od).length;
  const wpisy = ile % 10 >= 2 && ile % 10 <= 4 && !(ile % 100 >= 12 && ile % 100 <= 14) ? 'wpisy' : 'wpisów';
  $('pasek-ile').textContent = `${ile} ${wpisy} bez kopii.`;
  $('pasek-kopii').hidden = pasekZamkniety || ile < ILE_BEZ_KOPII;
}

function kopiaZPaska() {
  if (ekran !== 'lista') return;
  otworzUstawienia();
  zapiszKopie();
}

function pobierz(plik) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(plik);
  a.download = plik.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  zanotujKopie();
  komunikatKopii(`Kopia zapisana w pobranych plikach: ${plik.name}. Sprawdź, czy tam jest.`);
}

async function udostepnij(plik) {
  try {
    await navigator.share({ files: [plik] });
  } catch (blad) {
    if (blad.name !== 'AbortError') { console.error(blad); pobierz(plik); zapomnijPlik(); }
    return;
  }
  zapomnijPlik();
  zanotujKopie();
  komunikatKopii('Kopia przekazana.');
}

async function zapiszKopie() {
  if (kopiaPracuje) return;
  if (gotowyPlik) { udostepnij(gotowyPlik); return; }
  komunikatKopii('');
  zajety(true);
  try {
    czasPliku = new Date().toISOString();  // zmiany w trakcie tworzenia pliku liczą się jako nowe
    const plik = await Kopia.utworz();
    // Na iPhonie okno „Udostępnij” otwiera się tylko tuż po dotknięciu.
    if (jestIPhone() && navigator.canShare && navigator.canShare({ files: [plik] })) {
      gotowyPlik = plik;
      $('zapisz-kopie').textContent = 'Plik gotowy – zapisz go';
    } else {
      pobierz(plik);
    }
  } catch (blad) {
    console.error(blad);
    komunikatKopii('Nie udało się zapisać kopii.', true);
  } finally {
    zajety(false);
  }
}

function opisWartosci(pole, strona, skad) {
  if (pole === 'zdjecie') {
    // Miniatura butelki jest mała, a podgląd duży, więc wolimy pełne zdjęcie.
    const obraz = (skad === 'dom' && strona.zdjecie) || strona.wino.miniatura;
    if (!obraz) return element('span', '', skad ? 'Bez zdjęcia' : 'brak');
    const img = element('img', skad ? 'miniatura z-listy' : 'miniatura');
    const adres = URL.createObjectURL(new Blob([obraz.dane], { type: obraz.typ }));
    adresyPowtorki.push(adres);
    img.src = adres;
    img.alt = 'Etykieta';
    return img;
  }
  const v = strona.wino[pole];
  let tekst = Array.isArray(v) ? v.join(', ') : String(v ?? '');
  if (pole === 'ocena') tekst = liczba(v);
  if (pole === 'kupie') tekst = v === true ? 'tak' : v === false ? 'nie' : '';
  if (pole === 'data') tekst = dataPL(v);
  return element('span', '', tekst || 'brak');
}

// Pokazuje jedną powtórkę. Zwraca 'pomin', 'zastap' albo null (przerwano).
function zapytaj({ stary, nowy, pola, skad, zostaja }, numer, razem) {
  adresyPowtorki.forEach((a) => URL.revokeObjectURL(a));
  adresyPowtorki = [];
  $('licznik').textContent = `Powtórka ${numer} z ${razem}` + (skad ? ' · ' + ZAKLADKI_POWTOREK[skad] : '');
  $('tytul-powtorki').textContent = skad ? stary.wino.nazwa : `${stary.wino.nazwa}, ${dataPL(stary.wino.data)}`;

  const slowa = pola.map((p) => (NAZWY_POL[p] || p).toLowerCase());
  const ostatnie = slowa.pop();
  const zdanie = element('div', '', `Różnice: ${slowa.length ? slowa.join(', ') + ' i ' : ''}${ostatnie}.`);
  const karty = pola.map((pole) => {
    const karta = element('div', 'roznica');
    karta.append(element('h2', '', NAZWY_POL[pole] || pole));
    for (const [gdzie, strona] of [['W aplikacji', stary], ['W kopii', nowy]]) {
      const wiersz = element('div', 'wiersz');
      wiersz.append(element('span', '', gdzie), opisWartosci(pole, strona, skad));
      karta.append(wiersz);
    }
    return karta;
  });
  if (zostaja) zdanie.append(element('p', 'informacja', 'Ta kopia nie ma nowszych pól, np. producenta i kraju. Zostaną z telefonu.'));
  $('roznice').replaceChildren(zdanie, ...karty);
  $('roznice').scrollTop = 0;

  return new Promise((dobrze) => { decyzja = dobrze; });
}

function odpowiedz(co) {
  const d = decyzja;
  decyzja = null;
  if (d) d(co);
}

async function wczytajZPliku() {
  const plik = $('plik-kopii').files[0];
  $('plik-kopii').value = '';
  if (!plik || kopiaPracuje) return;
  zapomnijPlik();
  komunikatKopii('Wczytuję…');
  zajety(true);

  try {
    const wynik = await Kopia.porownaj(await Kopia.czytaj(plik));
    if (ekran !== 'ustawienia') return;  // wyjście „wstecz” w trakcie czytania

    const zastapione = [];
    const chceZastapione = [];
    const butelkiZastapione = [];
    let pominiete = wynik.pominiete;
    if (wynik.rozne.length) {
      pokaz('powtorka');
      history.pushState({ e: 'powtorka' }, '');
      for (const [i, powtorka] of wynik.rozne.entries()) {
        const co = await zapytaj(powtorka, i + 1, wynik.rozne.length);
        if (!co) { komunikatKopii('Przerwano. Nic się nie zmieniło.'); return; }
        const { skad, nowy } = powtorka;
        if (co === 'pomin') pominiete++;  // także pozycja z „Chcę spróbować” i butelka
        else if (skad === 'chce') chceZastapione.push({ pozycja: nowy.wino, zdjecie: nowy.zdjecie });
        else if (skad === 'dom') butelkiZastapione.push({ butelka: nowy.wino, zdjecie: nowy.zdjecie });
        else zastapione.push(nowy);
      }
      pokaz('ustawienia');
      cofnij();
      komunikatKopii('Zapisuję…');
    }

    await Baza.scal({
      nowe: wynik.nowe, zastapione, wlasne: wynik.wlasne, chce: [...wynik.chce, ...wynik.zdjeciaChce], chceZastapione,
      butelki: wynik.butelki, butelkiZastapione,
    });
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    wlasne = await Baza.wlasne();
    pokazLiczbeWlasnych();
    await pokazListe();
    await pokazChce();
    await pokazDom();
    const naListe = wynik.chce.length ? ` Na listę „Chcę spróbować”: ${wynik.chce.length}.` : '';
    const zmienione = chceZastapione.length ? ` Zastąpione na liście „Chcę spróbować”: ${chceZastapione.length}.` : '';
    const zdjecia = wynik.zdjeciaChce.length ? ` Dodane zdjęcia na liście „Chcę spróbować”: ${wynik.zdjeciaChce.length}.` : '';
    const doDomu = wynik.butelki.length ? ` Do „W domu”: ${wynik.butelki.length} (${sumaSztuk(wynik.butelki.map((b) => b.butelka))} szt.).` : '';
    const zmienioneWDomu = butelkiZastapione.length ? ` Zastąpione w „W domu”: ${butelkiZastapione.length}.` : '';
    komunikatKopii(`Wczytano kopię. Dodane: ${wynik.nowe.length}. Zastąpione: ${zastapione.length}. Pominięte: ${pominiete}.${naListe}${zmienione}${zdjecia}${doDomu}${zmienioneWDomu}`);
  } catch (blad) {
    console.error(blad);
    const powod = blad instanceof Kopia.ZlyPlik ? blad.message
      : blad && blad.name === 'QuotaExceededError' ? 'Brakuje miejsca na telefonie.'
        : 'Spróbuj jeszcze raz.';
    komunikatKopii('Nie wczytano kopii. ' + powod, true);
  } finally {
    zajety(false);
  }
}

// Przycisk „wstecz” na ekranach kopii. Zwraca true, gdy go obsłużył.
function kopiaWstecz(cel) {
  if (ekran === 'powtorka') {
    pokaz('ustawienia');
    odpowiedz(null);
    return true;
  }
  if (ekran !== 'ustawienia') return false;
  if (!$('potwierdz-wczytanie').hidden) {
    $('potwierdz-wczytanie').hidden = true;
    history.pushState({ e: 'ustawienia' }, '');
  } else if (cel === 'lista') {
    pokaz('lista');
  }
  return true;
}

function przygotujKopie() {
  $('ustawienia').addEventListener('click', otworzUstawienia);
  $('do-listy').addEventListener('click', () => cofnij());
  $('pasek-zrob').addEventListener('click', kopiaZPaska);
  $('pasek-zamknij').addEventListener('click', () => { pasekZamkniety = true; pokazPasekKopii(); });
  $('zapisz-kopie').addEventListener('click', zapiszKopie);
  $('wczytaj-kopie').addEventListener('click', () => { $('potwierdz-wczytanie').hidden = false; $('wczytaj-nie').focus(); });
  $('wczytaj-nie').addEventListener('click', () => { $('potwierdz-wczytanie').hidden = true; pominDrugieDotkniecie(); });
  $('wczytaj-tak').addEventListener('click', () => { $('potwierdz-wczytanie').hidden = true; $('plik-kopii').click(); });
  $('plik-kopii').addEventListener('change', wczytajZPliku);
  $('przerwij').addEventListener('click', () => cofnij());
  // Drugie dotknięcie nie może odpowiedzieć na następne pytanie, zanim właściciel je zobaczy.
  for (const co of ['pomin', 'zastap']) $(co).addEventListener('click', () => { pominDrugieDotkniecie(); odpowiedz(co); });
}
