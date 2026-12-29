// Pełny zestaw pól w „Chcę spróbować” i „W domu” (Ogólne 61, od v2.4).
'use strict';
const {
  test, expect, otworz, otworzPonownie, stanBazy, wino, wina, wstawStareDane, etykieta, ustawOcene, dodajWino, otworzWpis, polaSzczegolow, edytujPozycje, edytujButelke, otwieram,
  butelka, butelki, dodajZdjecieChce, bezOsieroconychZdjec, wybierzWFormularzu, wypelnijPola, zapiszKopie, wczytajKopie, daneTestowe,
  otworzWlasna, poprawWlasna, usunWlasna, poNumerze,
} = require('./pomoc');

const PELNE = { producent: 'Winnica Pod Lisem', kraj: 'Polska', region: 'Lubuskie', szczepy: ['Regent', 'Rondo'], kolor: 'czerwone', rodzaj: 'wytrawne', profil: 'wiśnia i śliwka' };
const ZAKUP = { rocznik: '2022', cena: '64,50', miejsce: 'Sklep Zielona Beczka' };
const PUSTE = { producent: '', kraj: '', region: '', szczepy: [], kolor: '', rodzaj: '', profil: '' };
const Z_WPISU = { producent: 'Winnica Pod Lasem', kraj: 'Polska', region: 'Dolny Śląsk', szczepy: ['Riesling', 'Zmyślak'], kolor: 'białe', rodzaj: 'półwytrawne', profil: '' };
const ISO = '2026-12-26T11:00:00.000Z';

const magazyny = async (s) => (await stanBazy(s)).magazyny;
const pozycja = async (s, nazwa) => (await magazyny(s)).chce.find((p) => p.nazwa === nazwa);
const komunikat = (s) => s.locator('#komunikat');
const lista = (s) => expect(s.locator('#ekran-lista')).toBeVisible();
const krok = (s) => s.evaluate(() => history.state.e);
const szkic = async (s, id) => { const b = await stanBazy(s, 'winna-piwniczka-szkic'); const r = b && b.magazyny.szkic.find((x) => x.id === id); return r ? r.dane : null; };
const stare = async (s, plik = 'baza-v2.3.json') => { const z = await wstawStareDane(s, plik); await otworz(s); return z.bazy['winna-piwniczka'].magazyny; };
const zapiszWpis = async (s) => { await ustawOcene(s, 4); await s.click('#zapisz'); await expect(s.locator('#ekran-szczegoly')).toBeVisible(); };
// Najbliższy zapis w tym magazynie przerywa całą transakcję.
const zepsuj = (s, magazyn) => s.evaluate((m) => {
  let przerwana = null;
  for (const co of ['put', 'delete']) {
    const oryginal = IDBObjectStore.prototype[co];
    IDBObjectStore.prototype[co] = function (...a) {
      if (!przerwana && co === 'put' && this.name === m) { przerwana = this.transaction; przerwana.abort(); }
      return this.transaction === przerwana ? null : oryginal.apply(this, a);
    };
  }
}, magazyn);

async function nowaPozycja(s, nazwa, w = {}) {
  await s.click('#z-chce');
  await s.click('#chce-dodaj');
  await s.fill('#chce-nazwa', nazwa);
  if (Object.keys(w).length) await wypelnijPola(s, 'chce-', w);
  if (w.notatka) await s.fill('#chce-notatka', w.notatka);
  if (w.zdjecie) await dodajZdjecieChce(s, w.zdjecie);
  await s.click('#chce-zapisz');
  await lista(s);
}
async function nowaButelka(s, nazwa, w = {}) {
  await s.click('#z-dom');
  await s.click('#dom-dodaj');
  await s.fill('#but-nazwa', nazwa);
  if (w.sztuk) await s.fill('#but-sztuk', w.sztuk);
  if (Object.keys(w).length) await wypelnijPola(s, 'but-', w);
  await s.click('#but-zapisz');
}

const FORMULARZE = {
  wino: { p: '', ekran: '#ekran-form', krok: 'form', szkic: 'formularz', otworz: (s) => s.click('#dodaj'), zdjecie: '#foto' },
  'Chcę spróbować': { p: 'chce-', ekran: '#ekran-chce-dodaj', krok: 'chce-dodaj', szkic: 'chce-formularz', otworz: async (s) => { await s.click('#z-chce'); await s.click('#chce-dodaj'); }, zdjecie: '#chce-foto' },
  butelka: { p: 'but-', ekran: '#ekran-butelka', krok: 'butelka', szkic: 'dom-formularz', otworz: async (s) => { await s.click('#z-dom'); await s.click('#dom-dodaj'); }, zdjecie: '#but-foto' },
};

test.afterEach(async ({ page }) => { if (!page.isClosed()) await bezOsieroconychZdjec(page); });

test.describe('zapis', () => {
  test.beforeEach(async ({ page }) => { await otworz(page); });

  test('sama nazwa wystarcza w obu miejscach, a pusta liczba sztuk znaczy 1', async ({ page }) => {
    await nowaPozycja(page, 'Cicha Dolina');
    expect(await pozycja(page, 'Cicha Dolina')).toEqual({ id: expect.any(String), utworzono: ISO, nazwa: 'Cicha Dolina', notatka: '', ...PUSTE, rocznik: '', cena: '', miejsce: '' });
    await page.click('#z-dom');
    await page.click('#dom-dodaj');
    await expect(page.locator('#but-sztuk')).toHaveValue('1');
    await expect(page.locator('#but-szczegoly')).toBeHidden();
    for (const p of ['rocznik', 'cena', 'miejsce']) await expect(page.locator('#but-' + p)).toBeVisible();  // 61.4
    await page.fill('#but-nazwa', 'Cicha Dolina');
    await page.fill('#but-sztuk', '');
    await page.click('#but-zapisz');
    await lista(page);
    expect(await butelka(page, 'Cicha Dolina')).toMatchObject({ sztuk: 1, ...PUSTE });
    // Puste pole przy jednej sztuce to nie zmiana.
    const przed = await stanBazy(page);
    await edytujButelke(page, 'Cicha Dolina');
    await page.fill('#but-sztuk', '');
    await page.click('#but-zapisz');
    await lista(page);
    expect(await stanBazy(page)).toEqual(przed);
    await edytujButelke(page, 'Cicha Dolina');
    await page.fill('#but-sztuk', '');
    await page.click('#but-wiecej');
    await expect(page.locator('#but-sztuk')).toHaveValue('2');
  });

  test('wszystkie pola zapisują się w obu miejscach; edycja pokazuje je od razu, a zapis bez zmian niczego nie zapisuje', async ({ page }) => {
    await nowaPozycja(page, 'Wzgórze Lisa', { ...PELNE, ...ZAKUP, notatka: 'z polecenia' });
    expect(await pozycja(page, 'Wzgórze Lisa')).toMatchObject({ ...PELNE, ...ZAKUP, notatka: 'z polecenia' });
    await nowaButelka(page, 'Wzgórze Lisa', { ...PELNE, ...ZAKUP, sztuk: '3' });
    await lista(page);
    expect(await butelka(page, 'Wzgórze Lisa')).toMatchObject({ ...PELNE, ...ZAKUP, sztuk: 3 });
    const przed = await stanBazy(page);
    for (const [p, otworzEdycje] of [['chce-', async () => { await page.click('#z-chce'); await edytujPozycje(page, 'Wzgórze Lisa'); }], ['but-', async () => { await page.click('#z-dom'); await edytujButelke(page, 'Wzgórze Lisa'); }]]) {
      await otworzEdycje();
      await expect(page.locator(`#${p}szczegoly`)).toBeVisible();
      await expect(page.locator(`#${p}producent`)).toHaveValue(PELNE.producent);
      await expect(page.locator(`#${p}t-kraj`)).toHaveText('Polska');
      await expect(page.locator(`#${p}t-region`)).toHaveText('Lubuskie');
      await expect(page.locator(`#${p}t-szczep`)).toHaveText('Regent, Rondo');
      await expect(page.locator(`#${p}kolor [aria-pressed="true"]`)).toHaveText('czerwone');
      await page.click(`#${p}zapisz`);
      await lista(page);
    }
    expect(await stanBazy(page)).toEqual(przed);
    // Wyczyszczone pola zapisują się jako puste.
    await edytujButelke(page, 'Wzgórze Lisa');
    await page.fill('#but-producent', '');
    await page.click('#but-kolor [aria-pressed="true"]');
    await wybierzWFormularzu(page, 'but-', 'szczep', ['Regent', 'Rondo']);
    await wybierzWFormularzu(page, 'but-', 'kraj', 'Portugalia');
    await expect(page.locator('#but-t-region')).toHaveText('Wybierz');
    await page.click('#but-zapisz');
    await lista(page);
    expect(await butelka(page, 'Wzgórze Lisa')).toMatchObject({ producent: '', kolor: '', szczepy: [], kraj: 'Portugalia', region: '', rodzaj: 'wytrawne', profil: PELNE.profil });
  });
});

test.describe('dane przechodzą dalej', () => {
  test.beforeEach(async ({ page }) => { await otworz(page); });

  test('„Kupiłem”, a potem „Otwieram”: wszystkie pola trafiają do butelki i do wpisu', async ({ page }) => {
    await nowaPozycja(page, 'Wzgórze Lisa', { ...PELNE, ...ZAKUP, notatka: 'z polecenia', zdjecie: await etykieta(page) });
    await page.getByRole('button', { name: 'Kupiłem: Wzgórze Lisa' }).click();
    await expect(page.locator('#but-szczegoly')).toBeVisible();  // 61.11: coś się przeniosło
    await page.click('#but-zapisz');
    await lista(page);
    expect(await butelka(page, 'Wzgórze Lisa')).toMatchObject({ ...PELNE, ...ZAKUP, notatka: 'z polecenia', sztuk: 1 });
    expect((await magazyny(page)).chce).toEqual([]);
    await otwieram(page, 'Wzgórze Lisa');
    await expect(page.locator('#szczegoly')).toBeHidden();  // 61.13
    await zapiszWpis(page);
    expect(await wino(page, 'Wzgórze Lisa')).toMatchObject({ ...PELNE, ...ZAKUP, notatka: 'z polecenia', kupie: null });
    expect(await butelki(page)).toEqual([]);
  });

  test('„Spróbowałem”: wszystkie pola trafiają do wpisu, formularz jest zwinięty; po „Anuluj” nic się nie zmienia', async ({ page }) => {
    await nowaPozycja(page, 'Wzgórze Lisa', { ...PELNE, ...ZAKUP, notatka: 'z polecenia' });
    const przed = await stanBazy(page);
    await page.getByRole('button', { name: 'Spróbowałem: Wzgórze Lisa' }).click();
    await expect(page.locator('#szczegoly')).toBeHidden();
    await expect(page.locator('#informacja')).toHaveText('Dane przeniesione z listy. Po zapisaniu wino zniknie z „Chcę spróbować”. Po „Anuluj” zostanie na liście.');
    await page.click('#anuluj');
    expect(await stanBazy(page)).toEqual(przed);
    await page.getByRole('button', { name: 'Spróbowałem: Wzgórze Lisa' }).click();
    await zapiszWpis(page);
    expect(await wino(page, 'Wzgórze Lisa')).toMatchObject({ ...PELNE, ...ZAKUP, notatka: 'z polecenia' });
  });

  test('„Kupiłem” bez danych szczegółowych: formularz jest zwinięty, a rocznik, cena i miejsce widać', async ({ page }) => {
    await nowaPozycja(page, 'Cicha Dolina', ZAKUP);
    await page.getByRole('button', { name: 'Kupiłem: Cicha Dolina' }).click();
    await expect(page.locator('#but-szczegoly')).toBeHidden();
    for (const [p, v] of Object.entries(ZAKUP)) await expect(page.locator('#but-' + p)).toHaveValue(v);
  });

  test('„Mam w domu” kopiuje dane wpisu; „Otwieram” bierze je z butelki, także puste, a nie z poprawionego wpisu', async ({ page }) => {
    await dodajWino(page, { nazwa: 'Srebrna Sowa', ...PELNE, ...ZAKUP, notatka: 'stara', zdjecie: await etykieta(page) });
    await otworzWpis(page, 'Srebrna Sowa');
    await page.click('#s-dom');
    await expect(page.locator('#but-szczegoly')).toBeVisible();
    await expect(page.locator('#but-informacja')).toHaveText('Dane i zdjęcie przeniesione z wcześniejszego wpisu. Tamten wpis się nie zmieni.');
    for (const p of ['cena', 'miejsce', 'notatka', 'profil']) await expect(page.locator('#but-' + p)).toHaveValue('');
    await page.fill('#but-producent', '');
    await page.click('#but-zapisz');
    await lista(page);
    expect(await butelka(page, 'Srebrna Sowa')).toMatchObject({ ...PELNE, profil: '', producent: '', rocznik: '2022', cena: '' });
    await page.click('#z-wina');
    await otworzWpis(page, 'Srebrna Sowa');
    await page.click('#s-edytuj');
    await page.fill('#producent', 'Poprawiony');
    await page.click('#kolor .wybor[data-wartosc="białe"]');
    await page.click('#zapisz');
    await page.click('#s-do-listy');
    await page.click('#z-dom');
    await otwieram(page, 'Srebrna Sowa');
    await expect(page.locator('#informacja')).not.toContainText('wcześniejszy wpis');
    await zapiszWpis(page);
    const nowy = (await wina(page)).find((w) => w.producent !== 'Poprawiony');
    expect(nowy).toMatchObject({ ...PELNE, producent: '', profil: '', rocznik: '2022' });
  });
});

test.describe('butelka sprzed v2.4 (61.17)', () => {
  test('formularz pokazuje dane z wpisu; zapis bez zmian nic nie zapisuje, a zmiana sztuk zostawia komplet w butelce', async ({ page }) => {
    await stare(page);
    const przed = await stanBazy(page);
    const stara = await butelka(page, 'Srebrna Sowa');
    expect(stara).not.toHaveProperty('producent');
    await page.click('#z-dom');
    await edytujButelke(page, 'Srebrna Sowa');
    await expect(page.locator('#but-informacja')).toHaveText('Producent, kraj, region, szczepy, kolor i rodzaj są z wcześniejszego wpisu. Po „Zapisz” zostaną w butelce.');
    await expect(page.locator('#but-producent')).toHaveValue('Winnica Pod Lasem');
    await page.click('#but-anuluj');  // dane z wpisu to nie zmiana, więc bez pytania
    await lista(page);
    await edytujButelke(page, 'Srebrna Sowa');
    await page.click('#but-zapisz');
    await lista(page);
    expect(await stanBazy(page)).toEqual(przed);

    await edytujButelke(page, 'Srebrna Sowa');
    await page.click('#but-wiecej');
    await page.click('#but-zapisz');
    await lista(page);
    expect(await butelka(page, 'Srebrna Sowa')).toEqual({ ...stara, ...Z_WPISU, sztuk: stara.sztuk + 1, zmieniono: ISO });
    await edytujButelke(page, 'Srebrna Sowa');
    await expect(page.locator('#but-informacja')).toBeHidden();
    await page.click('#but-anuluj');
    await otwieram(page, 'Srebrna Sowa');
    await zapiszWpis(page);
    expect((await wina(page)).find((w) => w.data === '2026-12-26')).toMatchObject(Z_WPISU);
  });

  test('bez zmian w butelce „Otwieram” nadal bierze dane z wpisu i nie dopisuje ich do butelki', async ({ page }) => {
    await stare(page);
    const stara = await butelka(page, 'Srebrna Sowa');
    await page.click('#z-dom');
    await otwieram(page, 'Srebrna Sowa');
    await expect(page.locator('#informacja')).toContainText('Resztę danych wina uzupełnił wcześniejszy wpis.');
    await zapiszWpis(page);
    expect((await wina(page)).find((w) => w.data === '2026-12-26')).toMatchObject(Z_WPISU);
    expect(await butelka(page, 'Srebrna Sowa')).toEqual({ ...stara, sztuk: 1 });
  });

  test('gdy wpis usunięto albo ma inną nazwę, pola są puste i bez zdania o wpisie', async ({ page }) => {
    for (const zmiana of ['usunięty', 'inna nazwa']) {
      const z = JSON.parse(daneTestowe('baza-v2.3.json'));
      const m = z.bazy['winna-piwniczka'].magazyny;
      const w = m.wina.find((x) => x.nazwa === 'Srebrna Sowa');
      if (zmiana === 'usunięty') { m.wina = m.wina.filter((x) => x !== w); m.zdjecia = m.zdjecia.filter((x) => x.id !== w.id); } else w.nazwa = 'Inne Wino';
      await page.goto('about:blank');
      await otworz(page);
      await page.evaluate(() => new Promise((ok) => { Baza.wina(); const p = indexedDB.deleteDatabase('winna-piwniczka'); p.onsuccess = ok; p.onblocked = ok; }));
      await wstawStareDane(page, z);
      await otworz(page);
      await page.click('#z-dom');
      await edytujButelke(page, 'Srebrna Sowa');
      await expect(page.locator('#but-informacja'), zmiana).toBeHidden();
      await expect(page.locator('#but-producent'), zmiana).toHaveValue('');
      await page.fill('#but-cena', '9');
      await page.click('#but-zapisz');
      await lista(page);
      expect(await butelka(page, 'Srebrna Sowa'), zmiana).toMatchObject({ ...PUSTE, cena: '9' });
    }
  });
});

test.describe('„Zwiększ” i łączenie (61.19)', () => {
  test('kraj i region idą parą, reszta pól osobno', async ({ page }) => {
    await otworz(page);
    const wynik = await page.evaluate(() => {
      const b = (kraj, region) => ({ ...wezPola({}), nazwa: 'A', kraj, region });
      const para = (s, n) => { const r = uzupelnijButelke(b(...s), b(...n), null); return `${r.kraj}/${r.region}`; };
      return [
        para(['', ''], ['Portugalia', 'Douro']), para(['', ''], ['Portugalia', '']), para(['', ''], ['', 'Zmyślony']),
        para(['Portugalia', ''], ['portugalia', 'Douro']), para(['Polska', ''], ['Portugalia', 'Douro']), para(['Polska', ''], ['', 'Zmyślony']),
        para(['', 'Zmyślony'], ['Polska', 'zmyslony']), para(['', 'Zmyślony'], ['Portugalia', 'Douro']), para(['', 'Zmyślony'], ['Polska', '']),
        para(['Polska', 'Lubuskie'], ['Portugalia', 'Douro']), para(['Polska', 'Lubuskie'], ['', '']),
      ];
    });
    expect(wynik).toEqual([
      'Portugalia/Douro', 'Portugalia/', '/Zmyślony', 'Portugalia/Douro', 'Polska/', 'Polska/', 'Polska/Zmyślony', '/Zmyślony', '/Zmyślony', 'Polska/Lubuskie', 'Polska/Lubuskie',
    ]);
  });

  test('puste pola się uzupełniają, wypełnione zostają', async ({ page }) => {
    await otworz(page);
    await nowaButelka(page, 'Wzgórze Lisa', { kraj: 'Polska', kolor: 'białe' });
    await nowaButelka(page, 'Wzgórze Lisa', { producent: 'Quinta Zmyślona', kraj: 'Portugalia', region: 'Douro', szczepy: ['Regent', 'Rondo'], kolor: 'czerwone', profil: 'śliwka' });
    await expect(page.locator('#okno-stoi')).toContainText('Zapisane dane się nie zmienią. Nowe uzupełnią tylko puste pola.');
    await page.click('#stoi-zwieksz');
    await lista(page);
    expect(await butelka(page, 'Wzgórze Lisa')).toMatchObject({ sztuk: 2, producent: 'Quinta Zmyślona', kraj: 'Polska', region: '', szczepy: ['Regent', 'Rondo'], kolor: 'białe', rodzaj: '', profil: 'śliwka' });
  });

  test('butelka sprzed v2.4 najpierw dostaje dane ze swojego wpisu; przerwany zapis nic nie zmienia', async ({ page }) => {
    await stare(page);
    const stara = await butelka(page, 'Srebrna Sowa');
    await nowaButelka(page, 'Srebrna Sowa', { rocznik: '2023', producent: 'Inny', kraj: 'Portugalia', region: 'Douro', profil: 'miód' });
    const przed = await stanBazy(page);
    await zepsuj(page, 'zdjecia');
    await page.click('#stoi-zwieksz');
    await expect(page.locator('#stoi-blad')).toBeVisible();
    expect(await stanBazy(page)).toEqual(przed);
    await page.click('#stoi-zwieksz');
    await lista(page);
    expect(await butelka(page, 'Srebrna Sowa')).toMatchObject({ id: stara.id, wpisId: stara.wpisId, sztuk: stara.sztuk + 1, ...Z_WPISU, profil: 'miód' });
  });

  test('łączenie przy edycji: edytowana znika, a jej dane uzupełniają pierwszą', async ({ page }) => {
    await otworz(page);
    await nowaButelka(page, 'Wzgórze Lisa');
    await nowaButelka(page, 'Wzgórze Lisaa', { ...PELNE, sztuk: '2' });
    await edytujButelke(page, 'Wzgórze Lisaa');
    await page.fill('#but-nazwa', 'Wzgórze Lisa');
    await page.click('#but-zapisz');
    await page.click('#stoi-zwieksz');
    await lista(page);
    expect(await butelki(page)).toHaveLength(1);
    expect(await butelka(page, 'Wzgórze Lisa')).toMatchObject({ ...PELNE, sztuk: 3 });
  });
});

for (const [nazwa, f] of Object.entries(FORMULARZE)) {
  const id = (p) => `#${f.p}${p}`;
  const otworzListe = (s, typ) => s.locator(`${f.ekran} .otworz[data-lista="${typ}"]`).click();

  test.describe('listy i opis: ' + nazwa, () => {
    test.beforeEach(async ({ page }) => { await otworz(page); });

    test('„wstecz” z listy wraca do formularza, a potem pyta o odrzucenie; „naprzód” nie otwiera listy', async ({ page }) => {
      await f.otworz(page);
      await page.fill(id('nazwa'), 'Cicha Dolina');
      await page.click(id('wiecej-pol'));
      await otworzListe(page, 'region');
      await page.goBack();
      await expect(page.locator(f.ekran)).toBeVisible();
      await expect(page.locator(id('nazwa'))).toHaveValue('Cicha Dolina');
      expect(await krok(page)).toBe(f.krok);
      await page.evaluate(() => history.forward());
      await page.waitForTimeout(300);
      await expect(page.locator(f.ekran)).toBeVisible();
      await expect(page.locator('#odrzuc')).toBeHidden();
      expect(await krok(page)).toBe(f.krok);

      await wybierzWFormularzu(page, f.p, 'region', 'Douro');
      await expect(page.locator(id('t-kraj'))).toHaveText('Portugalia');
      expect(await krok(page)).toBe(f.krok);
      await page.goBack();
      await expect(page.locator('#odrzuc')).toBeVisible();
      await page.click('#odrzuc-nie');
      await expect(page.locator(id('t-region'))).toHaveText('Douro');
      await page.goBack();
      await page.click('#odrzuc-tak');
      await lista(page);
      expect(await krok(page)).toBe('lista');
      await expect.poll(() => szkic(page, f.szkic)).toBeNull();
    });

    test('dwa razy „wstecz” z listy: formularz zostaje i pyta', async ({ page }) => {
      await f.otworz(page);
      await page.fill(id('nazwa'), 'Cicha Dolina');
      await page.click(id('wiecej-pol'));
      await otworzListe(page, 'kraj');
      await page.evaluate(() => history.go(-2));
      await expect(page.locator('#odrzuc')).toBeVisible();
      await page.click('#odrzuc-nie');
      await expect(page.locator(id('nazwa'))).toHaveValue('Cicha Dolina');
      expect(await krok(page)).toBe(f.krok);
    });

    test('podpowiedzi: kolor ze szczepu i region producenta; własna pozycja od razu wybrana', async ({ page }) => {
      await dodajWino(page, { nazwa: 'Srebrna Sowa', producent: 'Winnica Pod Lisem', kraj: 'Polska', region: 'Lubuskie' });
      await f.otworz(page);
      await page.click(id('wiecej-pol'));
      await page.fill(id('producent'), 'winnica pod lisem');
      await page.click(id('przyjmij-region'));
      await expect(page.locator(id('t-region'))).toHaveText('Lubuskie');
      await expect(page.locator(id('t-kraj'))).toHaveText('Polska');
      await wybierzWFormularzu(page, f.p, 'szczep', 'Regent');
      await expect(page.locator(id('kolor') + ' .podpowiadany')).toHaveText('czerwone?');
      await page.click(id('kolor') + ' .podpowiadany');
      await expect(page.locator(id('kolor') + ' [aria-pressed="true"]')).toHaveText('czerwone');
      await otworzListe(page, 'szczep');
      await page.fill('#szukaj', 'Bursztynek');
      await page.click('#dodaj-wlasna');
      await page.click('#gotowe');
      await expect(page.locator(id('t-szczep'))).toHaveText('Regent, Bursztynek');
    });

    test('„Wklej opis” wypełnia ten formularz i rozwija szczegóły; „wstecz” zamyka tylko okno', async ({ page }) => {
      await f.otworz(page);
      await expect(page.locator(id('z-opisu'))).toBeHidden();
      await page.locator(f.zdjecie).setInputFiles(await etykieta(page));
      await page.click(id('wklej-opis'));
      await expect(page.locator('#okno-opisu')).toBeVisible();
      await page.goBack();
      await expect(page.locator('#okno-opisu')).toBeHidden();
      await expect(page.locator(f.ekran)).toBeVisible();
      await page.click(id('wklej-opis'));
      await expect(page.locator('#okno-opisu')).toBeVisible();
      await page.fill('#opis-tekst', 'To Modra Łódka – portugalskie czerwone wino wytrawne z regionu Douro ze szczepu trincadeira.');
      await page.click('#opis-rozpoznaj');
      // „Zmień” otwiera listę nad oknem i do niego wraca.
      await page.getByRole('button', { name: 'Zmień: Szczep Trincadeira' }).click();
      await page.goBack();
      await expect(page.locator('#okno-opisu')).toBeVisible();
      await page.click('#opis-uzupelnij');
      await expect(page.locator(id('szczegoly'))).toBeVisible();
      await expect(page.locator(id('t-kraj'))).toHaveText('Portugalia');
      await expect(page.locator(id('t-region'))).toHaveText('Douro');
      await expect(page.locator(id('t-szczep'))).toHaveText('Trincadeira');
      await expect(page.locator(id('kolor') + ' [aria-pressed="true"]')).toHaveText('czerwone');
      await expect(page.locator(id('rocznik-sprawdz'))).toBeVisible();
      await page.fill(id('rocznik'), '2020');
      await expect(page.locator(id('rocznik-sprawdz'))).toBeHidden();
      expect(await krok(page)).toBe(f.krok);
      await wybierzWFormularzu(page, f.p, 'szczep', 'Trincadeira');  // drugie dotknięcie czyści
      // Dwa kroki naraz: z listy nad oknem prosto do formularza.
      await page.click(id('wklej-opis'));
      await expect(page.locator('#okno-opisu')).toBeVisible();
      await page.fill('#opis-tekst', 'To Biała Łódka – białe wino ze szczepu Riesling.');
      await page.click('#opis-rozpoznaj');
      await page.getByRole('button', { name: 'Zmień: Szczep Riesling' }).click();
      await expect(page.locator('#ekran-wybor')).toBeVisible();
      await page.evaluate(() => history.go(-2));
      await expect(page.locator(f.ekran)).toBeVisible();
      await expect(page.locator('#okno-opisu')).toBeHidden();
      expect(await krok(page)).toBe(f.krok);
    });

    test('„Szukaj po zdjęciu” udostępnia zdjęcie z tego formularza', async ({ page }) => {
      await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async (d) => { window.udostepniono = d.files[0].size; }; });
      await f.otworz(page);
      await page.locator(f.zdjecie).setInputFiles(await etykieta(page));
      await page.click(f.p ? id('lens') : '#form-lens');
      await expect.poll(() => page.evaluate(() => window.udostepniono > 0)).toBe(true);
      await expect.poll(async () => Boolean(await szkic(page, f.szkic))).toBe(true);
    });

    test('szkic pamięta wszystkie pola, także gdy telefon zamknie aplikację na liście', async ({ page, bledy }) => {
      await f.otworz(page);
      await page.fill(id('nazwa'), 'Cicha Dolina');
      await wypelnijPola(page, f.p, { ...PELNE, ...ZAKUP });
      await otworzListe(page, 'kraj');
      await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      await page.waitForTimeout(300);
      const nowa = await otworzPonownie(page, bledy);
      await expect(nowa.locator(f.ekran)).toBeVisible();
      await expect(nowa.locator(id('szczegoly'))).toBeVisible();
      for (const [p, v] of Object.entries({ nazwa: 'Cicha Dolina', producent: PELNE.producent, profil: PELNE.profil, ...ZAKUP })) await expect(nowa.locator(id(p)), p).toHaveValue(v);
      await expect(nowa.locator(id('t-region'))).toHaveText('Lubuskie');
      await expect(nowa.locator(id('t-szczep'))).toHaveText('Regent, Rondo');
      await expect(nowa.locator(id('rodzaj') + ' [aria-pressed="true"]')).toHaveText('wytrawne');
      await nowa.click(id('anuluj'));
      await expect(nowa.locator('#odrzuc')).toBeVisible();
    });
  });
}

test.describe('kopia', () => {
  const linie = (t) => t.trimEnd().split('\n').map((l) => JSON.parse(l));
  const plik = (r) => r.map((x) => JSON.stringify(x)).join('\n') + '\n';

  test('format: dane bez zapisu w v2.4 zostają w starym, a jeden zapis daje 5 (61.14)', async ({ page, browser, contextOptions }) => {
    await otworz(page);
    for (const [wersja, format] of [['v1.3', 1], ['v1.8', 2], ['v2.0', 3], ['v2.3', 4]]) {
      const okno = await browser.newContext(contextOptions);
      const s = await okno.newPage();
      await wstawStareDane(s, `baza-${wersja}.json`);
      await otworz(s);
      expect(linie((await zapiszKopie(s)).tresc)[0].dane.format, wersja).toBe(format);
      await s.click('#do-listy');
      await nowaPozycja(s, 'Nowa');
      await s.click('#z-wina');
      expect(linie((await zapiszKopie(s)).tresc)[0].dane.format, wersja).toBe(5);
      await okno.close();
    }
  });

  test('kopia przywraca wszystkie nowe pola i odróżnia butelkę sprzed v2.4 od nowej z pustymi', async ({ page, drugi }) => {
    await stare(page);
    await nowaPozycja(page, 'Cicha Dolina', { ...PELNE, ...ZAKUP });
    await nowaButelka(page, 'Stary Dąb', PELNE);
    await nowaButelka(page, 'Pusta Nowa');
    await page.click('#z-wina');
    const kopia = (await zapiszKopie(page)).tresc;
    await otworz(drugi);
    await wczytajKopie(drugi, kopia);
    await expect(komunikat(drugi)).toContainText('Dodane: 3.');
    const [a, b] = [await magazyny(page), await magazyny(drugi)];
    for (const m of Object.keys(a)) expect(poNumerze(b[m]), m).toEqual(poNumerze(a[m]));
    expect(await butelka(drugi, 'Srebrna Sowa')).not.toHaveProperty('producent');
    expect(await butelka(drugi, 'Pusta Nowa')).toMatchObject(PUSTE);
    // Drugie wczytanie: wszystko identyczne, więc bez pytań.
    await wczytajKopie(drugi, kopia);
    await expect(komunikat(drugi)).toContainText('Dodane: 0. Zastąpione: 0.');
  });

  test('różnica tylko w nowym polu wymaga odpowiedzi; puste pole w kopii z v2.4 po „Zastąp” czyści', async ({ page }) => {
    await otworz(page);
    await nowaPozycja(page, 'Cicha Dolina', { producent: 'A', kraj: 'Polska' });
    await nowaButelka(page, 'Stary Dąb', { szczepy: ['Regent'] });
    await page.click('#z-wina');
    const r = linie((await zapiszKopie(page)).tresc);
    r.find((x) => x.rekord === 'chce').dane.producent = '';
    r.find((x) => x.rekord === 'butelka').dane.szczepy = ['Rondo'];
    const przed = await magazyny(page);
    await wczytajKopie(page, plik(r));
    await expect(page.locator('#licznik')).toHaveText('Powtórka 1 z 2 · Chcę spróbować');
    await expect(page.locator('#roznice')).toContainText('Różnice: producent.');
    await expect(page.locator('#roznice')).not.toContainText('Zostaną z telefonu');
    await page.click('#pomin');
    await expect(page.locator('#licznik')).toHaveText('Powtórka 2 z 2 · W domu');
    await expect(page.locator('#roznice')).toContainText('Różnice: szczepy.');
    await page.click('#pomin');
    await expect(komunikat(page)).toContainText('Pominięte: 2.');
    expect(await magazyny(page)).toEqual(przed);
    await wczytajKopie(page, plik(r));
    await page.click('#zastap');
    await expect(page.locator('#licznik')).toContainText('2 z 2');
    await page.click('#zastap');
    await expect(komunikat(page)).toContainText('Wczytano');
    expect(await pozycja(page, 'Cicha Dolina')).toMatchObject({ producent: '', kraj: 'Polska' });
    expect((await butelka(page, 'Stary Dąb')).szczepy).toEqual(['Rondo']);
  });

  test('61.21: kopia z v2.3 nie pyta o pola, których nie zna, a „Zastąp” zostawia je z telefonu', async ({ page }) => {
    await stare(page);
    // Tylko nowe pola: bez pytania i bez zmian.
    await page.click('#z-chce');
    await edytujPozycje(page, 'Szary Zając');
    await wypelnijPola(page, 'chce-', { ...PELNE, ...ZAKUP });
    await page.click('#chce-zapisz');
    await lista(page);
    await page.click('#z-dom');
    await edytujButelke(page, 'Wzgórze Lisa');
    await wypelnijPola(page, 'but-', PELNE);
    await page.click('#but-zapisz');
    await lista(page);
    await page.click('#z-wina');
    const przed = await magazyny(page);
    await wczytajKopie(page, daneTestowe('kopia-v2.3.txt'));
    await expect(komunikat(page)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 3.');
    expect(await magazyny(page)).toEqual(przed);

    // Różni się też notatka i cena.
    await page.click('#do-listy');
    await page.click('#z-chce');
    await edytujPozycje(page, 'Szary Zając');
    await page.fill('#chce-notatka', 'nowsza');
    await page.click('#chce-zapisz');
    await lista(page);
    await page.click('#z-dom');
    await edytujButelke(page, 'Wzgórze Lisa');
    await page.fill('#but-cena', '99');
    await page.click('#but-zapisz');
    await lista(page);
    await page.click('#z-wina');
    await wczytajKopie(page, daneTestowe('kopia-v2.3.txt'));
    for (const pole of ['notatka', 'cena (zł)']) {
      await expect(page.locator('#roznice')).toContainText(`Różnice: ${pole}.`);
      await expect(page.locator('#roznice')).toContainText('Ta kopia nie ma nowszych pól, np. producenta i kraju. Zostaną z telefonu.');
      await page.click('#zastap');
    }
    await expect(komunikat(page)).toContainText('Wczytano');
    expect(await pozycja(page, 'Szary Zając')).toMatchObject({ ...PELNE, ...ZAKUP, notatka: 'polecony przez sąsiadkę' });
    expect(await butelka(page, 'Wzgórze Lisa')).toMatchObject({ ...PELNE, cena: '35' });
  });

  test('butelka sprzed v2.4 w telefonie i ta sama po zapisie w v2.4 w kopii: porównanie z danymi z wpisu', async ({ page, drugi }) => {
    await stare(page);
    await page.click('#z-dom');
    await edytujButelke(page, 'Srebrna Sowa');
    await page.click('#but-rodzaj .wybor[data-wartosc="słodkie"]');
    await page.click('#but-zapisz');
    await lista(page);
    await page.click('#z-wina');
    const kopia = (await zapiszKopie(page)).tresc;
    await stare(drugi);
    await wczytajKopie(drugi, kopia);
    await expect(drugi.locator('#roznice')).toContainText('Różnice: rodzaj.');
    await expect(drugi.locator('#roznice')).toContainText('półwytrawne');
    await drugi.click('#zastap');
    await expect(komunikat(drugi)).toContainText('Wczytano');
    expect(await butelka(drugi, 'Srebrna Sowa')).toEqual(await butelka(page, 'Srebrna Sowa'));
  });
});

test.describe('własne pozycje w trzech miejscach (61.7)', () => {
  const przygotuj = async (page) => {
    await stare(page);
    await nowaPozycja(page, 'Cicha Dolina', { szczepy: ['Rieslng', 'Riesling'], kraj: 'Zielona Wyspaa', region: 'Dolina Bursztynwa' });
    await nowaButelka(page, 'Stary Dąb', { ...ZAKUP, szczepy: ['Regent', 'Rieslng'], kraj: 'Zielona Wyspaa', region: 'Dolina Bursztynwa' });
    await lista(page);
    await page.click('#z-wina');
    await page.clock.setFixedTime(new Date('2026-12-26T13:00:00+01:00'));
  };
  const POZNIEJ = '2026-12-26T12:00:00.000Z';

  test('poprawka i połączenie zmieniają wino, butelkę i pozycję, a reszta danych zostaje', async ({ page }) => {
    await przygotuj(page);
    const przed = await magazyny(page);
    await otworzWlasna(page, 'Rieslng', 'Riesling');
    await expect(page.locator('#wl-skutki')).toContainText('„Riesling” już jest na liście. Po „Zapisz” obie pozycje się połączą, a „Rieslng” zniknie. Nową nazwę dostaną wina, butelki i „Chcę spróbować”, razem zapisów: 3. Tego nie da się cofnąć.');
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    await otworzWlasna(page, 'Zielona Wyspaa', 'Zielona Wyspa');
    await expect(page.locator('#wl-skutki')).toContainText('Zapisy z tą nazwą: 3.');
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    await expect(page.locator('.wlasna:visible small').first()).toHaveText('3 zapisy');
    await poprawWlasna(page, 'Dolina Bursztynwa', 'Dolina Bursztynowa');
    const nowe = { kraj: 'Zielona Wyspa', region: 'Dolina Bursztynowa', zmieniono: POZNIEJ };
    const po = await magazyny(page);
    const chceP = przed.chce.find((p) => p.nazwa === 'Cicha Dolina');
    expect(po.chce.find((p) => p.id === chceP.id)).toEqual({ ...chceP, ...nowe, szczepy: ['Riesling'] });
    const butP = przed.zdjecia.find((z) => z.butelka && z.butelka.nazwa === 'Stary Dąb').butelka;
    expect(await butelka(page, 'Stary Dąb')).toEqual({ ...butP, ...nowe, szczepy: ['Regent', 'Riesling'] });
    expect(await wino(page, 'Zielony Lampion')).toMatchObject(nowe);
    for (const p of przed.chce.filter((x) => x !== chceP)) expect(po.chce).toContainEqual(p);
    for (const z of przed.zdjecia.filter((x) => !x.butelka || x.butelka.id !== butP.id)) expect(po.zdjecia).toContainEqual(z);
    // Zakładki i licznik kopii od razu to widzą.
    await expect(page.locator('#pasek-ile')).toHaveText('3 wpisy bez kopii.');
    await page.click('#do-ustawien');
    await page.click('#do-listy');
    await page.click('#z-chce');
    await edytujPozycje(page, 'Cicha Dolina');
    await expect(page.locator('#chce-t-region')).toHaveText('Dolina Bursztynowa');
  });

  test('przerwany zapis niczego nie zmienia, przy błędzie w każdym z magazynów', async ({ page }) => {
    await przygotuj(page);
    const przed = await stanBazy(page);
    await otworzWlasna(page, 'Rieslng', 'Bursztynek');
    for (const m of ['wina', 'chce', 'zdjecia', 'wlasne']) {
      await zepsuj(page, m);
      await page.click('#wl-zapisz');
      await expect(page.locator('#wl-alert'), m).toHaveText('Nie zapisano. Spróbuj jeszcze raz.');
      expect(await stanBazy(page), m).toEqual(przed);
    }
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    expect((await butelka(page, 'Stary Dąb')).szczepy).toEqual(['Regent', 'Bursztynek']);
  });

  test('usunięcie zdejmuje tylko z listy, a pytanie podaje łączną liczbę zapisów', async ({ page }) => {
    await przygotuj(page);
    const przed = await magazyny(page);
    await otworzWlasna(page, 'Zielona Wyspaa');
    await page.click('#wl-usun');
    await expect(page.locator('#opis-usun-wlasna')).toHaveText('Kraj zniknie z listy, a razem z nim jego własne regiony: 1. Wina, butelki i „Chcę spróbować” zachowają nazwy kraju i regionów (razem zapisów: 3).');
    await page.click('#wl-usun-nie');
    await page.click('#wl-anuluj');
    await usunWlasna(page, 'Rieslng');
    const po = await magazyny(page);
    for (const m of ['wina', 'chce', 'zdjecia']) expect(po[m], m).toEqual(przed[m]);
    expect(po.wlasne).toHaveLength(przed.wlasne.length - 1);
  });

  test('region bez kraju połączony z gotowym uzupełnia pusty kraj w butelce i pozycji (55.11); poprawka bez zapisów', async ({ page }) => {
    await stare(page);
    const wpisz = async (p) => {
      await page.locator(`${p === 'but-' ? '#ekran-butelka' : '#ekran-chce-dodaj'} .otworz[data-lista="region"]`).click();
      await page.fill('#szukaj', 'Duoro');
      await page.locator('#pozycje .pozycja').first().click();
    };
    await page.click('#z-chce');
    await edytujPozycje(page, 'Szary Zając');
    await wpisz('chce-');
    await page.click('#chce-zapisz');
    await lista(page);
    await page.click('#z-dom');
    await edytujButelke(page, 'Wzgórze Lisa');
    await wpisz('but-');
    await page.click('#but-zapisz');
    await lista(page);
    await page.click('#z-wina');
    await otworzWlasna(page, 'Duoro', 'Douro');
    await expect(page.locator('#wl-skutki')).toContainText('razem zapisów: 3. Zapisy bez kraju dostaną też kraj: Portugalia.');
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    expect(await pozycja(page, 'Szary Zając')).toMatchObject({ kraj: 'Portugalia', region: 'Douro' });
    expect(await butelka(page, 'Wzgórze Lisa')).toMatchObject({ kraj: 'Portugalia', region: 'Douro' });
    await page.click('#do-ustawien');
    await page.click('#do-listy');
    await page.click('#dodaj');
    await page.click('#wiecej-pol');
    await page.click('.otworz[data-lista="szczep"]');
    await page.fill('#szukaj', 'Nieużywany');
    await page.click('#dodaj-wlasna');
    await page.click('#gotowe');
    await page.click('#anuluj');
    await page.click('#odrzuc-tak');
    await otworzWlasna(page, 'Nieużywany', 'Nieuzyty');
    await expect(page.locator('#wl-skutki')).toHaveText(/Zapisy z tą nazwą: 0\. Po „Zapisz” nazwa zmieni się na liście\.\s*$/);
  });
});

test('układ na 390 i 360 px: nic nie wystaje, a długie dane widać w całości', async ({ page }) => {
  test.slow();
  await otworz(page);
  const dlugie = { ...PELNE, producent: 'Winnica Siedmiu Źródeł i Wzgórz Bursztynowych', ...ZAKUP, profil: 'Śliwka, dąb, nuta pieprzu, jeżyna, wanilia, suszone zioła i odrobina skóry na końcu.' };
  await nowaPozycja(page, 'Winnica Stary Dąb Rezerwa Rodzinna Bardzo Stara', { ...dlugie, zdjecie: await etykieta(page, '#23395b', 900, 1200) });
  await page.getByRole('button', { name: /^Kupiłem/ }).click();
  await page.click('#but-anuluj');
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [p, wejdz] of [['chce-', () => page.getByRole('button', { name: /^Edytuj/ }).click()], ['but-', () => page.getByRole('button', { name: /^Kupiłem/ }).click()]]) {
      await wejdz();
      await expect(page.locator(`#${p}form`)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      expect(await page.locator(`#${p}form`).evaluate((f) => f.scrollWidth <= f.clientWidth)).toBe(true);
      expect(await page.locator(`#${p}profil`).evaluate((f) => f.scrollHeight <= f.clientHeight + 1)).toBe(true);
      if (process.env.ZRZUTY) {
        await page.setViewportSize({ width, height: 1700 });
        await page.screenshot({ path: `${process.env.ZRZUTY}/${p}${width}.png` });
        await page.setViewportSize({ width, height: 844 });
      }
      await page.click(`#${p}anuluj`);
    }
  }
});
