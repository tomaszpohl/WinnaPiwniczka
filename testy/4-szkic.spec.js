// Szkic: niezapisany formularz przetrwa zamknięcie aplikacji (specyfikacja, punkt 3).
'use strict';
const {
  test, expect, otworz, otworzPonownie, stanBazy, wina, wino, etykieta, widacObraz, rozwin, wypelnij, noweWino, dodajWino, dodajDoSprobowania, edytujPozycje, dodajZdjecieChce, naLiscie, otworzWpis,
} = require('./pomoc');

const formularz = async (strona) => {
  const stan = await stanBazy(strona, 'winna-piwniczka-szkic');
  return stan && stan.magazyny.szkic.find((r) => r.id === 'formularz');
};
// Szkic zapisuje się chwilę po ostatniej zmianie.
const czekajNaSzkic = (strona, pole, wartosc) => expect.poll(async () => {
  const s = await formularz(strona);
  return s && (pole in s.dane.pola ? s.dane.pola[pole] : s.dane[pole]);
}).toEqual(wartosc);
const czekajNaBrakSzkicu = (strona) => expect.poll(async () => (await formularz(strona)) || null).toBeNull();

test.beforeEach(async ({ page }) => { await otworz(page); });

test('nowe wino wraca ze wszystkimi danymi i zdjęciem, a po zapisie szkic znika', async ({ page, bledy }) => {
  await noweWino(page);
  await wypelnij(page, {
    nazwa: 'Srebrna Sowa', data: '2026-12-20', ocena: 3.5, kupie: false, notatka: 'w połowie', kraj: 'Polska', region: 'Dolny Śląsk', szczepy: ['Riesling'],
    rocznik: '2023', kolor: 'białe', rodzaj: 'wytrawne', cena: '50', profil: 'kwiatowe', zdjecie: await etykieta(page),
  });
  await czekajNaSzkic(page, 'rodzaj', 'wytrawne');
  const nowa = await otworzPonownie(page, bledy);
  await expect(nowa.locator('#ekran-form')).toBeVisible();
  await expect(nowa.locator('#informacja')).toHaveText('Przywrócono niezapisany wpis.');
  await widacObraz(nowa.locator('#foto-podglad'));
  expect(await wina(nowa)).toEqual([]);
  await nowa.click('#zapisz');
  await expect(nowa.locator('#ekran-lista')).toBeVisible();
  const w = await wino(nowa, 'Srebrna Sowa');
  expect(w).toMatchObject({
    data: '2026-12-20', ocena: 3.5, kupie: false, notatka: 'w połowie', kraj: 'Polska', region: 'Dolny Śląsk', szczepy: ['Riesling'],
    rocznik: '2023', kolor: 'białe', rodzaj: 'wytrawne', cena: '50', profil: 'kwiatowe', zdjecieId: w.id,
  });
  expect((await stanBazy(nowa)).magazyny.zdjecia).toHaveLength(1);
  await czekajNaBrakSzkicu(nowa);
  const trzecia = await otworzPonownie(nowa, bledy);
  await expect(trzecia.locator('#ekran-lista')).toBeVisible();
  expect(await wina(trzecia)).toHaveLength(1);
});

test('odrzucony szkic nie wraca', async ({ page, bledy }) => {
  await noweWino(page);
  await page.fill('#nazwa', 'Srebrna Sowa');
  await czekajNaSzkic(page, 'nazwa', 'Srebrna Sowa');
  const nowa = await otworzPonownie(page, bledy);
  await nowa.click('#anuluj');
  await nowa.click('#odrzuc-tak');
  await expect(nowa.locator('#ekran-lista')).toBeVisible();
  await czekajNaBrakSzkicu(nowa);
  const trzecia = await otworzPonownie(nowa, bledy);
  await expect(trzecia.locator('#ekran-lista')).toBeVisible();
});

test('przerwana edycja wraca jako edycja tego samego wpisu', async ({ page, bledy }) => {
  await dodajWino(page, { nazwa: 'Srebrna Sowa', notatka: 'stara', zdjecie: await etykieta(page) });
  const przed = (await stanBazy(page)).magazyny;
  await otworzWpis(page, 'Srebrna Sowa');
  await page.click('#s-edytuj');
  await page.fill('#notatka', 'nowa');
  await czekajNaSzkic(page, 'notatka', 'nowa');
  const nowa = await otworzPonownie(page, bledy);
  await expect(nowa.locator('#tytul-form')).toHaveText('Edycja wpisu');
  await expect(nowa.locator('#notatka')).toHaveValue('nowa');
  await widacObraz(nowa.locator('#foto-podglad'));
  expect((await stanBazy(nowa)).magazyny).toEqual(przed);
  await nowa.click('#zapisz');
  await expect(nowa.locator('#ekran-szczegoly')).toBeVisible();
  expect(await wina(nowa)).toEqual([{ ...przed.wina[0], notatka: 'nowa' }]);
  expect((await stanBazy(nowa)).magazyny.zdjecia).toEqual(przed.zdjecia);
  await nowa.goBack();
  await expect(nowa.locator('#ekran-lista')).toBeVisible();
});

test('przerwane „Spróbowałem”: pozycja znika z listy dopiero po zapisie', async ({ page, bledy }) => {
  await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia');
  await page.click('#chce-lista button:has-text("Spróbowałem")');
  await wypelnij(page, { ocena: 4 });
  await czekajNaSzkic(page, 'ocena', 4);
  const nowa = await otworzPonownie(page, bledy);
  await expect(nowa.locator('#nazwa')).toHaveValue('Szary Zając');
  expect((await stanBazy(nowa)).magazyny.chce).toHaveLength(1);
  await nowa.click('#zapisz');
  await expect(nowa.locator('#s-nazwa')).toHaveText('Szary Zając');
  expect((await stanBazy(nowa)).magazyny.chce).toEqual([]);
});

test('przerwane „Piję ponownie” zapisuje nowy wpis', async ({ page, bledy }) => {
  await dodajWino(page, { nazwa: 'Srebrna Sowa', data: '2026-12-01', zdjecie: await etykieta(page) });
  await otworzWpis(page, 'Srebrna Sowa');
  await page.click('#s-ponownie');
  await wypelnij(page, { ocena: 2 });
  await czekajNaSzkic(page, 'ocena', 2);
  const nowa = await otworzPonownie(page, bledy);
  await widacObraz(nowa.locator('#foto-podglad'));
  await nowa.click('#zapisz');
  await expect(nowa.locator('#ekran-szczegoly')).toBeVisible();
  expect(await wina(nowa)).toHaveLength(2);
  expect((await stanBazy(nowa)).magazyny.zdjecia).toHaveLength(2);
});

test('pusty formularz nie zostawia szkicu', async ({ page, bledy }) => {
  await noweWino(page);
  await rozwin(page);
  await page.fill('#nazwa', 'x');
  await czekajNaSzkic(page, 'nazwa', 'x');
  await page.fill('#nazwa', '');
  await czekajNaBrakSzkicu(page);
  const nowa = await otworzPonownie(page, bledy);
  await expect(nowa.locator('#ekran-lista')).toBeVisible();
  expect(await naLiscie(nowa)).toEqual([]);
});

test.describe('„Chcę spróbować” (Ogólne 46)', () => {
  const rekordy = async (strona) => ((await stanBazy(strona, 'winna-piwniczka-szkic')) || { magazyny: { szkic: [] } }).magazyny.szkic;
  const szkicChce = async (strona) => (await rekordy(strona)).find((r) => r.id === 'chce-formularz');
  const czekajNaNazwe = (strona, nazwa) => expect.poll(async () => ((await szkicChce(strona)) || { dane: {} }).dane.nazwa).toBe(nazwa);
  const otworzDodawanie = async (strona) => { await strona.click('#z-chce'); await strona.click('#chce-dodaj'); };

  test('nazwa, notatka i zdjęcie wracają po zamknięciu, a po zapisie szkic znika', async ({ page, bledy }) => {
    await otworzDodawanie(page);
    await page.fill('#chce-nazwa', 'Szary Zając');
    await page.fill('#chce-notatka', 'z polecenia');
    await dodajZdjecieChce(page, await etykieta(page));
    await expect.poll(async () => (await rekordy(page)).some((r) => r.id === 'chce-zdjecie' && r.dane.zdjecie)).toBe(true);
    const nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#ekran-chce-dodaj')).toBeVisible();
    await expect(nowa.locator('#chce-informacja')).toHaveText('Przywrócono niezapisaną pozycję.');
    await expect(nowa.locator('#chce-nazwa')).toHaveValue('Szary Zając');
    await expect(nowa.locator('#chce-notatka')).toHaveValue('z polecenia');
    await widacObraz(nowa.locator('#chce-foto-podglad'));
    await nowa.click('#chce-zapisz');
    await widacObraz(nowa.getByAltText('Etykieta Szary Zając'));
    const { chce, zdjecia } = (await stanBazy(nowa)).magazyny;
    expect(chce).toHaveLength(1);
    expect(zdjecia.map((z) => z.id)).toEqual([chce[0].id]);
    await expect.poll(() => rekordy(nowa)).toEqual([]);
    const trzecia = await otworzPonownie(nowa, bledy);
    await expect(trzecia.locator('#ekran-lista')).toBeVisible();
  });

  for (const [nazwa, przycisk] of [['aparat', '#chce-foto-przycisk'], ['galeria', '#chce-foto-galeria']]) {
    test(`${nazwa}: wpisana nazwa i notatka są zapisane, zanim się otworzy`, async ({ page, bledy }) => {
      await otworzDodawanie(page);
      await page.fill('#chce-nazwa', 'Szary Zając');
      await page.fill('#chce-notatka', 'z polecenia');
      await Promise.all([page.waitForEvent('filechooser'), page.click(przycisk)]);
      await czekajNaNazwe(page, 'Szary Zając');
      const nowa = await otworzPonownie(page, bledy);
      await expect(nowa.locator('#chce-nazwa')).toHaveValue('Szary Zając');
      await expect(nowa.locator('#chce-notatka')).toHaveValue('z polecenia');
    });
  }

  test('odrzucony szkic nie wraca', async ({ page, bledy }) => {
    await otworzDodawanie(page);
    await page.fill('#chce-nazwa', 'Szary Zając');
    await czekajNaNazwe(page, 'Szary Zając');
    await page.click('#chce-anuluj');
    await page.click('#odrzuc-tak');
    await expect.poll(() => rekordy(page)).toEqual([]);
    const nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#ekran-lista')).toBeVisible();
  });

  test('pozycja zapisana tuż przed zamknięciem aplikacji nie wraca jako szkic', async ({ page, bledy }) => {
    await dodajDoSprobowania(page, 'Szary Zając');
    const { id } = (await stanBazy(page)).magazyny.chce[0];
    await page.evaluate((numer) => Szkic.chce.zapisz({ id: numer, nazwa: 'Szary Zając', notatka: '' }, null), id);
    const nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#ekran-lista')).toBeVisible();
    await expect.poll(() => rekordy(nowa)).toEqual([]);
    expect((await stanBazy(nowa)).magazyny.chce).toHaveLength(1);
  });

  test('szkic wina i szkic pozycji nie kasują się i nie mylą', async ({ page, bledy }) => {
    await noweWino(page);
    await wypelnij(page, { nazwa: 'Srebrna Sowa', ocena: 4 });
    await czekajNaSzkic(page, 'nazwa', 'Srebrna Sowa');
    await page.evaluate(() => Szkic.chce.zapisz({ id: 'inny', nazwa: 'Szary Zając', notatka: 'z polecenia' }, null));
    // Najpierw wraca wino. Jego zapis zostawia szkic pozycji.
    const nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#nazwa')).toHaveValue('Srebrna Sowa');
    await nowa.click('#zapisz');
    await expect(nowa.locator('#ekran-lista')).toBeVisible();
    await expect.poll(async () => (await rekordy(nowa)).map((r) => r.id).sort()).toEqual(['chce-formularz', 'chce-zdjecie']);
    const trzecia = await otworzPonownie(nowa, bledy);
    await expect(trzecia.locator('#chce-nazwa')).toHaveValue('Szary Zając');
    // I odwrotnie: odrzucenie pozycji zostawia szkic wina.
    await trzecia.evaluate(() => Szkic.zapisz({ id: 'wino', pola: {} }, null));
    await trzecia.click('#chce-anuluj');
    await trzecia.click('#odrzuc-tak');
    await expect.poll(async () => (await rekordy(trzecia)).map((r) => r.id).sort()).toEqual(['formularz', 'zdjecie']);
  });

  test('przerwane „Spróbowałem” wraca ze zdjęciem', async ({ page, bledy }) => {
    await dodajDoSprobowania(page, 'Szary Zając', '', await etykieta(page));
    await page.click('#chce-lista button:has-text("Spróbowałem")');
    await wypelnij(page, { ocena: 4 });
    await czekajNaSzkic(page, 'ocena', 4);
    const nowa = await otworzPonownie(page, bledy);
    await widacObraz(nowa.locator('#foto-podglad'));
    await expect(nowa.locator('#informacja')).toContainText('Nazwa, notatka i zdjęcie przeniesione z listy.');
    await nowa.click('#zapisz');
    await expect(nowa.locator('#s-nazwa')).toHaveText('Szary Zając');
    const { wina: w, zdjecia, chce } = (await stanBazy(nowa)).magazyny;
    expect(chce).toEqual([]);
    expect(zdjecia.map((z) => z.id)).toEqual([w[0].id]);
  });
});

test.describe('szkic edycji pozycji (Ogólne 48)', () => {
  const rekordy = async (strona) => { const s = await stanBazy(strona, 'winna-piwniczka-szkic'); return s ? s.magazyny.szkic : []; };
  const szkicChce = async (strona) => ((await rekordy(strona)).find((r) => r.id === 'chce-formularz') || { dane: {} }).dane;

  test('przerwana edycja wraca jako edycja, zapisana pozycja jest nietknięta, a zapis jej nie dubluje', async ({ page, bledy }) => {
    await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia', await etykieta(page, '#23395b'));
    const przed = (await stanBazy(page)).magazyny;
    await edytujPozycje(page, 'Szary Zając');
    await page.fill('#chce-nazwa', 'Szary Zając 2020');
    await dodajZdjecieChce(page, await etykieta(page, '#7a2036'));
    await expect.poll(async () => (await rekordy(page)).some((r) => r.id === 'chce-zdjecie' && r.dane.zdjecie)).toBe(true);
    const nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#tytul-chce')).toHaveText('Edycja');
    await expect(nowa.locator('#chce-informacja')).toHaveText('Przywrócono niezapisane zmiany.');
    await expect(nowa.locator('#chce-nazwa')).toHaveValue('Szary Zając 2020');
    await expect(nowa.locator('#chce-usun')).toBeVisible();
    await widacObraz(nowa.locator('#chce-foto-podglad'));
    expect((await stanBazy(nowa)).magazyny).toEqual(przed);
    await nowa.click('#chce-zapisz');
    await expect(nowa.locator('#chce-lista li b')).toHaveText(['Szary Zając 2020']);
    const po = (await stanBazy(nowa)).magazyny;
    expect(po.chce.map((p) => [p.id, p.utworzono])).toEqual(przed.chce.map((p) => [p.id, p.utworzono]));
    expect(po.zdjecia.map((z) => z.id)).toEqual([przed.chce[0].id]);
    expect(po.zdjecia).not.toEqual(przed.zdjecia);
    await expect.poll(() => rekordy(nowa)).toEqual([]);
  });

  test('po powrocie z zamkniętego aparatu bez zmian „Anuluj” nie pyta', async ({ page, bledy }) => {
    await dodajDoSprobowania(page, 'Szary Zając', '', await etykieta(page));
    await edytujPozycje(page, 'Szary Zając');
    await Promise.all([page.waitForEvent('filechooser'), page.click('#chce-foto-przycisk')]);
    await expect.poll(async () => (await szkicChce(page)).edycja).toBe(true);
    const nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#tytul-chce')).toHaveText('Edycja');
    await widacObraz(nowa.locator('#chce-foto-podglad'));
    await nowa.click('#chce-anuluj');
    await expect(nowa.locator('#ekran-lista')).toBeVisible();
    await expect.poll(() => rekordy(nowa)).toEqual([]);
  });

  for (const [opis, przygotuj] of [
    ['już zapisanej', async (strona) => { await strona.fill('#chce-notatka', 'zapisana'); await strona.click('#chce-zapisz'); }],
    ['usuniętej', async (strona) => { await strona.click('#chce-usun'); await strona.click('#chce-usun-tak'); }],
  ]) {
    test(`szkic pozycji ${opis} tuż przed zamknięciem nie wraca`, async ({ page, bledy }) => {
      await dodajDoSprobowania(page, 'Szary Zając');
      await edytujPozycje(page, 'Szary Zając');
      await page.fill('#chce-nazwa', 'w trakcie');
      await expect.poll(async () => (await szkicChce(page)).nazwa).toBe('w trakcie');
      const szkic = await szkicChce(page);
      await przygotuj(page);
      await expect(page.locator('#ekran-lista')).toBeVisible();
      await page.evaluate((s) => Szkic.chce.zapisz(s, null), szkic);  // zamknięcie wyprzedziło usunięcie szkicu
      const przed = (await stanBazy(page)).magazyny;
      const nowa = await otworzPonownie(page, bledy);
      await expect(nowa.locator('#ekran-lista')).toBeVisible();
      await expect.poll(() => rekordy(nowa)).toEqual([]);
      expect((await stanBazy(nowa)).magazyny).toEqual(przed);
    });
  }
});
