// Dodanie, edycja i usunięcie wpisu, pytania i przycisk „wstecz” (specyfikacja, punkty 2 i 3).
'use strict';
const {
  test, expect, DZIS, otworz, stanBazy, wina, wino, etykieta, dodajZdjecie, widacObraz, rozwin, wybierzZListy, wypelnij, noweWino, dodajWino,
  karta, naLiscie, otworzWpis, polaSzczegolow,
} = require('./pomoc');

const zdjecia = async (strona) => (await stanBazy(strona)).magazyny.zdjecia;

test.beforeEach(async ({ page }) => { await otworz(page); });

test.describe('dodanie', () => {
  test('wszystkie pola i zdjęcie trafiają do bazy i na ekran', async ({ page }) => {
    await expect(page.locator('#pusto')).toHaveText('Nie masz jeszcze zapisanych win.');
    await expect(page.locator('#dodaj')).toHaveText('Dodaj pierwsze wino');
    await dodajWino(page, {
      nazwa: '  Srebrna Sowa ', data: '2026-12-20', ocena: 4.5, kupie: true, notatka: '<b>nie pogrubiaj</b>', zdjecie: await etykieta(page, '#7a2036', 3000, 2000),
      producent: 'Winnica Pod Lasem', kraj: 'Polska', region: 'Dolny Śląsk', szczepy: ['Riesling', 'Solaris'], rocznik: '2023',
      kolor: 'białe', rodzaj: 'półwytrawne', cena: '49,99', miejsce: 'Sklep Pod Zegarem', profil: 'kwiatowe',
    });
    const w = await wino(page, 'Srebrna Sowa');
    expect(w).toMatchObject({
      data: '2026-12-20', ocena: 4.5, kupie: true, notatka: '<b>nie pogrubiaj</b>', producent: 'Winnica Pod Lasem', kraj: 'Polska', region: 'Dolny Śląsk',
      szczepy: ['Riesling', 'Solaris'], rocznik: '2023', kolor: 'białe', rodzaj: 'półwytrawne', cena: '49,99', miejsce: 'Sklep Pod Zegarem', profil: 'kwiatowe',
    });
    // Zdjęcie zmniejszone do 1600 px na dłuższym boku.
    expect(await zdjecia(page)).toMatchObject([{ id: w.zdjecieId, typ: 'image/jpeg', szerokosc: 1600, wysokosc: 1067 }]);
    await widacObraz(karta(page, 'Srebrna Sowa').locator('img'));
    expect(await karta(page, 'Srebrna Sowa').locator('img').evaluate((i) => Math.max(i.naturalWidth, i.naturalHeight))).toBe(240);

    await otworzWpis(page, 'Srebrna Sowa');
    await expect(page.locator('#s-notatka')).toHaveText('<b>nie pogrubiaj</b>');
    expect(await polaSzczegolow(page)).toMatchObject({ Szczep: 'Riesling, Solaris', Profil: 'kwiatowe', Cena: '49,99 zł' });
    await expect(page.locator('#s-google')).toHaveAttribute('href', 'https://www.google.com/search?q=Srebrna%20Sowa');
    await expect(page.locator('#s-ws')).toHaveAttribute('href', 'https://www.wine-searcher.com/find/Srebrna+Sowa');
  });

  test('wystarczą nazwa, data i ocena; data jest dzisiejsza', async ({ page }) => {
    await noweWino(page);
    await expect(page.locator('#data')).toHaveValue(DZIS);
    await wypelnij(page, { nazwa: 'Modra Łódka', ocena: 1 });
    await page.click('#zapisz');
    await expect(karta(page, 'Modra Łódka')).toContainText('Bez rocznika');
    expect(await wino(page, 'Modra Łódka')).toMatchObject({ data: DZIS, ocena: 1, kupie: null, zdjecieId: null, szczepy: [] });
    await otworzWpis(page, 'Modra Łódka');
    expect(await polaSzczegolow(page)).toEqual({ 'Data degustacji': '26.12.2026' });
    await expect(page.locator('#s-lens')).toBeHidden();
  });

  test('bez wymaganych pól nie zapisuje i mówi, czego brakuje', async ({ page }) => {
    await noweWino(page);
    await page.fill('#nazwa', '   ');
    await page.fill('#data', '');
    await page.click('#zapisz');
    await expect(page.locator('#alert')).toHaveText('Nie zapisano. Uzupełnij nazwę, datę i ocenę.');
    await expect(page.locator('#b-nazwa')).toHaveText('Wpisz nazwę wina.');
    await expect(page.locator('#b-data')).toHaveText('Wybierz datę.');
    await expect(page.locator('#b-ocena')).toHaveText('Wybierz ocenę.');
    await wypelnij(page, { nazwa: 'Modra Łódka', data: DZIS });
    await page.click('#zapisz');
    await expect(page.locator('#alert')).toHaveText('Nie zapisano. Uzupełnij ocenę.');
    expect(await wina(page)).toEqual([]);
    await wypelnij(page, { ocena: 3 });
    await page.click('#zapisz');
    await expect(page.locator('#ekran-lista')).toBeVisible();
    expect(await wina(page)).toHaveLength(1);
  });

  test('ocena: połówki, od 1 do 5', async ({ page }) => {
    await noweWino(page);
    const ocena = page.locator('#ocena-liczba');
    const gwiazdka = page.locator('.gwiazdka').nth(3);
    const { width, height } = await gwiazdka.boundingBox();
    await gwiazdka.click({ position: { x: width * 0.2, y: height / 2 } });
    await expect(ocena).toHaveText('3,5');
    await gwiazdka.click({ position: { x: width * 0.8, y: height / 2 } });
    await expect(ocena).toHaveText('4,0');
    for (let i = 0; i < 4; i++) await page.click('#wiecej');
    await expect(ocena).toHaveText('5,0');
    for (let i = 0; i < 10; i++) await page.click('#mniej');
    await expect(ocena).toHaveText('1,0');
  });

  test('zły plik zamiast zdjęcia: komunikat, a formularz zostaje', async ({ page }) => {
    await noweWino(page);
    await page.fill('#nazwa', 'Modra Łódka');
    await page.setInputFiles('#foto', { name: 'zdjecie.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('to nie jest zdjęcie') });
    await expect(page.locator('#blad-foto')).toHaveText('Nie udało się odczytać zdjęcia.');
    await expect(page.locator('#nazwa')).toHaveValue('Modra Łódka');
    await expect(page.locator('#zapisz')).toBeEnabled();
  });

  test('Enter nie zapisuje wpisu', async ({ page }) => {
    await noweWino(page);
    await wypelnij(page, { ocena: 3, nazwa: 'Modra Łódka' });
    await page.press('#nazwa', 'Enter');
    await expect(page.locator('#nazwa')).not.toBeFocused();
    await expect(page.locator('#ekran-form')).toBeVisible();
    expect(await wina(page)).toEqual([]);
  });
});

test.describe('edycja', () => {
  test.beforeEach(async ({ page }) => {
    await dodajWino(page, { nazwa: 'Srebrna Sowa', ocena: 4, notatka: 'pierwsza', zdjecie: await etykieta(page), cena: '50', kraj: 'Polska' });
    await otworzWpis(page, 'Srebrna Sowa');
  });

  test('zmienia tylko poprawione pola', async ({ page }) => {
    const przed = await wino(page, 'Srebrna Sowa');
    const zdjeciaPrzed = await zdjecia(page);
    await page.clock.setFixedTime(new Date('2026-12-27T10:00:00+01:00'));
    await page.click('#s-edytuj');
    await expect(page.locator('#szczegoly')).toBeVisible();
    await expect(page.locator('#cena')).toHaveValue('50');
    await wypelnij(page, { notatka: 'druga', ocena: 2.5, kupie: false });
    await page.click('#zapisz');
    await expect(page.locator('#ekran-szczegoly')).toBeVisible();
    await expect(page.locator('#s-notatka')).toHaveText('druga');
    expect(await wino(page, 'Srebrna Sowa')).toEqual({ ...przed, notatka: 'druga', ocena: 2.5, kupie: false, zmieniono: '2026-12-27T09:00:00.000Z' });
    expect(await zdjecia(page)).toEqual(zdjeciaPrzed);
    await page.click('#s-do-listy');
    await expect(karta(page, 'Srebrna Sowa').locator('.nota')).toHaveText('2,5');
  });

  test('nowe zdjęcie zastępuje stare', async ({ page }) => {
    const [stare] = await zdjecia(page);
    const przed = await wino(page, 'Srebrna Sowa');
    await page.click('#s-edytuj');
    await dodajZdjecie(page, await etykieta(page, '#2f5d3a'));
    await page.click('#zapisz');
    await expect(page.locator('#ekran-szczegoly')).toBeVisible();
    const po = await zdjecia(page);
    expect(po).toHaveLength(1);
    expect(po[0].dane).not.toEqual(stare.dane);
    expect((await wino(page, 'Srebrna Sowa')).miniatura).not.toEqual(przed.miniatura);
  });

  test('odrzucona edycja niczego nie zmienia', async ({ page }) => {
    const przed = (await stanBazy(page)).magazyny;
    await page.click('#s-edytuj');
    await wypelnij(page, { nazwa: 'Inna Nazwa', zdjecie: await etykieta(page, '#2f5d3a') });
    await page.click('#anuluj');
    await page.click('#odrzuc-tak');
    await expect(page.locator('#s-nazwa')).toHaveText('Srebrna Sowa');
    expect((await stanBazy(page)).magazyny).toEqual(przed);
  });
});

test.describe('usunięcie', () => {
  test.beforeEach(async ({ page }) => {
    await dodajWino(page, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(page) });
    await dodajWino(page, { nazwa: 'Modra Łódka', zdjecie: await etykieta(page, '#23395b') });
    await otworzWpis(page, 'Srebrna Sowa');
    await page.click('#s-usun');
    await expect(page.locator('#tytul-usuwania')).toHaveText('Usunąć „Srebrna Sowa”?');
  });

  test('po potwierdzeniu znika wpis i jego zdjęcie, a inne zostają', async ({ page }) => {
    await page.click('#usun-tak');
    await expect(page.locator('#ekran-lista')).toBeVisible();
    expect(await naLiscie(page)).toEqual(['Modra Łódka']);
    const zostal = await wino(page, 'Modra Łódka');
    expect(await wina(page)).toHaveLength(1);
    expect((await zdjecia(page)).map((z) => z.id)).toEqual([zostal.zdjecieId]);
  });

  test('„Anuluj” i „wstecz” tylko zamykają pytanie', async ({ page }) => {
    await page.click('#usun-nie');
    await expect(page.locator('#potwierdz-usuniecie')).toBeHidden();
    await page.click('#s-usun');
    await page.goBack();
    await expect(page.locator('#potwierdz-usuniecie')).toBeHidden();
    await expect(page.locator('#ekran-szczegoly')).toBeVisible();
    expect(await wina(page)).toHaveLength(2);
    expect(await zdjecia(page)).toHaveLength(2);
  });
});

test.describe('„Odrzucić zmiany?” i „wstecz”', () => {
  const wyjscia = { '„Anuluj”': (strona) => strona.click('#anuluj'), '„wstecz”': (strona) => strona.goBack() };
  for (const [nazwa, wyjdz] of Object.entries(wyjscia)) {
    test(`${nazwa}: pusty formularz zamyka się bez pytania`, async ({ page }) => {
      await noweWino(page);
      await wyjdz(page);
      await expect(page.locator('#ekran-lista')).toBeVisible();
      await expect(page.locator('#odrzuc')).toBeHidden();
    });

    test(`${nazwa}: wypełniony pyta, „Wróć do edycji” zachowuje dane, „Odrzuć” zamyka`, async ({ page }) => {
      await noweWino(page);
      await wypelnij(page, { nazwa: 'Modra Łódka', ocena: 3.5, zdjecie: await etykieta(page) });
      for (let i = 0; i < 2; i++) {
        await wyjdz(page);
        await expect(page.locator('#odrzuc')).toBeVisible();
        await page.click('#odrzuc-nie');
        await expect(page.locator('#ekran-form')).toBeVisible();
        await expect(page.locator('#nazwa')).toHaveValue('Modra Łódka');
        await expect(page.locator('#ocena-liczba')).toHaveText('3,5');
        await widacObraz(page.locator('#foto-podglad'));
      }
      await wyjdz(page);
      await page.click('#odrzuc-tak');
      await expect(page.locator('#ekran-lista')).toBeVisible();
      expect(await wina(page)).toEqual([]);
    });
  }

  test('„wstecz” cofa po jednym ekranie: lista kraju, formularz, szczegóły, lista win', async ({ page }) => {
    await dodajWino(page, { nazwa: 'Srebrna Sowa' });
    await otworzWpis(page, 'Srebrna Sowa');
    await page.click('#s-edytuj');
    await page.click('.otworz[data-lista="kraj"]');
    await expect(page.locator('#ekran-wybor')).toBeVisible();
    await page.goBack();
    await expect(page.locator('#ekran-form')).toBeVisible();
    await page.goBack();
    await expect(page.locator('#ekran-szczegoly')).toBeVisible();
    await page.goBack();
    await expect(page.locator('#ekran-lista')).toBeVisible();
  });

  test('po zapisaniu „wstecz” nie wraca do formularza', async ({ page }) => {
    await dodajWino(page, { nazwa: 'Srebrna Sowa' });
    await otworzWpis(page, 'Srebrna Sowa');
    await page.click('#s-edytuj');
    await page.fill('#notatka', 'zmiana');
    await page.click('#zapisz');
    await expect(page.locator('#ekran-szczegoly')).toBeVisible();
    await page.goBack();
    await expect(page.locator('#ekran-lista')).toBeVisible();
  });
});

test.describe('„To wino już masz”', () => {
  test.beforeEach(async ({ page }) => {
    for (const [i, nazwa] of ['Żółta Łąka A', 'Żółta Łąka B', 'Żółta Łąka C', 'Żółta Łąka D'].entries()) {
      await dodajWino(page, { nazwa, data: `2026-12-1${i}`, ocena: 3, rocznik: i ? undefined : '2020' });
    }
    await noweWino(page);
  });

  test('od 3 znaków, bez polskich liter, najwyżej 3 najnowsze', async ({ page }) => {
    await page.fill('#nazwa', 'zo');
    await expect(page.locator('#masz')).toBeHidden();
    await page.fill('#nazwa', 'ZOLTA');
    await expect(page.locator('#masz-lista b:first-child')).toHaveText(['Żółta Łąka D', 'Żółta Łąka C', 'Żółta Łąka B']);
    await page.fill('#nazwa', 'laka a');
    await expect(page.locator('#masz-lista .wiersz-opis')).toHaveText(['Żółta Łąka A 202010.12.2026 · 3,0 ★']);
  });

  test('przed otwarciem tamtego wpisu pyta o odrzucenie zmian', async ({ page }) => {
    await page.fill('#nazwa', 'laka a');
    await page.click('#masz-lista .wiersz-wina');
    await page.click('#odrzuc-nie');
    await expect(page.locator('#nazwa')).toHaveValue('laka a');
    await page.click('#masz-lista .wiersz-wina');
    await page.click('#odrzuc-tak');
    await expect(page.locator('#s-nazwa')).toHaveText('Żółta Łąka A');
    await page.goBack();
    await expect(page.locator('#ekran-lista')).toBeVisible();
    expect(await wina(page)).toHaveLength(4);
  });
});

test('„Piję ponownie” tworzy nowy wpis, a stary się nie zmienia', async ({ page }) => {
  await dodajWino(page, {
    nazwa: 'Srebrna Sowa', data: '2026-12-01', ocena: 4, kupie: true, notatka: 'stara', zdjecie: await etykieta(page), producent: 'Winnica Pod Lasem', kraj: 'Polska',
    region: 'Dolny Śląsk', szczepy: ['Riesling'], rocznik: '2023', kolor: 'białe', rodzaj: 'wytrawne', cena: '50', miejsce: 'Sklep', profil: 'kwiatowe',
  });
  const stary = await wino(page, 'Srebrna Sowa');
  await otworzWpis(page, 'Srebrna Sowa');
  await page.click('#s-ponownie');
  await expect(page.locator('#data')).toHaveValue(DZIS);
  await expect(page.locator('#ocena-liczba')).toHaveText('brak');
  await wypelnij(page, { ocena: 2 });
  await page.click('#zapisz');
  await expect(page.locator('#ekran-szczegoly')).toBeVisible();
  await expect(page.locator('#s-ocena')).toHaveText('2,0');
  await expect(page.locator('#s-inne-lista .wiersz-wina')).toHaveCount(1);

  const wszystkie = await wina(page);
  expect(wszystkie).toHaveLength(2);
  expect(wszystkie).toContainEqual(stary);
  const nowy = wszystkie.find((w) => w.id !== stary.id);
  expect(nowy).toMatchObject({
    data: DZIS, ocena: 2, kupie: null, notatka: '', cena: '', miejsce: '', profil: '', producent: 'Winnica Pod Lasem', kraj: 'Polska', region: 'Dolny Śląsk',
    szczepy: ['Riesling'], rocznik: '2023', kolor: 'białe', rodzaj: 'wytrawne', zdjecieId: nowy.id,
  });
  // Każdy wpis ma własne zdjęcie, więc usunięcie jednego nie psuje drugiego.
  await page.click('#s-usun');
  await page.click('#usun-tak');
  await expect(page.locator('#ekran-lista')).toBeVisible();
  expect((await zdjecia(page)).map((z) => z.id)).toEqual([stary.id]);
});

test.describe('listy i podpowiedzi', () => {
  test('region wpisuje kraj, a zmiana kraju czyści niepasujący region', async ({ page }) => {
    await noweWino(page);
    await wybierzZListy(page, 'region', 'Toskania');
    await expect(page.locator('#t-kraj')).toHaveText('Włochy');
    await wybierzZListy(page, 'kraj', 'Polska');
    await expect(page.locator('#t-region')).toHaveText('Wybierz');
    await page.click('.otworz[data-lista="region"]');
    await expect(page.locator('#pozycje .pozycja')).toHaveCount(6);
  });

  test('„Dodaj” widać, dopóki nie ma dokładnie tej nazwy; własna pozycja zostaje', async ({ page }) => {
    await noweWino(page);
    await rozwin(page);
    await page.click('.otworz[data-lista="szczep"]');
    await page.fill('#szukaj', 'pinot');
    await expect(page.locator('#dodaj-wlasna')).toHaveText('Dodaj „pinot”');
    expect(await page.locator('#pozycje .pozycja').count()).toBeGreaterThan(2);
    await page.fill('#szukaj', 'PINOT noir');
    await expect(page.locator('#dodaj-wlasna')).toBeHidden();
    await page.fill('#szukaj', 'Zmyślak');
    await page.click('#dodaj-wlasna');
    await page.click('#gotowe');
    await expect(page.locator('#t-szczep')).toHaveText('Zmyślak');
    await otworz(page);
    expect((await stanBazy(page)).magazyny.wlasne).toMatchObject([{ typ: 'szczep', nazwa: 'Zmyślak' }]);
  });

  test('kolor ze szczepu i region z producenta wpisują się dopiero po dotknięciu', async ({ page }) => {
    await dodajWino(page, { nazwa: 'Srebrna Sowa', producent: 'Winnica Pod Lasem', region: 'Dolny Śląsk' });
    await noweWino(page);
    await wybierzZListy(page, 'szczep', 'Merlot');
    const czerwone = page.locator('#kolor .wybor[data-wartosc="czerwone"]');
    await expect(czerwone).toHaveText('czerwone?');
    await expect(czerwone).toHaveAttribute('aria-pressed', 'false');
    await page.fill('#producent', 'winnica pod lasem');
    await expect(page.locator('#przyjmij-region')).toHaveText('Dolny Śląsk?');
    await expect(page.locator('#t-region')).toHaveText('Wybierz');
    await czerwone.click();
    await expect(czerwone).toHaveText('czerwone');
    await expect(czerwone).toHaveAttribute('aria-pressed', 'true');
    await page.click('#przyjmij-region');
    await expect(page.locator('#t-kraj')).toHaveText('Polska');
    await expect(page.locator('#podpowiedz-region')).toBeHidden();
  });

  test('szczepy o różnych kolorach nie dają podpowiedzi', async ({ page }) => {
    await noweWino(page);
    await wybierzZListy(page, 'szczep', ['Merlot', 'Riesling']);
    await expect(page.locator('#kolor-skad')).toBeHidden();
    await expect(page.locator('#kolor .podpowiadany')).toHaveCount(0);
  });
});
