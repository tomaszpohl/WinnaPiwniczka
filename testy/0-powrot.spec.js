// Aktualizacja z prawdziwej v1.9, powrót do niej i kopie w obie strony. Kod v1.9 pochodzi z historii repozytorium.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  test, expect, przygotujStrone, otworz, stanBazy, etykieta, widacObraz, dodajWino, dodajDoSprobowania, edytujPozycje, dodajZdjecieChce,
  zapiszKopie, wczytajKopie, poNumerze,
} = require('./pomoc');
const { uruchom } = require('./serwer');
const { kodWersji, REPO } = require('./wersje');

function wgrajObecna(folder) {
  for (const plik of fs.readdirSync(REPO).filter((p) => /\.(?:js|html|css|png|webmanifest)$/.test(p))) fs.copyFileSync(path.join(REPO, plik), path.join(folder, plik));
}
const numer = async (strona) => strona.evaluate(() => WERSJA_APLIKACJI);
const szkice = async (strona) => { const s = await stanBazy(strona, 'winna-piwniczka-szkic'); return s ? s.magazyny.szkic : []; };
const komunikat = (strona) => strona.locator('#komunikat');

test('v1.9 → obecna wersja → v1.9 → obecna wersja, na tych samych danych', async ({ browser, contextOptions, bledy }) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'winna-powrot-'));
  const serwer = await uruchom(folder);
  const nowyTelefon = async () => {
    const okno = await browser.newContext({ ...contextOptions, baseURL: serwer.adres });
    const strona = await okno.newPage();
    await przygotujStrone(strona, bledy);
    return strona;
  };

  // Dane i kopia z v1.9.
  kodWersji('v1.9', folder);
  const telefon = await nowyTelefon();
  await otworz(telefon);
  expect(await numer(telefon)).toBe('1.9');
  await dodajWino(telefon, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(telefon) });
  await dodajDoSprobowania(telefon, 'Szary Zając', 'z polecenia', await etykieta(telefon, '#23395b', 900, 1200));
  await dodajDoSprobowania(telefon, 'Modra Łódka', 'bez zdjęcia');
  await telefon.click('#z-wina');
  const kopia19 = (await zapiszKopie(telefon)).tresc;
  const dane19 = await stanBazy(telefon);

  // Aktualizacja niczego nie zmienia. Edycja i przerwana druga edycja.
  wgrajObecna(folder);
  await otworz(telefon);
  expect(await numer(telefon)).not.toBe('1.9');
  expect(await stanBazy(telefon)).toEqual(dane19);
  await telefon.click('#z-chce');
  await edytujPozycje(telefon, 'Szary Zając');
  await telefon.fill('#chce-nazwa', 'Szary Zając 2020');
  await dodajZdjecieChce(telefon, await etykieta(telefon, '#2f5d3a', 900, 1200));
  await telefon.click('#chce-zapisz');
  await edytujPozycje(telefon, 'Modra Łódka');
  await dodajZdjecieChce(telefon, await etykieta(telefon, '#7a2036', 900, 1200));
  await telefon.click('#chce-zapisz');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await telefon.click('#z-wina');
  const kopia20 = (await zapiszKopie(telefon)).tresc;
  const dane20 = await stanBazy(telefon);
  expect(dane20.wersja).toBe(dane19.wersja);
  await telefon.click('#do-listy');
  await telefon.click('#z-chce');
  await edytujPozycje(telefon, 'Modra Łódka');
  await telefon.fill('#chce-nazwa', 'niezapisane');
  await expect.poll(async () => (await szkice(telefon)).length).toBe(2);

  // Powrót: v1.9 otwiera dane, niczego nie zmienia, a szkic edycji kasuje.
  kodWersji('v1.9', folder);
  await otworz(telefon);
  expect(await numer(telefon)).toBe('1.9');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await expect.poll(() => szkice(telefon)).toEqual([]);
  expect(await stanBazy(telefon)).toEqual(dane20);
  await telefon.click('#z-chce');
  await expect(telefon.locator('#chce-lista li b').filter({ hasText: 'Szary Zając 2020' })).toBeVisible();
  await widacObraz(telefon.getByAltText('Etykieta Modra Łódka'));

  // Kopia z obecnej wersji w pustej v1.9: wszystko oprócz daty zmiany.
  const pusty = await nowyTelefon();
  await otworz(pusty);
  await wczytajKopie(pusty, kopia20);
  await expect(komunikat(pusty)).toHaveText('Wczytano kopię. Dodane: 1. Zastąpione: 0. Pominięte: 0. Na listę „Chcę spróbować”: 2.');
  const wPustym = (await stanBazy(pusty)).magazyny;
  const bezDaty = dane20.magazyny.chce.map(({ zmieniono, ...reszta }) => reszta);
  expect(poNumerze(wPustym.chce)).toEqual(poNumerze(bezDaty));
  for (const m of ['wina', 'zdjecia']) expect(poNumerze(wPustym[m]), m).toEqual(poNumerze(dane20.magazyny[m]));

  // „Spróbowałem” i „Usuń” w v1.9 na poprawionych pozycjach nie zostawiają zdjęć bez właściciela.
  await telefon.getByRole('button', { name: 'Usuń z listy: Szary Zając 2020' }).click();
  await telefon.click('#chce-usun-tak');
  await expect(telefon.locator('#chce-lista li')).toHaveCount(1);
  const poUsunieciu = (await stanBazy(telefon)).magazyny;
  expect(poUsunieciu.zdjecia.map((z) => z.id).sort()).toEqual([...poUsunieciu.wina, ...poUsunieciu.chce].map((w) => w.id).sort());

  // Znowu obecna wersja: kopia z v1.9 przywraca usuniętą pozycję i pyta o różną.
  wgrajObecna(folder);
  await otworz(telefon);
  expect((await stanBazy(telefon)).magazyny).toEqual(poUsunieciu);
  await wczytajKopie(telefon, kopia19);
  await expect(telefon.locator('#licznik')).toHaveText('Powtórka 1 z 1 · Chcę spróbować');
  await telefon.click('#zastap');
  await expect(komunikat(telefon)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 1. Na listę „Chcę spróbować”: 1. Zastąpione na liście „Chcę spróbować”: 1.');
  const koniec = (await stanBazy(telefon)).magazyny;
  for (const m of ['wina', 'chce', 'zdjecia']) expect(poNumerze(koniec[m]), m).toEqual(poNumerze(dane19.magazyny[m]));

  await telefon.context().close();
  await pusty.context().close();
  await serwer.zamknij();
  fs.rmSync(folder, { recursive: true });
});
