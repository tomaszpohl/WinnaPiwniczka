// Działanie bez internetu i spójność numeru wersji.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {
  test, expect, przygotujStrone, otworz, etykieta, dodajWino, naLiscie, otworzWpis, widacObraz, noweWino, wybierzZListy, zapiszKopie,
} = require('./pomoc');
const { uruchom } = require('./serwer');

const REPO = path.join(__dirname, '..');
const czytaj = (plik) => fs.readFileSync(path.join(REPO, plik), 'utf8');

test('bez internetu aplikacja otwiera się, pokazuje wina, zapisuje nowe i robi kopię', async ({ browser, contextOptions, bledy }) => {
  const serwer = await uruchom(REPO);
  const okno = await browser.newContext({ ...contextOptions, serviceWorkers: 'allow', baseURL: serwer.adres });
  let strona = await okno.newPage();
  await przygotujStrone(strona, bledy);
  await otworz(strona);
  await dodajWino(strona, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(strona) });
  await strona.evaluate(() => navigator.serviceWorker.ready);
  await strona.close();
  await serwer.zamknij();  // od teraz nie ma skąd pobrać plików

  strona = await okno.newPage();
  await przygotujStrone(strona, bledy);
  await otworz(strona);
  await expect(strona.locator('#ekran-lista')).toHaveCSS('display', 'flex');  // jest też wygląd
  expect(await naLiscie(strona)).toEqual(['Srebrna Sowa']);
  await otworzWpis(strona, 'Srebrna Sowa');
  await widacObraz(strona.locator('#s-foto'));
  await strona.click('#s-do-listy');
  await noweWino(strona);
  await wybierzZListy(strona, 'region', 'Tejo');
  await strona.fill('#nazwa', 'Modra Łódka');
  await strona.click('#wiecej');
  await strona.click('#zapisz');
  await expect(strona.locator('#ekran-lista')).toBeVisible();
  expect((await naLiscie(strona)).sort()).toEqual(['Modra Łódka', 'Srebrna Sowa']);
  expect((await zapiszKopie(strona)).tresc).toContain('Modra Łódka');
  await okno.close();
});

test('lista offline ma wszystkie pliki aplikacji i nie ma testów', async () => {
  const pliki = czytaj('sw.js').match(/const PLIKI = \[([\s\S]*?)\];/)[1].match(/'([^']+)'/g).map((p) => p.slice(1, -1));
  for (const plik of pliki) expect(fs.existsSync(path.join(REPO, plik)), plik).toBe(true);
  expect(pliki.filter((p) => /test|package|playwright|node_modules/.test(p))).toEqual([]);
  const uzywane = [
    ...[...czytaj('index.html').matchAll(/(?:src|href)="([^"#:]+?)(?:\?[^"]*)?"/g)].map((m) => m[1]),
    ...JSON.parse(czytaj('manifest.webmanifest')).icons.map((i) => i.src),
  ];
  for (const plik of uzywane) expect(pliki, plik).toContain(plik);
});

test('numer wersji jest ten sam w sw.js i przy każdym pliku w index.html', async () => {
  const [, wersja] = czytaj('sw.js').match(/const WERSJA = PRZEDROSTEK \+ '([^']+)'/);
  const index = czytaj('index.html');
  const numery = [...index.matchAll(/\?v=([^"]+)"/g)].map((m) => m[1]);
  expect(numery.length).toBe((index.match(/<script src=|<link rel="stylesheet"/g) || []).length);
  expect(new Set(numery)).toEqual(new Set([wersja]));
});
