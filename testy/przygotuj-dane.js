// Tworzy testy/dane: uruchamia prawdziwy kod starszych wersji z historii repozytorium i zapisuje to, co zostawił w bazie.
// Do zwykłego „npm test” nie jest potrzebny. Uruchom, gdy trzeba dodać dane z nowej wersji:
//   node testy/przygotuj-dane.js v2.5
// Bez podania wersji tworzy od nowa v1.3, v1.5, v1.6, v1.8, v1.9, v2.0, v2.1, v2.3 i v2.4.
'use strict';
const { chromium, devices } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { uruchom } = require('./serwer');
const { kodWersji } = require('./wersje');
const p = require('./pomoc');

const REPO = path.join(__dirname, '..');
async function przygotuj(przegladarka, wersja) {
  const [pierwsza, reszta] = wersja.slice(1).split('.').map(Number);
  const druga = (pierwsza - 1) * 100 + reszta;  // v1.9 to 9, a v2.0 to 100
  const folder = kodWersji(wersja);
  const serwer = await uruchom(folder);
  const okno = await przegladarka.newContext({
    ...devices['Pixel 7'], defaultBrowserType: undefined, baseURL: serwer.adres, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block',
  });
  const bledy = [];
  const strona = await okno.newPage();
  let minuta = 0;
  const czas = () => strona.clock.setFixedTime(new Date(Date.UTC(2026, 10, 20, 18, minuta++)));
  await p.przygotujStrone(strona, bledy);
  await czas();
  await p.otworz(strona);

  // Pełny wpis ze zdjęciem i własnym szczepem.
  await p.noweWino(strona);
  await p.wypelnij(strona, {
    nazwa: 'Srebrna Sowa', data: '2026-11-18', ocena: 4.5, kupie: true, notatka: 'Żółte śliwki, "cudzysłów" i <b>znaczniki</b>',
    zdjecie: await p.etykieta(strona, '#7a2036'), producent: 'Winnica Pod Lasem', rocznik: '2023', cena: '49,99', miejsce: 'Sklep Pod Zegarem',
    kraj: 'Polska', region: 'Dolny Śląsk', kolor: 'białe', rodzaj: 'półwytrawne', szczepy: ['Riesling'],
  });
  await strona.click('.otworz[data-lista="szczep"]');
  await strona.fill('#szukaj', 'Zmyślak');
  await strona.click('#dodaj-wlasna');
  await strona.click('#gotowe');
  await strona.click('#zapisz');
  await strona.waitForSelector('#ekran-lista:not([hidden])');

  // Tylko wymagane pola. W v2.1 także własny region bez kraju.
  await czas();
  await p.noweWino(strona);
  await p.wypelnij(strona, { nazwa: 'Modra Łódka', data: '2026-11-19', ocena: 2 });
  if (druga >= 101) await dodajWlasna(strona, 'region', 'Duoro');
  await strona.click('#zapisz');
  await strona.waitForSelector('#ekran-lista:not([hidden])');

  // Zdjęcie i odpowiedź „nie”.
  await czas();
  await p.noweWino(strona);
  await p.wypelnij(strona, { nazwa: 'Zielony Lampion', data: '2026-11-20', ocena: 3, kupie: false, zdjecie: await p.etykieta(strona, '#2f5d3a') });
  // W v2.1 własne pozycje z literówkami: kraj, jego region i szczep obok poprawnego.
  if (druga >= 101) {
    await dodajWlasna(strona, 'kraj', 'Zielona Wyspaa');
    await dodajWlasna(strona, 'region', 'Dolina Bursztynwa');
    await p.wybierzZListy(strona, 'szczep', 'Regent');
    await dodajWlasna(strona, 'szczep', 'Rieslng');
    await p.wybierzZListy(strona, 'szczep', ['Rondo', 'Riesling']);
  }
  await strona.click('#zapisz');
  await strona.waitForSelector('#ekran-lista:not([hidden])');

  await czas();
  if (druga >= 4) {
    await p.dodajDoSprobowania(strona, 'Szary Zając', 'polecony przez sąsiadkę');
    // Od v1.9 pozycja może mieć zdjęcie.
    if (druga >= 9) {
      await czas();
      await p.dodajDoSprobowania(strona, 'Błękitna Latarnia', 'etykieta z latarnią', await p.etykieta(strona, '#23395b', 900, 1200));
    }
    await strona.click('#z-wina');
  }

  // Od v2.1 butelki „W domu”: z wpisu ze zdjęciem i dodana ręcznie.
  if (druga >= 101) {
    await czas();
    await p.otworzWpis(strona, 'Srebrna Sowa');
    await strona.click('#s-dom');
    await strona.fill('#but-sztuk', '2');
    await strona.click('#but-zapisz');
    await strona.waitForSelector('#dom-lista li');
    await czas();
    await p.dodajButelke(strona, { nazwa: 'Wzgórze Lisa', sztuk: 3, rocznik: '2022', cena: '35', notatka: 'na zimę' });
    await strona.click('#z-wina');
  }

  await czas();
  const kopia = await p.zapiszKopie(strona);
  await strona.click('#do-listy');
  fs.writeFileSync(path.join(REPO, 'testy', 'dane', `kopia-${wersja}.txt`), kopia.tresc);
  await zapiszBazy(strona, `baza-${wersja}.json`, ['winna-piwniczka']);

  // Od v1.6 jest szkic: formularz przerwany w połowie.
  if (druga >= 6) {
    await czas();
    await p.noweWino(strona);
    await p.wypelnij(strona, { nazwa: 'Niedokończone Wino', notatka: 'przerwane w połowie', ocena: 3.5, zdjecie: await p.etykieta(strona, '#23395b') });
    await strona.waitForTimeout(1000);
    await zapiszBazy(strona, `szkic-${wersja}.json`, ['winna-piwniczka', 'winna-piwniczka-szkic']);
  }

  // Od v1.9 niezapisana pozycja „Chcę spróbować” też ma szkic.
  if (druga >= 9) {
    await strona.click('#anuluj');
    await strona.click('#odrzuc-tak');
    await strona.click('#z-chce');
    await strona.click('#chce-dodaj');
    await strona.fill('#chce-nazwa', 'Niedokończona Pozycja');
    await strona.fill('#chce-notatka', 'przerwana w połowie');
    await p.dodajZdjecieChce(strona, await p.etykieta(strona, '#2f5d3a', 900, 1200));
    await strona.waitForTimeout(1000);
    await zapiszBazy(strona, `szkic-chce-${wersja}.json`, ['winna-piwniczka', 'winna-piwniczka-szkic']);
  }

  // Od v2.1 niezapisana butelka też ma szkic.
  if (druga >= 101) {
    await strona.click('#chce-anuluj');
    await strona.click('#odrzuc-tak');
    await strona.click('#z-dom');
    await strona.click('#dom-dodaj');
    await p.wypelnijButelke(strona, { nazwa: 'Niedokończona Butelka', sztuk: 4, zdjecie: await p.etykieta(strona, '#7a2036') });
    await strona.waitForTimeout(1000);
    await zapiszBazy(strona, `szkic-dom-${wersja}.json`, ['winna-piwniczka', 'winna-piwniczka-szkic']);
  }

  await okno.close();
  await serwer.zamknij();
  fs.rmSync(folder, { recursive: true });
  if (bledy.length) throw new Error(`${wersja}: ${bledy.join('; ')}`);
  console.log('Gotowe:', wersja);
}

async function dodajWlasna(strona, typ, nazwa) {
  await p.rozwin(strona);
  await strona.click(`.otworz[data-lista="${typ}"]`);
  await strona.fill('#szukaj', nazwa);
  await strona.click('#dodaj-wlasna');
  if (typ === 'szczep') await strona.click('#gotowe');
  await strona.waitForSelector('#ekran-form:not([hidden])');
}

async function zapiszBazy(strona, plik, nazwy) {
  const bazy = {};
  for (const nazwa of nazwy) bazy[nazwa] = await p.stanBazy(strona, nazwa);
  const pamiec = await strona.evaluate(() => ({ ...localStorage }));
  fs.writeFileSync(path.join(REPO, 'testy', 'dane', plik), JSON.stringify({ bazy, pamiec }, null, 1) + '\n');
}

(async () => {
  const wersje = process.argv.slice(2);
  const przegladarka = await chromium.launch({ executablePath: process.env.PRZEGLADARKA_TESTOW || undefined });
  try {
    for (const w of wersje.length ? wersje : ['v1.3', 'v1.5', 'v1.6', 'v1.8', 'v1.9', 'v2.0', 'v2.1', 'v2.3', 'v2.4']) await przygotuj(przegladarka, w);
  } finally {
    await przegladarka.close();
  }
})().catch((blad) => { console.error(blad); process.exit(1); });
