// Dane zapisane przez starsze wersje muszą działać w obecnej (specyfikacja, punkt 6).
'use strict';
const {
  edytujPozycje, test, expect, otworz, stanBazy, wino, wstawStareDane, etykieta, widacObraz, rozwin, naLiscie, otworzWpis, polaSzczegolow, dodajWino,
} = require('./pomoc');

for (const wersja of ['v1.3', 'v1.5', 'v1.6', 'v1.8', 'v1.9', 'v2.0', 'v2.1', 'v2.3', 'v2.4']) {
  test.describe('dane z ' + wersja, () => {
    let stare;
    test.beforeEach(async ({ page }) => {
      stare = (await wstawStareDane(page, `baza-${wersja}.json`)).bazy['winna-piwniczka'];
      await otworz(page);
    });

    test('po aktualizacji nic nie znika i nic się nie zmienia', async ({ page }) => {
      const teraz = await stanBazy(page);
      expect(stare.magazyny.wina).toHaveLength(3);
      expect(stare.magazyny.zdjecia).toHaveLength({ 'v1.9': 3, 'v2.0': 3, 'v2.1': 6, 'v2.3': 6, 'v2.4': 6 }[wersja] || 2);  // od v1.9 także zdjęcie z listy, od v2.1 dwie butelki i ich zdjęcie
      for (const [magazyn, rekordy] of Object.entries(stare.magazyny)) expect(teraz.magazyny[magazyn], magazyn).toEqual(rekordy);
      expect(teraz.wersja).toBeGreaterThanOrEqual(stare.wersja);
    });

    test('lista, szczegóły i zdjęcia są widoczne', async ({ page }) => {
      expect(await naLiscie(page)).toEqual(['Zielony Lampion', 'Modra Łódka', 'Srebrna Sowa']);
      await otworzWpis(page, 'Srebrna Sowa');
      await widacObraz(page.locator('#s-foto'));
      await expect(page.locator('#s-ocena')).toHaveText('4,5');
      await expect(page.locator('#s-kupie')).toBeVisible();
      await expect(page.locator('#s-notatka')).toHaveText('Żółte śliwki, "cudzysłów" i <b>znaczniki</b>');
      expect(await polaSzczegolow(page)).toEqual({
        'Data degustacji': '18.11.2026', Rocznik: '2023', Producent: 'Winnica Pod Lasem', Szczep: 'Riesling, Zmyślak',
        Kraj: 'Polska', Region: 'Dolny Śląsk', Kolor: 'białe', Rodzaj: 'półwytrawne', Cena: '49,99 zł', 'Miejsce zakupu': 'Sklep Pod Zegarem',
      });
    });

    test('stary wpis można edytować, a reszta danych zostaje', async ({ page }) => {
      const przed = await wino(page, 'Srebrna Sowa');
      await otworzWpis(page, 'Srebrna Sowa');
      await page.click('#s-edytuj');
      await page.fill('#profil', 'lekkie, kwiatowe');
      await page.click('#zapisz');
      await expect(page.locator('#ekran-szczegoly')).toBeVisible();
      const po = await wino(page, 'Srebrna Sowa');
      expect(po).toEqual({ ...przed, profil: 'lekkie, kwiatowe', zmieniono: po.zmieniono });
      expect((await stanBazy(page)).magazyny.zdjecia).toEqual(stare.magazyny.zdjecia);
    });

    test('własny szczep jest na liście, a „Chcę spróbować” działa', async ({ page }) => {
      await page.click('#dodaj');
      await rozwin(page);
      await page.click('.otworz[data-lista="szczep"]');
      await page.fill('#szukaj', 'zmyslak');
      await expect(page.locator('#pozycje .pozycja')).toHaveText(['Zmyślak']);
      await page.click('#zamknij');
      await page.click('#anuluj');
      await page.click('#z-chce');
      const pozycje = (stare.magazyny.chce || []).sort((a, b) => b.utworzono.localeCompare(a.utworzono)).map((p) => p.nazwa);
      await expect(page.locator('#chce-lista li b')).toHaveText(pozycje);
      await page.click('#chce-dodaj');
      await page.fill('#chce-nazwa', 'Nowa Pozycja');
      await page.click('#chce-zapisz');
      await expect(page.locator('#chce-lista li b')).toHaveText(['Nowa Pozycja', ...pozycje]);
    });

    test('obok starych wpisów można dodać nowy', async ({ page }) => {
      await dodajWino(page, { nazwa: 'Nowe Wino', zdjecie: await etykieta(page) });
      expect(await naLiscie(page)).toEqual(['Nowe Wino', 'Zielony Lampion', 'Modra Łódka', 'Srebrna Sowa']);
      const teraz = (await stanBazy(page)).magazyny;
      for (const stary of stare.magazyny.wina) expect(teraz.wina).toContainEqual(stary);
    });
  });
}

for (const wersja of ['v1.6', 'v1.8', 'v1.9', 'v2.0', 'v2.1', 'v2.3', 'v2.4']) test(`szkic z ${wersja} wraca po aktualizacji i można go zapisać`, async ({ page }) => {
  await wstawStareDane(page, `szkic-${wersja}.json`);
  await otworz(page);
  await expect(page.locator('#ekran-form')).toBeVisible();
  await expect(page.locator('#informacja')).toContainText('Przywrócono niezapisany wpis.');
  await expect(page.locator('#nazwa')).toHaveValue('Niedokończone Wino');
  await expect(page.locator('#ocena-liczba')).toHaveText('3,5');
  await widacObraz(page.locator('#foto-podglad'));
  await page.click('#zapisz');
  await expect(page.locator('#ekran-lista')).toBeVisible();
  expect(await naLiscie(page)).toHaveLength(4);
});

for (const wersja of ['v1.9', 'v2.0', 'v2.1', 'v2.3', 'v2.4']) test(`szkic pozycji z ${wersja} wraca jako nowa pozycja i można go zapisać`, async ({ page }) => {
  await wstawStareDane(page, `szkic-chce-${wersja}.json`);
  await otworz(page);
  await expect(page.locator('#tytul-chce')).toHaveText('Chcę spróbować');
  await expect(page.locator('#chce-informacja')).toHaveText('Przywrócono niezapisaną pozycję.');
  await expect(page.locator('#chce-nazwa')).toHaveValue('Niedokończona Pozycja');
  await expect(page.locator('#chce-usun')).toBeHidden();
  await widacObraz(page.locator('#chce-foto-podglad'));
  await page.click('#chce-zapisz');
  await expect(page.locator('#chce-lista li b')).toHaveText(['Niedokończona Pozycja', 'Błękitna Latarnia', 'Szary Zając']);
});

for (const wersja of ['v2.1', 'v2.3', 'v2.4']) test(`szkic butelki z ${wersja} wraca, można usunąć jego zdjęcie i go zapisać`, async ({ page }) => {
  await wstawStareDane(page, `szkic-dom-${wersja}.json`);
  await otworz(page);
  await expect(page.locator('#but-informacja')).toHaveText('Przywrócono niezapisaną butelkę.');
  await expect(page.locator('#but-sztuk')).toHaveValue('4');
  await widacObraz(page.locator('#but-foto-podglad'));
  await page.click('#but-usun-zdjecie');
  await page.click('#but-zapisz');
  await expect(page.locator('#dom-lista b')).toHaveText(['Niedokończona Butelka', 'Wzgórze Lisa', 'Srebrna Sowa']);
  const butelka = (await stanBazy(page)).magazyny.zdjecia.map((z) => z.butelka).find((b) => b && b.nazwa === 'Niedokończona Butelka');
  expect([butelka.sztuk, butelka.zdjecieId, butelka.miniatura]).toEqual([4, null, null]);
});

test('butelki i własne pozycje z v2.1 są widoczne po aktualizacji', async ({ page }) => {
  await wstawStareDane(page, 'baza-v2.1.json');
  await otworz(page);
  await page.click('#z-dom');
  await expect(page.locator('#dom-lista b')).toHaveText(['Wzgórze Lisa', 'Srebrna Sowa']);
  await widacObraz(page.locator('#dom-lista').getByAltText('Etykieta Srebrna Sowa'));
  await page.click('#z-wina');
  await page.click('#ustawienia');
  await page.click('#do-wlasnych');
  await expect(page.locator('.wlasna:visible b')).toHaveText(['Zielona Wyspaa', 'Dolina Bursztynwa', 'Duoro', 'Rieslng', 'Zmyślak']);
});

// Od v2.4 zapisuje się zawsze cały zestaw nowych pól, także pusty.
const PUSTE_POLA = { producent: '', kraj: '', region: '', szczepy: [], kolor: '', rodzaj: '', profil: '', rocznik: '', cena: '', miejsce: '' };
test('pozycję z v1.9 można edytować, a reszta danych zostaje', async ({ page }) => {
  const stare = (await wstawStareDane(page, 'baza-v1.9.json')).bazy['winna-piwniczka'].magazyny;
  await otworz(page);
  await page.click('#z-chce');
  await edytujPozycje(page, 'Błękitna Latarnia');
  await widacObraz(page.locator('#chce-foto-podglad'));
  await page.fill('#chce-notatka', 'poprawiona');
  await page.click('#chce-zapisz');
  await expect(page.locator('#ekran-lista')).toBeVisible();
  const teraz = (await stanBazy(page)).magazyny;
  const bylo = stare.chce.find((p) => p.nazwa === 'Błękitna Latarnia');
  expect(teraz.chce.find((p) => p.id === bylo.id)).toEqual({ ...bylo, notatka: 'poprawiona', ...PUSTE_POLA, zmieniono: '2026-12-26T11:00:00.000Z' });
  expect(teraz.chce.find((p) => p.id !== bylo.id)).toEqual(stare.chce.find((p) => p.id !== bylo.id));
  for (const m of ['wina', 'zdjecia', 'wlasne']) expect(teraz[m], m).toEqual(stare[m]);
});

// Kopia w testy/dane/baza-v1.9.json jest z 20.11.2026, a wszystkie dane są starsze.
test('po aktualizacji pozycje sprzed ostatniej kopii nie liczą się do przypomnienia', async ({ page }) => {
  await wstawStareDane(page, 'baza-v1.9.json');
  await otworz(page);
  await expect(page.locator('#pasek-ile')).toHaveText('0 wpisów bez kopii.');
  await expect(page.locator('#pasek-kopii')).toBeHidden();
});
