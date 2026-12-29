// Wspólne kroki testów. Wszystkie wina, opisy i zdjęcia są zmyślone.
'use strict';
const { test: podstawowy, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { PUSTA } = require('./serwer');

const TERAZ = '2026-12-26T12:00:00+01:00';  // stała data, żeby wynik nie zależał od dnia
const DZIS = '2026-12-26';
const DANE = path.join(__dirname, 'dane');

/* ---------- strona ---------- */

// Aplikacja pomija drugie dotknięcie tego samego miejsca tuż po cofnięciu (od v2.2). Test klika szybciej niż człowiek,
// więc przed zwykłym kliknięciem czeka, aż przycisk będzie widoczny („trial”) i ten czas minie. Podwójne dotknięcia sprawdza b-dotkniecia.spec.js, bez czekania.
const poOchronie = (strona) => strona.waitForFunction(() => typeof ochrona === 'undefined' || !ochrona || performance.now() >= ochrona.koniec);
function klikajJakCzlowiek(strona) {
  const klik = strona.click.bind(strona);
  strona.click = async (co, opcje) => { await klik(co, { ...opcje, trial: true }); await poOchronie(strona); return klik(co, opcje); };
  const wzor = Object.getPrototypeOf(strona.locator('body'));
  if (wzor.klikBezCzekania) return;
  wzor.klikBezCzekania = wzor.click;
  wzor.click = async function (opcje) { await this.klikBezCzekania({ ...opcje, trial: true }); await poOchronie(this.page()); return this.klikBezCzekania(opcje); };
}

// Każda strona ma stałą datę. Błąd w kodzie aplikacji albo niespodziewane okno „alert” psuje test.
async function przygotujStrone(strona, bledy, teraz = TERAZ) {
  klikajJakCzlowiek(strona);
  await strona.clock.setFixedTime(new Date(teraz));
  strona.on('pageerror', (blad) => bledy.push('Błąd w kodzie: ' + blad.message));
  strona.on('dialog', (okno) => {
    if (okno.type() !== 'beforeunload') bledy.push('Okno: ' + okno.message());
    okno.accept().catch(() => {});
  });
}

const test = podstawowy.extend({
  bledy: async ({}, uzyj) => {
    const bledy = [];
    await uzyj(bledy);
    expect(bledy).toEqual([]);
  },
  page: async ({ page, bledy }, uzyj) => {
    await przygotujStrone(page, bledy);
    await uzyj(page);
  },
  // Druga, pusta przeglądarka: jak nowy telefon.
  drugi: async ({ browser, contextOptions, bledy }, uzyj) => {
    const okno = await browser.newContext(contextOptions);
    const strona = await okno.newPage();
    await przygotujStrone(strona, bledy);
    await uzyj(strona);
    await okno.close();
  },
});

async function otworz(strona) {
  await strona.goto('/');
  await expect(strona.locator('#dodaj')).toBeEnabled();
  // Przycisk włącza się tuż przed przywróceniem szkicu.
  await strona.waitForLoadState('networkidle');
}

// Aplikacja zamknięta przez telefon i otwarta od nowa. Dane zostają.
async function otworzPonownie(strona, bledy, przygotuj = async () => {}) {
  const okno = strona.context();
  await strona.close();
  const nowa = await okno.newPage();
  await przygotujStrone(nowa, bledy);
  await przygotuj(nowa);
  await otworz(nowa);
  return nowa;
}

/* ---------- baza ---------- */

// Cała zawartość bazy, czytana bez kodu aplikacji. Zdjęcia jako base64.
async function stanBazy(strona, nazwa = 'winna-piwniczka') {
  return strona.evaluate(async (nazwaBazy) => {
    const istnieje = (await indexedDB.databases()).some((b) => b.name === nazwaBazy);
    if (!istnieje) return null;
    const db = await new Promise((dobrze, zle) => {
      const p = indexedDB.open(nazwaBazy);
      p.onsuccess = () => dobrze(p.result);
      p.onerror = () => zle(p.error);
    });
    const zwykle = (v) => {
      if (v instanceof ArrayBuffer) {
        const b = new Uint8Array(v);
        let t = '';
        for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        return { base64: btoa(t) };
      }
      if (Array.isArray(v)) return v.map(zwykle);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, zwykle(x)]));
      return v;
    };
    const stan = { wersja: db.version, magazyny: {} };
    for (const m of db.objectStoreNames) {
      stan.magazyny[m] = await new Promise((dobrze, zle) => {
        const p = db.transaction(m).objectStore(m).getAll();
        p.onsuccess = () => dobrze(zwykle(p.result));
        p.onerror = () => zle(p.error);
      });
    }
    db.close();
    return stan;
  }, nazwa);
}

async function wina(strona) {
  return (await stanBazy(strona)).magazyny.wina;
}

async function wino(strona, nazwa) {
  const pasujace = (await wina(strona)).filter((w) => w.nazwa === nazwa);
  expect(pasujace, `wpisy „${nazwa}” w bazie`).toHaveLength(1);
  return pasujace[0];
}

// Wstawia do pustej przeglądarki dane zapisane przez starszą wersję (testy/dane) albo podany zapis w tym samym układzie.
async function wstawStareDane(strona, plik) {
  const zapis = typeof plik === 'string' ? JSON.parse(fs.readFileSync(path.join(DANE, plik), 'utf8')) : plik;
  await strona.goto(PUSTA);
  await strona.evaluate(async ({ bazy, pamiec }) => {
    const surowe = (v) => {
      if (Array.isArray(v)) return v.map(surowe);
      if (v && typeof v === 'object') {
        if (typeof v.base64 === 'string') return Uint8Array.from(atob(v.base64), (z) => z.charCodeAt(0)).buffer;
        return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, surowe(x)]));
      }
      return v;
    };
    for (const [nazwa, { wersja, magazyny }] of Object.entries(bazy)) {
      const db = await new Promise((dobrze, zle) => {
        const p = indexedDB.open(nazwa, wersja);
        p.onupgradeneeded = () => { for (const m of Object.keys(magazyny)) p.result.createObjectStore(m, { keyPath: 'id' }); };
        p.onsuccess = () => dobrze(p.result);
        p.onerror = () => zle(p.error);
      });
      await new Promise((dobrze, zle) => {
        const t = db.transaction(Object.keys(magazyny), 'readwrite');
        for (const [m, rekordy] of Object.entries(magazyny)) for (const r of rekordy) t.objectStore(m).add(surowe(r));
        t.oncomplete = dobrze;
        t.onerror = () => zle(t.error);
      });
      db.close();
    }
    for (const [klucz, wartosc] of Object.entries(pamiec)) localStorage.setItem(klucz, wartosc);
  }, zapis);
  return zapis;
}

/* ---------- zdjęcia ---------- */

// Zmyślona „etykieta”: kolorowe pola. Zwraca plik do pola wyboru zdjęcia.
async function etykieta(strona, kolor = '#7a2036', szerokosc = 300, wysokosc = 400) {
  const base64 = await strona.evaluate(([k, w, h]) => {
    const p = document.createElement('canvas');
    p.width = w;
    p.height = h;
    const c = p.getContext('2d');
    c.fillStyle = k;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f4e9d8';
    c.fillRect(w * 0.15, h * 0.35, w * 0.7, h * 0.4);
    return p.toDataURL('image/png').split(',')[1];
  }, [kolor, szerokosc, wysokosc]);
  return { name: 'etykieta.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
}

async function dodajZdjecie(strona, plik) {
  const pole = strona.locator('#foto');
  const przed = await strona.locator('#foto-podglad').getAttribute('src');
  await pole.setInputFiles(plik);
  await expect(strona.locator('#foto-podglad')).toBeVisible();
  await expect(strona.locator('#foto-podglad')).not.toHaveAttribute('src', przed || 'brak');
  await expect(strona.locator('#zapisz')).toBeEnabled();
}

// Czy obrazek naprawdę się wyświetla.
async function widacObraz(obraz) {
  await expect(obraz).toBeVisible();
  await expect.poll(() => obraz.evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);
}

/* ---------- formularz ---------- */

async function rozwin(strona) {
  if (await strona.locator('#szczegoly').isHidden()) await strona.click('#wiecej-pol');
}

async function ustawOcene(strona, ocena) {
  // Od 1 w górę co pół, od 5 w dół nigdy: zaczynamy od najniższej.
  while (Number((await strona.locator('#ocena-liczba').textContent()).replace(',', '.')) > ocena) await strona.click('#mniej');
  while ((await strona.locator('#ocena-liczba').textContent()) !== ocena.toFixed(1).replace('.', ',')) await strona.click('#wiecej');
}

async function wybierzZListy(strona, typ, nazwy) {
  await rozwin(strona);
  await strona.click(`.otworz[data-lista="${typ}"]`);
  for (const nazwa of [].concat(nazwy)) {
    await strona.fill('#szukaj', nazwa);
    await strona.locator('#pozycje .pozycja').filter({ has: strona.locator(`span:text-is("${nazwa}")`) }).or(
      strona.locator('#pozycje .pozycja').filter({ hasText: new RegExp('^' + nazwa) }),
    ).first().click();
  }
  if (typ === 'szczep') await strona.click('#gotowe');
  await expect(strona.locator('#ekran-form')).toBeVisible();
}

async function wypelnij(strona, w) {
  for (const p of ['nazwa', 'data', 'notatka']) if (w[p] !== undefined) await strona.fill('#' + p, w[p]);
  if (w.zdjecie) await dodajZdjecie(strona, w.zdjecie);
  if (w.ocena) await ustawOcene(strona, w.ocena);
  if (w.kupie !== undefined) await strona.click(`#kupie .wybor[data-wartosc="${w.kupie ? 'tak' : 'nie'}"]`);
  const reszta = ['producent', 'rocznik', 'cena', 'miejsce', 'profil'].filter((p) => w[p] !== undefined);
  if (reszta.length || w.kolor || w.rodzaj) await rozwin(strona);
  for (const p of reszta) await strona.fill('#' + p, w[p]);
  if (w.kraj) await wybierzZListy(strona, 'kraj', w.kraj);
  if (w.region) await wybierzZListy(strona, 'region', w.region);
  if (w.szczepy) await wybierzZListy(strona, 'szczep', w.szczepy);
  for (const p of ['kolor', 'rodzaj']) if (w[p]) await strona.click(`#${p} .wybor[data-wartosc="${w[p]}"]`);
}

async function noweWino(strona) {
  await strona.click('#dodaj');
  await expect(strona.locator('#ekran-form')).toBeVisible();
}

async function dodajWino(strona, w) {
  await noweWino(strona);
  await wypelnij(strona, { ocena: 4, ...w });
  await strona.click('#zapisz');
  await expect(strona.locator('#ekran-lista')).toBeVisible();
}

async function dodajZdjecieChce(strona, plik, pole = '#chce-foto') {
  const przed = await strona.locator('#chce-foto-podglad').getAttribute('src');
  await strona.locator(pole).setInputFiles(plik);
  await expect(strona.locator('#chce-foto-podglad')).toBeVisible();
  await expect(strona.locator('#chce-foto-podglad')).not.toHaveAttribute('src', przed || 'brak');
  await expect(strona.locator('#chce-zapisz')).toBeEnabled();
}

// zdjecie: od v1.9.
async function dodajDoSprobowania(strona, nazwa, notatka = '', zdjecie = null) {
  await strona.click('#z-chce');
  await strona.click('#chce-dodaj');
  await strona.fill('#chce-nazwa', nazwa);
  await strona.fill('#chce-notatka', notatka);
  if (zdjecie) await dodajZdjecieChce(strona, zdjecie);
  await strona.click('#chce-zapisz');
  await expect(strona.locator('#chce-lista li').filter({ hasText: nazwa })).toBeVisible();
}

// Od v2.0. Lista „Chcę spróbować” musi być otwarta.
async function edytujPozycje(strona, nazwa) {
  await strona.getByRole('button', { name: 'Edytuj: ' + nazwa, exact: true }).click();
  await expect(strona.locator('#ekran-chce-dodaj')).toBeVisible();
  await expect(strona.locator('#tytul-chce')).toHaveText('Edycja');
}

/* ---------- „W domu” (od v2.1) ---------- */

const POLA_BUTELKI = ['nazwa', 'sztuk', 'rocznik', 'cena', 'miejsce', 'notatka'];

async function dodajZdjecieButelki(strona, plik) {
  const przed = await strona.locator('#but-foto-podglad').getAttribute('src');
  await strona.locator('#but-foto').setInputFiles(plik);
  await expect(strona.locator('#but-foto-podglad')).toBeVisible();
  await expect(strona.locator('#but-foto-podglad')).not.toHaveAttribute('src', przed || 'brak');
  await expect(strona.locator('#but-zapisz')).toBeEnabled();
}

async function wypelnijButelke(strona, b) {
  for (const p of POLA_BUTELKI) if (b[p] !== undefined) await strona.fill('#but-' + p, String(b[p]));
  if (b.zdjecie) await dodajZdjecieButelki(strona, b.zdjecie);
}

async function dodajButelke(strona, b) {
  await strona.click('#z-dom');
  await strona.click('#dom-dodaj');
  await wypelnijButelke(strona, b);
  await strona.click('#but-zapisz');
  await expect(kartaButelki(strona, b.nazwa).first()).toBeVisible();
}

const kartaButelki = (strona, nazwa) => strona.locator('#dom-lista li').filter({ has: strona.locator(`.butelka-opis b:text-is("${nazwa}")`) });

async function edytujButelke(strona, nazwa) {
  await kartaButelki(strona, nazwa).locator('.butelka-dane').click();
  await expect(strona.locator('#tytul-butelki')).toHaveText('Edycja butelki');
}

async function otwieram(strona, nazwa) {
  await kartaButelki(strona, nazwa).getByRole('button', { name: 'Otwieram' }).click();
  await expect(strona.locator('#ekran-form')).toBeVisible();
}

// Butelki leżą w magazynie „zdjecia” (decyzje.md, wariant 1.3).
const butelkiZ = (stan) => stan.magazyny.zdjecia.filter((z) => z.butelka).map((z) => z.butelka);
const butelki = async (strona) => butelkiZ(await stanBazy(strona));
async function butelka(strona, nazwa) {
  const pasujace = (await butelki(strona)).filter((b) => b.nazwa === nazwa);
  expect(pasujace, `butelki „${nazwa}” w bazie`).toHaveLength(1);
  return pasujace[0];
}

// Każde zdjęcie ma właściciela, a każdy właściciel ze zdjęciem ma je w bazie.
async function bezOsieroconychZdjec(strona) {
  const stan = await stanBazy(strona);
  const { wina: w, chce, zdjecia } = stan.magazyny;
  const potrzebne = [...w, ...chce, ...butelkiZ(stan)].map((x) => x.zdjecieId).filter(Boolean).sort();
  expect(zdjecia.filter((z) => !z.butelka).map((z) => z.id).sort()).toEqual(potrzebne);
}

const zdjecieO = async (strona, id) => (await stanBazy(strona)).magazyny.zdjecia.find((z) => z.id === id).dane;

// „Więcej szczegółów” w dowolnym formularzu. p: '' to wino, 'chce-' to „Chcę spróbować”, 'but-' to butelka.
async function wybierzWFormularzu(strona, p, typ, nazwy) {
  const formularz = strona.locator({ '': '#ekran-form', 'chce-': '#ekran-chce-dodaj', 'but-': '#ekran-butelka' }[p]);
  await formularz.locator(`.otworz[data-lista="${typ}"]`).click();
  for (const nazwa of [].concat(nazwy)) {
    await strona.fill('#szukaj', nazwa);
    await strona.locator('#pozycje .pozycja').filter({ hasText: new RegExp('^' + nazwa) }).first().click();
  }
  if (typ === 'szczep') await strona.click('#gotowe');
  await expect(formularz).toBeVisible();
}

async function wypelnijPola(strona, p, w) {
  if (await strona.locator(`#${p}szczegoly`).isHidden()) await strona.click(`#${p}wiecej-pol`);
  for (const pole of ['producent', 'rocznik', 'cena', 'miejsce', 'profil']) if (w[pole] !== undefined) await strona.fill(`#${p}${pole}`, w[pole]);
  if (w.kraj) await wybierzWFormularzu(strona, p, 'kraj', w.kraj);
  if (w.region) await wybierzWFormularzu(strona, p, 'region', w.region);
  if (w.szczepy) await wybierzWFormularzu(strona, p, 'szczep', w.szczepy);
  for (const pole of ['kolor', 'rodzaj']) if (w[pole]) await strona.click(`#${p}${pole} .wybor[data-wartosc="${w[pole]}"]`);
}

// Butelki bez pól dodanych w v2.4, jak zapisane w v2.3. Potem aplikacja otwiera się od nowa, na „W domu”.
async function jakPrzedV24(strona) {
  await strona.evaluate(async () => {
    const bez = ({ producent, kraj, region, szczepy, kolor, rodzaj, profil, ...reszta }) => reszta;
    for (const b of await Baza.butelki()) await Baza.zapiszButelke(bez(b), null);
  });
  await otworz(strona);
  await strona.click('#z-dom');
}

/* ---------- „Własne pozycje” (od v2.2) ---------- */

const wlasnaPozycja = (strona, nazwa) => strona.locator('#wlasne-grupy .wlasna').filter({ has: strona.locator(`b:text-is("${nazwa}")`) });

async function doWlasnych(strona) {
  if (await strona.locator('#ekran-wlasne').isVisible()) return;
  await doUstawien(strona);
  await strona.click('#do-wlasnych');
  await expect(strona.locator('#ekran-wlasne')).toBeVisible();
}

// Otwiera poprawianie pozycji. nowa: wpisuje nazwę, ale nie zapisuje.
async function otworzWlasna(strona, nazwa, nowa) {
  await doWlasnych(strona);
  await wlasnaPozycja(strona, nazwa).click();
  await expect(strona.locator('#ekran-popraw')).toBeVisible();
  if (nowa !== undefined) await strona.fill('#wl-nazwa', nowa);
}

async function poprawWlasna(strona, nazwa, nowa) {
  await otworzWlasna(strona, nazwa, nowa);
  await strona.click('#wl-zapisz');
  await expect(strona.locator('#ekran-wlasne')).toBeVisible();
}

async function usunWlasna(strona, nazwa) {
  await otworzWlasna(strona, nazwa);
  await strona.click('#wl-usun');
  await strona.click('#wl-usun-tak');
  await expect(strona.locator('#ekran-wlasne')).toBeVisible();
}

/* ---------- lista i szczegóły ---------- */

const karta = (strona, nazwa) => strona.locator('#lista li').filter({ has: strona.locator('.opis b', { hasText: nazwa }) });

// Nazwy widocznych win, od góry.
const naLiscie = (strona) => strona.locator('#lista li:visible .opis b').allTextContents();

async function otworzWpis(strona, nazwa) {
  await karta(strona, nazwa).first().click();
  await expect(strona.locator('#ekran-szczegoly')).toBeVisible();
  await expect(strona.locator('#s-nazwa')).toHaveText(nazwa);
}

// Wypełnione pola na ekranie szczegółów: { Kraj: 'Polska', … }
const polaSzczegolow = (strona) => strona.locator('#s-pola > div').evaluateAll((kafle) => Object.fromEntries(
  kafle.map((k) => [k.querySelector('dt').textContent, k.querySelector('dd').textContent]),
));

/* ---------- kopia ---------- */

async function doUstawien(strona) {
  await expect(strona.locator('#ekran-lista').or(strona.locator('#ekran-ustawienia')).filter({ visible: true })).toHaveCount(1);
  if (await strona.locator('#ekran-lista').isVisible()) await strona.click('#ustawienia');
}

// Zwraca { nazwa, tresc } pobranego pliku. Zostaje na ekranie „Ustawienia”.
async function zapiszKopie(strona) {
  await doUstawien(strona);
  const [pobrany] = await Promise.all([strona.waitForEvent('download'), strona.click('#zapisz-kopie')]);
  return { nazwa: pobrany.suggestedFilename(), tresc: fs.readFileSync(await pobrany.path(), 'utf8') };
}

async function wczytajKopie(strona, tresc) {
  await doUstawien(strona);
  await strona.click('#wczytaj-kopie');
  const [wybor] = await Promise.all([strona.waitForEvent('filechooser'), strona.click('#wczytaj-tak')]);
  await wybor.setFiles({ name: 'kopia-testowa.txt', mimeType: 'text/plain', buffer: Buffer.from(tresc) });
}

// Git na Windows może zmienić końce linii; plik z telefonu ich nie ma.
const daneTestowe = (plik) => fs.readFileSync(path.join(DANE, plik), 'utf8').replace(/\r\n/g, '\n');

// Kolejność rekordów w bazie nie ma znaczenia.
const poNumerze = (rekordy) => [...rekordy].sort((a, b) => (a.id < b.id ? -1 : 1));

module.exports = {
  test, expect, TERAZ, DZIS, przygotujStrone, otworz, otworzPonownie, stanBazy, wina, wino, wstawStareDane, etykieta, dodajZdjecie, dodajZdjecieChce,
  widacObraz, rozwin, ustawOcene, wybierzZListy, wypelnij, noweWino, dodajWino, dodajDoSprobowania, edytujPozycje, karta, naLiscie, otworzWpis,
  dodajZdjecieButelki, wypelnijButelke, dodajButelke, kartaButelki, edytujButelke, otwieram, butelki, butelkiZ, butelka, bezOsieroconychZdjec, zdjecieO, jakPrzedV24, wybierzWFormularzu, wypelnijPola,
  wlasnaPozycja, doWlasnych, otworzWlasna, poprawWlasna, usunWlasna, polaSzczegolow, zapiszKopie, wczytajKopie, daneTestowe, poNumerze,
};
