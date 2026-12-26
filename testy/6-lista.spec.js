// Lista win i „Chcę spróbować” (specyfikacja, punkt 2).
'use strict';
const {
  test, expect, otworz, stanBazy, wina, wino, dodajWino, dodajDoSprobowania, wypelnij, karta, naLiscie, otworzWpis, polaSzczegolow,
} = require('./pomoc');

test.beforeEach(async ({ page }) => { await otworz(page); });

const wybierzFiltry = async (page, filtry) => {
  await page.click('#otworz-filtry');
  for (const [pole, wartosc] of Object.entries(filtry)) await page.click(`#f-${pole} .wybor[data-wartosc="${wartosc}"]`);
  await page.click('#filtry-pokaz');
  await expect(page.locator('#okno-filtrow')).toBeHidden();
};

test.describe('wyszukiwanie, filtry i sortowanie', () => {
  test.beforeEach(async ({ page }) => {
    await dodajWino(page, {
      nazwa: 'Żółta Łąka', data: '2026-12-01', ocena: 3, cena: '1 200 zł', kolor: 'białe', rodzaj: 'wytrawne', producent: 'Winnica Pod Lasem', region: 'Rioja', szczepy: ['Albariño'],
    });
    await dodajWino(page, { nazwa: 'Modra Łódka', data: '2026-12-10', ocena: 4.5, cena: '49,99', kolor: 'czerwone', rodzaj: 'wytrawne', kraj: 'Portugalia' });
    await dodajWino(page, { nazwa: 'Srebrna Sowa', data: '2026-12-05', ocena: 4, cena: '50', kolor: 'białe', rodzaj: 'półwytrawne' });
    await dodajWino(page, { nazwa: 'Bez Ceny', data: '2026-11-20', ocena: 5 });
  });

  test('domyślnie od najnowszej degustacji', async ({ page }) => {
    expect(await naLiscie(page)).toEqual(['Modra Łódka', 'Srebrna Sowa', 'Żółta Łąka', 'Bez Ceny']);
  });

  for (const [czego, fraza, wynik] of [
    ['nazwy, bez polskich liter', 'zolta la', ['Żółta Łąka']], ['producenta', 'POD LAS', ['Żółta Łąka']], ['szczepu, bez akcentu', 'albarin', ['Żółta Łąka']],
    ['kraju', 'portug', ['Modra Łódka']], ['regionu', 'rioj', ['Żółta Łąka']],
  ]) {
    test(`szuka po fragmencie: ${czego}`, async ({ page }) => {
      await page.fill('#szukaj-wina', fraza);
      expect(await naLiscie(page)).toEqual(wynik);
    });
  }

  test('brak wyników: komunikat i czyszczenie', async ({ page }) => {
    await page.fill('#szukaj-wina', 'nie ma');
    await expect(page.locator('#bez-wynikow-tekst')).toHaveText('Nie znaleziono wina „nie ma”.');
    await page.click('#bez-wynikow-wyczysc');
    expect(await naLiscie(page)).toHaveLength(4);
    await wybierzFiltry(page, { kolor: 'różowe' });
    await expect(page.locator('#bez-wynikow-tekst')).toHaveText('Żadne wino nie pasuje do filtrów.');
    await page.click('#bez-wynikow-wyczysc');
    expect(await naLiscie(page)).toHaveLength(4);
  });

  test('najwyżej ocenione i najtańsze; bez ceny na końcu', async ({ page }) => {
    await wybierzFiltry(page, { sort: 'ocena' });
    expect(await naLiscie(page)).toEqual(['Bez Ceny', 'Modra Łódka', 'Srebrna Sowa', 'Żółta Łąka']);
    await wybierzFiltry(page, { sort: 'cena' });
    expect(await naLiscie(page)).toEqual(['Modra Łódka', 'Srebrna Sowa', 'Żółta Łąka', 'Bez Ceny']);
  });

  test('filtry działają razem z wyszukiwaniem i widać je nad listą', async ({ page }) => {
    await wybierzFiltry(page, { kolor: 'białe', ocena: '4' });
    expect(await naLiscie(page)).toEqual(['Srebrna Sowa']);
    await expect(page.locator('#aktywne-opis')).toHaveText('Ocena od 4 ★ · białe');
    await expect(page.locator('#otworz-filtry')).toHaveText('Filtry (2)');
    await page.fill('#szukaj-wina', 'zolta');
    expect(await naLiscie(page)).toEqual([]);
    await page.fill('#szukaj-wina', '');
    await page.click('#aktywne-wyczysc');
    await wybierzFiltry(page, { rodzaj: 'wytrawne' });
    expect(await naLiscie(page)).toEqual(['Modra Łódka', 'Żółta Łąka']);
  });

  test('„Zamknij” i „wstecz” w filtrach nic nie zmieniają', async ({ page }) => {
    for (const zamknij of [() => page.click('#filtry-zamknij'), () => page.goBack()]) {
      await page.click('#otworz-filtry');
      await page.click('#f-kolor .wybor[data-wartosc="białe"]');
      await zamknij();
      await expect(page.locator('#okno-filtrow')).toBeHidden();
      expect(await naLiscie(page)).toHaveLength(4);
    }
  });

  test('po zapisaniu nowego wina filtry się czyszczą', async ({ page }) => {
    await wybierzFiltry(page, { kolor: 'białe' });
    await dodajWino(page, { nazwa: 'Nowe Wino' });
    expect(await naLiscie(page)).toHaveLength(5);
    await expect(page.locator('#aktywne')).toBeHidden();
  });
});

test.describe('cena na karcie przy „najtańsze”', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const DLUGA = 'Winnica Nad Potokiem Stara Rezerwa Wyjątkowo Długa Nazwa';
  const linie = (page) => page.locator('#lista li:visible').evaluateAll((l) => Object.fromEntries(
    l.map((li) => [li.querySelector('.opis b').textContent, li.querySelector('.rocznik').textContent]),
  ));

  test('kwota, „zł” raz, tekst bez liczby i puste pole; „2 za 50” jako 25 zł', async ({ page }) => {
    for (const [nazwa, rocznik, cena] of [
      ['Srebrna Sowa', '2024', '24,99'], ['Dwupak', '2021', '2 za 50'], ['Trójpak', '2020', '3 szt. za 100 zł'], ['Cichy Młyn', '', '45 zł'],
      ['Prezent', '2022', 'prezent'], ['Bez Ceny', '2023', ''], [DLUGA, '2018', '1 249,99'],
    ]) await dodajWino(page, { nazwa, rocznik, cena });
    const bezCen = {
      'Srebrna Sowa': 'Rocznik 2024', Dwupak: 'Rocznik 2021', Trójpak: 'Rocznik 2020', 'Cichy Młyn': 'Bez rocznika',
      Prezent: 'Rocznik 2022', 'Bez Ceny': 'Rocznik 2023', [DLUGA]: 'Rocznik 2018',
    };
    const zCenami = {
      'Srebrna Sowa': 'Rocznik 2024 · 24,99 zł', Dwupak: 'Rocznik 2021 · 2 za 50 zł', Trójpak: 'Rocznik 2020 · 3 szt. za 100 zł',
      'Cichy Młyn': 'Bez rocznika · 45 zł', Prezent: 'Rocznik 2022 · prezent', 'Bez Ceny': 'Rocznik 2023 · bez ceny', [DLUGA]: 'Rocznik 2018 · 1 249,99 zł',
    };
    expect(await linie(page)).toEqual(bezCen);

    await wybierzFiltry(page, { sort: 'cena' });
    expect(await linie(page)).toEqual(zCenami);
    expect((await naLiscie(page)).slice(0, 5)).toEqual(['Srebrna Sowa', 'Dwupak', 'Trójpak', 'Cichy Młyn', DLUGA]);
    await expect(karta(page, 'Cichy Młyn').locator('.cena')).toHaveCSS('font-weight', '700');
    for (const nazwa of ['Prezent', 'Bez Ceny']) {
      await expect(karta(page, nazwa).locator('.cena')).toHaveCount(0);
      await expect(karta(page, nazwa).locator('.bez-kwoty')).toHaveCSS('color', 'rgb(196, 179, 185)');
    }

    // Cena znika przy innej kolejności i po „Wyczyść”, a potem wraca bez powtórzeń.
    await wybierzFiltry(page, { sort: 'ocena' });
    expect(await linie(page)).toEqual(bezCen);
    await wybierzFiltry(page, { sort: 'cena' });
    expect(await linie(page)).toEqual(zCenami);
    await page.click('#aktywne-wyczysc');
    expect(await linie(page)).toEqual(bezCen);

    // „Wyczyść filtry” przy braku wyników też wyłącza sortowanie.
    await wybierzFiltry(page, { sort: 'cena', kolor: 'różowe' });
    await page.click('#bez-wynikow-wyczysc');
    expect(await linie(page)).toEqual(bezCen);

    // Po zapisaniu nowego wina kolejność wraca do domyślnej.
    await wybierzFiltry(page, { sort: 'cena' });
    await dodajWino(page, { nazwa: 'Nowe Wino', cena: '10' });
    expect(await linie(page)).toEqual({ ...bezCen, 'Nowe Wino': 'Bez rocznika' });
  });

  test('długa nazwa i długa cena mieszczą się przy 390 px', async ({ page }) => {
    await dodajWino(page, { nazwa: DLUGA, rocznik: '2018', cena: '1 249,99', kupie: true, ocena: 4.5 });
    await dodajWino(page, { nazwa: 'Długi Opis', cena: 'prezent od sąsiadów z okazji przeprowadzki do nowego domu' });
    await dodajWino(page, { nazwa: 'Długa Cena', cena: '49,99 zł w promocji świątecznej w sklepie Pod Zegarem' });
    await wybierzFiltry(page, { sort: 'cena' });
    for (const nazwa of [DLUGA, 'Długi Opis', 'Długa Cena']) {
      const m = await karta(page, nazwa).evaluate((li) => {
        const pole = (s) => li.querySelector(s).getBoundingClientRect();
        const cena = li.querySelector('.cena, .bez-kwoty');
        return { cena: cena.getBoundingClientRect().right, opis: pole('.opis').right, nota: pole('.nota').right, karta: pole('.wino').right, linie: cena.getClientRects().length };
      });
      expect(m.cena, nazwa).toBeLessThanOrEqual(m.opis + 0.5);
      expect(m.nota, nazwa).toBeLessThanOrEqual(m.karta);
    }
    // Kwota nie dzieli się na dwie linie.
    expect((await karta(page, DLUGA).locator('.cena').boundingBox()).height).toBeLessThan(25);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('Szczegóły: „zł” tylko przy liczbie', async ({ page }) => {
    for (const [nazwa, cena, wynik] of [['Prezent', 'prezent', 'prezent'], ['Liczba', '45', '45 zł'], ['Ze Złotymi', '45 zł', '45 zł']]) {
      await dodajWino(page, { nazwa, cena });
      await otworzWpis(page, nazwa);
      expect((await polaSzczegolow(page)).Cena).toBe(wynik);
      await page.click('#s-do-listy');
    }
  });

  test('kwota do sortowania: zapis „liczba za kwota” i pozostałe', async ({ page }) => {
    const wyniki = await page.evaluate(() => ['2 za 50', '3 szt. za 100 zł', '2 butelki za 1 200 zł', '6 za 99,90', '49,99 za 1 szt.', '50 za 2', '0 za 50',
      '0,75 za 40', '1 249,99', '45 zł', 'prezent', ''].map((t) => kwota(t)));
    expect(wyniki.map((k) => k && Math.round(k * 100) / 100)).toEqual([25, 33.33, 600, 16.65, 49.99, 50, 0, 0.75, 1249.99, 45, null, null]);
  });
});

test('„Kupię ponownie”: decyduje najnowsza udzielona odpowiedź, a wino jest raz', async ({ page }) => {
  // Najnowsza „nie” wygrywa ze starszą „tak”.
  await dodajWino(page, { nazwa: 'Rozczarowanie', data: '2026-12-01', kupie: true });
  await dodajWino(page, { nazwa: 'Rozczarowanie', data: '2026-12-02', kupie: false });
  // Pusta odpowiedź nie kasuje wcześniejszej.
  await dodajWino(page, { nazwa: 'Srebrna Sowa', data: '2026-12-03', kupie: true, rocznik: '2023', ocena: 4 });
  await dodajWino(page, { nazwa: 'srebrna  sowa', data: '2026-12-04', rocznik: '2023', ocena: 2 });
  // Inny rocznik to inne wino.
  await dodajWino(page, { nazwa: 'Srebrna Sowa', data: '2026-12-05', kupie: false, rocznik: '2020' });
  await dodajWino(page, { nazwa: 'Bez Odpowiedzi', data: '2026-12-06' });

  await page.click('#tylko-kupie');
  await expect(page.locator('#tylko-kupie')).toHaveAttribute('aria-pressed', 'true');
  expect(await naLiscie(page)).toEqual(['srebrna  sowa']);
  await page.click('#tylko-kupie');
  expect(await naLiscie(page)).toHaveLength(6);

  // Na liście są trzy „Srebrne Sowy”; pierwsza to rocznik 2020, druga to ta z 4 grudnia.
  await karta(page, 'srebrna  sowa').nth(1).click();
  await expect(page.locator('#s-inne-lista .wiersz-wina')).toHaveText(['03.12.20264,0']);
  await page.click('#s-inne-lista .wiersz-wina');
  await expect(page.locator('#s-ocena')).toHaveText('4,0');
  await page.click('#s-do-listy');
  await expect(page.locator('#ekran-lista')).toBeVisible();
});

test.describe('„Chcę spróbować”', () => {
  test('dodawanie, kolejność i wymagana nazwa', async ({ page }) => {
    await page.click('#z-chce');
    await expect(page.locator('#chce-pusto')).toHaveText('Lista jest pusta.');
    await page.click('#chce-dodaj');
    await page.click('#chce-zapisz');
    await expect(page.locator('#chce-b-nazwa')).toHaveText('Wpisz nazwę wina.');
    await page.click('#chce-anuluj');
    await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia');
    await page.clock.setFixedTime(new Date('2026-12-26T13:00:00+01:00'));
    await dodajDoSprobowania(page, 'Modra Łódka');
    await expect(page.locator('#chce-lista li b')).toHaveText(['Modra Łódka', 'Szary Zając']);
  });

  test('„Anuluj” z wpisaną nazwą pyta o odrzucenie', async ({ page }) => {
    await page.click('#z-chce');
    await page.click('#chce-dodaj');
    await page.fill('#chce-nazwa', 'Szary Zając');
    await page.click('#chce-anuluj');
    await page.click('#odrzuc-nie');
    await expect(page.locator('#chce-nazwa')).toHaveValue('Szary Zając');
    await page.goBack();
    await page.click('#odrzuc-tak');
    await expect(page.locator('#ekran-lista')).toBeVisible();
    expect((await stanBazy(page)).magazyny.chce).toEqual([]);
  });

  test('usunięcie wymaga potwierdzenia', async ({ page }) => {
    await dodajDoSprobowania(page, 'Szary Zając');
    const usun = page.getByRole('button', { name: 'Usuń z listy: Szary Zając' });
    await usun.click();
    await page.click('#chce-usun-nie');
    await expect(page.locator('#chce-lista li')).toHaveCount(1);
    await usun.click();
    await page.click('#chce-usun-tak');
    await expect(page.locator('#chce-lista li')).toHaveCount(0);
    expect((await stanBazy(page)).magazyny.chce).toEqual([]);
  });

  test('„Spróbowałem”: po „Anuluj” pozycja zostaje, po zapisie znika', async ({ page }) => {
    await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia');
    const sprobowalem = page.getByRole('button', { name: 'Spróbowałem: Szary Zając' });
    await sprobowalem.click();
    await expect(page.locator('#nazwa')).toHaveValue('Szary Zając');
    await expect(page.locator('#notatka')).toHaveValue('z polecenia');
    await page.click('#anuluj');
    await expect(page.locator('#ekran-lista')).toBeVisible();
    expect((await stanBazy(page)).magazyny.chce).toHaveLength(1);

    await sprobowalem.click();
    await wypelnij(page, { ocena: 4.5 });
    await page.click('#zapisz');
    await expect(page.locator('#s-nazwa')).toHaveText('Szary Zając');
    expect((await stanBazy(page)).magazyny.chce).toEqual([]);
    expect(await wino(page, 'Szary Zając')).toMatchObject({ notatka: 'z polecenia', ocena: 4.5 });
    expect(await wina(page)).toHaveLength(1);
    await page.click('#s-do-listy');
    await otworzWpis(page, 'Szary Zając');
  });
});
