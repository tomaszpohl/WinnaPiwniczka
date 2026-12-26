// Szkic: niezapisany formularz przetrwa zamknięcie aplikacji (specyfikacja, punkt 3).
'use strict';
const {
  test, expect, otworz, otworzPonownie, stanBazy, wina, wino, etykieta, widacObraz, rozwin, wypelnij, noweWino, dodajWino, dodajDoSprobowania, naLiscie, otworzWpis,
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
