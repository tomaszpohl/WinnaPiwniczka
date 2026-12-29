// Poprawianie i usuwanie własnych pozycji list (Ogólne 55).
'use strict';
const {
  test, expect, otworz, stanBazy, wino, wstawStareDane, etykieta, noweWino, rozwin, naLiscie, otworzWpis, polaSzczegolow, dodajWino, bezOsieroconychZdjec,
  wlasnaPozycja, doWlasnych, otworzWlasna, poprawWlasna, usunWlasna, zapiszKopie, wczytajKopie, daneTestowe, poNumerze,
} = require('./pomoc');

const TERAZ_ISO = '2026-12-26T11:00:00.000Z';
const KIEDYS = '2026-11-01T10:00:00.000Z';
const magazyny = async (strona) => (await stanBazy(strona)).magazyny;
const nazwyWlasnych = async (strona) => (await magazyny(strona)).wlasne.map((w) => [w.typ, w.nazwa, w.kraj].join('|')).sort();
const skutki = (strona) => strona.locator('#wl-skutki');

// Zmyślone wina i własne pozycje. wina: { nazwa, kraj, region, szczepy }, własne: [typ, nazwa, kraj].
async function wstaw(strona, wina, wlasne) {
  await wstawStareDane(strona, {
    bazy: {
      'winna-piwniczka': {
        wersja: 2,
        magazyny: {
          wina: wina.map((w, i) => ({
            id: `wino-${i}`, utworzono: KIEDYS, zmieniono: KIEDYS, data: '2026-11-01', ocena: 4, kupie: null, notatka: '', producent: '', kraj: '', region: '',
            szczepy: [], rocznik: '', kolor: '', rodzaj: '', cena: '', miejsce: '', profil: '', zdjecieId: null, miniatura: null, nieznane: { x: [1] }, ...w,
          })),
          zdjecia: [], chce: [], wlasne: wlasne.map(([typ, nazwa, kraj = ''], i) => ({ id: `wlasna-${i}`, typ, nazwa, kraj })),
        },
      },
    },
    pamiec: {},
  });
  await otworz(strona);
}
const zapisane = async (strona) => Object.fromEntries((await magazyny(strona)).wina.map((w) => [w.nazwa, w]));
const miejsca = async (strona) => Object.fromEntries(Object.entries(await zapisane(strona)).map(([n, w]) => [n, `${w.kraj}/${w.region}`]));

/* ---------- które wina się zmieniają ---------- */

test.describe('region: nazwa i właściwy kraj', () => {
  const WINA = [
    { nazwa: 'W Polsce', kraj: 'Polska', region: 'Dolina Bursztynwa' },
    { nazwa: 'W Czechach', kraj: 'Czechy', region: 'Dolina Bursztynwa' },
    { nazwa: 'Bez kraju', region: 'dolina  bursztynwa' },
    { nazwa: 'Nazwa w innych polach', producent: 'Dolina Bursztynwa', kraj: 'Polska', region: 'Lubuskie', szczepy: ['Dolina Bursztynwa'], miejsce: 'Dolina Bursztynwa' },
    { nazwa: 'Dolina Bursztynwa', kraj: 'Polska' },
  ];

  test('zmienia się tylko region w tym kraju; wino bez kraju, gdy nie ma innego takiego regionu', async ({ page }) => {
    await wstaw(page, WINA, [['region', 'Dolina Bursztynwa', 'Polska']]);
    await otworzWlasna(page, 'Dolina Bursztynwa', 'Dolina Bursztynowa');
    await expect(skutki(page)).toHaveText(/Zapisy z tą nazwą: 2\. Po „Zapisz” nazwa zmieni się na liście, w winach, butelkach i „Chcę spróbować”\.\s*$/);
    const przed = await zapisane(page);
    await page.click('#wl-zapisz');
    await expect(wlasnaPozycja(page, 'Dolina Bursztynowa')).toContainText('Polska · 2 zapisy');
    const po = await zapisane(page);
    for (const n of ['W Polsce', 'Bez kraju']) expect(po[n], n).toEqual({ ...przed[n], region: 'Dolina Bursztynowa', zmieniono: TERAZ_ISO });
    for (const n of ['W Czechach', 'Nazwa w innych polach', 'Dolina Bursztynwa']) expect(po[n], n).toEqual(przed[n]);
    expect(await nazwyWlasnych(page)).toEqual(['region|Dolina Bursztynowa|Polska']);
  });

  test('taki sam region w dwóch krajach: wino bez kraju zostaje, a ekran o tym mówi', async ({ page }) => {
    await wstaw(page, WINA, [['region', 'Dolina Bursztynwa', 'Polska'], ['region', 'Dolina Bursztynwa', 'Czechy']]);
    await doWlasnych(page);
    await page.locator('.wlasna', { hasText: 'Polska' }).click();
    await page.fill('#wl-nazwa', 'Dolina Bursztynowa');
    await expect(skutki(page)).toContainText('Zapisy z tą nazwą: 1.');
    await expect(page.locator('#wl-bez-zmian')).toHaveText('Bez zmian zostaną zapisy z tym regionem, które nie mają kraju albo mają inny. Razem: 1.');
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    expect(await miejsca(page)).toMatchObject({ 'W Polsce': 'Polska/Dolina Bursztynowa', 'W Czechach': 'Czechy/Dolina Bursztynwa', 'Bez kraju': '/dolina  bursztynwa' });
    expect(await nazwyWlasnych(page)).toEqual(['region|Dolina Bursztynowa|Polska', 'region|Dolina Bursztynwa|Czechy']);
  });

  test('własny Tokaj na Słowacji nie rusza gotowego Tokaju z Węgier', async ({ page }) => {
    await wstaw(page, [
      { nazwa: 'A', kraj: 'Węgry', region: 'Tokaj' }, { nazwa: 'B', kraj: 'Słowacja', region: 'Tokaj' }, { nazwa: 'C', region: 'Tokaj' },
    ], [['region', 'Tokaj', 'Słowacja']]);
    await poprawWlasna(page, 'Tokaj', 'Tokaj Zmyślony');
    expect(await miejsca(page)).toEqual({ A: 'Węgry/Tokaj', B: 'Słowacja/Tokaj Zmyślony', C: '/Tokaj' });
  });

  test('własny region bez kraju: wina bez kraju i z krajem, który nie ma swojego takiego regionu', async ({ page }) => {
    await wstaw(page, [
      { nazwa: 'A', region: 'Zielony Stok' }, { nazwa: 'B', kraj: 'Polska', region: 'Zielony Stok' }, { nazwa: 'C', kraj: 'Czechy', region: 'Zielony Stok' },
    ], [['region', 'Zielony Stok'], ['region', 'Zielony Stok', 'Czechy']]);
    await doWlasnych(page);
    await page.locator('.wlasna', { hasText: 'Bez kraju' }).click();
    await expect(page.locator('#wl-kraj')).toHaveText('Bez kraju');
    await page.fill('#wl-nazwa', 'Zielona Skarpa');
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    expect(await miejsca(page)).toEqual({ A: '/Zielona Skarpa', B: 'Polska/Zielona Skarpa', C: 'Czechy/Zielony Stok' });
  });
});

test('szczep i kraj: tylko we właściwym polu, a pozostałe pola i zdjęcia zostają', async ({ page }) => {
  await wstaw(page, [
    { nazwa: 'A', szczepy: ['Regent', 'zmyslak'], kraj: 'Zmyślak' }, { nazwa: 'Zmyślak', region: 'Zmyślak', producent: 'Zmyślak', szczepy: ['Rondo'] },
  ], [['szczep', 'Zmyślak'], ['kraj', 'Zmyślak']]);
  const przed = await zapisane(page);
  await doWlasnych(page);
  await page.locator('.wlasne-grupa', { hasText: 'Szczepy' }).locator('.wlasna').click();
  await expect(page.locator('#tytul-popraw')).toHaveText('Popraw szczep');
  await expect(skutki(page)).toContainText('Zapisy z tą nazwą: 1.');  // nazwa wina, producent i region się nie liczą
  await page.fill('#wl-nazwa', 'Srebrnik');
  await page.click('#wl-zapisz');
  await expect(page.locator('#ekran-wlasne')).toBeVisible();
  expect(await zapisane(page)).toEqual({ ...przed, A: { ...przed.A, szczepy: ['Regent', 'Srebrnik'], zmieniono: TERAZ_ISO } });
  expect(await nazwyWlasnych(page)).toEqual(['kraj|Zmyślak|', 'szczep|Srebrnik|']);
});

test('poprawka samej wielkości liter, akcentu albo spacji to nie połączenie; wino, które ma już dobrą nazwę, nie dostaje nowej daty', async ({ page }) => {
  await wstaw(page, [{ nazwa: 'A', szczepy: ['zmyslak'] }, { nazwa: 'B', szczepy: ['Zmyślak'] }], [['szczep', 'zmyslak']]);
  await otworzWlasna(page, 'zmyslak', '  Zmyślak ');
  await expect(skutki(page)).toContainText('Zapisy z tą nazwą: 2.');
  await expect(skutki(page)).not.toContainText('połączą');
  await page.click('#wl-zapisz');
  await expect(wlasnaPozycja(page, 'Zmyślak')).toBeVisible();
  const po = await zapisane(page);
  expect([po.A.szczepy, po.A.zmieniono, po.B.szczepy, po.B.zmieniono]).toEqual([['Zmyślak'], TERAZ_ISO, ['Zmyślak'], KIEDYS]);
  expect(await nazwyWlasnych(page)).toEqual(['szczep|Zmyślak|']);
});

/* ---------- połączenie ---------- */

test.describe('połączenie z pozycją, która już jest na liście', () => {
  test('dane z v2.1: szczep z literówką łączy się z gotowym, bez powtórki i ze starą kolejnością', async ({ page }) => {
    await wstawStareDane(page, 'baza-v2.1.json');
    await otworz(page);
    const przed = await wino(page, 'Zielony Lampion');
    expect(przed.szczepy).toEqual(['Regent', 'Rieslng', 'Rondo', 'Riesling']);
    await otworzWlasna(page, 'Rieslng', 'riesling');
    await expect(skutki(page)).toHaveText(/„Riesling” już jest na liście\. Po „Zapisz” obie pozycje się połączą, a „Rieslng” zniknie\. Nową nazwę dostaną wina, butelki i „Chcę spróbować”, razem zapisów: 1\. Tego nie da się cofnąć\.\s*$/);
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    await expect(wlasnaPozycja(page, 'Rieslng')).toHaveCount(0);
    expect(await wino(page, 'Zielony Lampion')).toEqual({ ...przed, szczepy: ['Regent', 'Riesling', 'Rondo'], zmieniono: TERAZ_ISO });
    await bezOsieroconychZdjec(page);
  });

  test('łączy się też z własną pozycją; zostaje jej pisownia i numer', async ({ page }) => {
    await wstaw(page, [{ nazwa: 'A', szczepy: ['Bursztynek', 'Bursztynk'] }, { nazwa: 'B', szczepy: ['Bursztynek'] }], [['szczep', 'Bursztynk'], ['szczep', 'Bursztynek']]);
    await poprawWlasna(page, 'Bursztynk', 'BURSZTYNEK');
    const po = await zapisane(page);
    expect([po.A.szczepy, po.B.szczepy, po.B.zmieniono]).toEqual([['Bursztynek'], ['Bursztynek'], KIEDYS]);
    expect((await magazyny(page)).wlasne).toEqual([{ id: 'wlasna-1', typ: 'szczep', nazwa: 'Bursztynek', kraj: '' }]);
  });

  test('region łączy się tylko w swoim kraju', async ({ page }) => {
    await wstaw(page, [{ nazwa: 'A', kraj: 'Hiszpania', region: 'Duoro' }, { nazwa: 'B', kraj: 'Portugalia', region: 'Duoro' }], [['region', 'Duoro', 'Hiszpania'], ['region', 'Duoro', 'Portugalia']]);
    await doWlasnych(page);
    await page.locator('.wlasna', { hasText: 'Hiszpania' }).click();
    await page.fill('#wl-nazwa', 'Douro');
    await expect(skutki(page)).not.toContainText('już jest na liście');
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    await page.locator('.wlasna', { hasText: 'Portugalia' }).click();
    await page.fill('#wl-nazwa', 'Douro');
    await expect(skutki(page)).toContainText('„Douro” już jest na liście.');
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    expect(await miejsca(page)).toEqual({ A: 'Hiszpania/Douro', B: 'Portugalia/Douro' });
    expect(await nazwyWlasnych(page)).toEqual(['region|Douro|Hiszpania']);
  });

  test('55.11: region bez kraju uzupełnia tylko puste pole „Kraj”, a wino z innym krajem zostaje', async ({ page }) => {
    await wstaw(page, [
      { nazwa: 'A', region: 'Duoro' }, { nazwa: 'B', kraj: 'Portugalia', region: 'Duoro' }, { nazwa: 'C', kraj: 'Hiszpania', region: 'Duoro' },
    ], [['region', 'Duoro']]);
    await otworzWlasna(page, 'Duoro', 'Douro');
    await expect(skutki(page)).toContainText('Nową nazwę dostaną wina, butelki i „Chcę spróbować”, razem zapisów: 2. Zapisy bez kraju dostaną też kraj: Portugalia. Tego nie da się cofnąć.');
    await expect(page.locator('#wl-bez-zmian')).toHaveText('Bez zmian zostaną zapisy z tym regionem, które nie mają kraju albo mają inny. Razem: 1.');
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    expect(await miejsca(page)).toEqual({ A: 'Portugalia/Douro', B: 'Portugalia/Douro', C: 'Hiszpania/Duoro' });
    expect(await nazwyWlasnych(page)).toEqual([]);
  });

  test('region bez kraju nie łączy się, gdy nowa nazwa jest w dwóch krajach', async ({ page }) => {
    await wstaw(page, [{ nazwa: 'A', region: 'Tokay' }], [['region', 'Tokay'], ['region', 'Tokaj', 'Słowacja']]);
    await otworzWlasna(page, 'Tokay', 'Tokaj');
    await expect(skutki(page)).not.toContainText('już jest na liście');
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    expect(await miejsca(page)).toEqual({ A: '/Tokaj' });
    expect(await nazwyWlasnych(page)).toEqual(['region|Tokaj|', 'region|Tokaj|Słowacja']);
  });
});

/* ---------- kraj i jego regiony ---------- */

test.describe('własny kraj i jego własne regiony', () => {
  test('dane z v2.1: poprawka zmienia kraj w winach i przy regionie', async ({ page }) => {
    await wstawStareDane(page, 'baza-v2.1.json');
    await otworz(page);
    const przed = await magazyny(page);
    await otworzWlasna(page, 'Zielona Wyspaa', 'Zielona Wyspa');
    await expect(skutki(page)).toContainText('Zapisy z tą nazwą: 1. Po „Zapisz” nazwa zmieni się na liście, w winach, butelkach i „Chcę spróbować”. Zmieni się też kraj przy własnych regionach: 1.');
    await page.click('#wl-zapisz');
    await expect(wlasnaPozycja(page, 'Dolina Bursztynwa')).toContainText('Zielona Wyspa · 1 zapis');
    const po = await magazyny(page);
    expect(poNumerze(po.wina)).toEqual(poNumerze(przed.wina.map((w) => (w.kraj === 'Zielona Wyspaa' ? { ...w, kraj: 'Zielona Wyspa', zmieniono: TERAZ_ISO } : w))));
    expect(po.wlasne).toEqual(przed.wlasne.map((w) => ({ ...w, nazwa: w.nazwa === 'Zielona Wyspaa' ? 'Zielona Wyspa' : w.nazwa, kraj: w.kraj && 'Zielona Wyspa' })));
    for (const m of ['zdjecia', 'chce']) expect(po[m], m).toEqual(przed[m]);
  });

  test('połączenie z gotowym krajem łączy też takie same regiony', async ({ page }) => {
    await wstaw(page, [
      { nazwa: 'A', kraj: 'Polskaa', region: 'lubuskie' }, { nazwa: 'B', kraj: 'polskaa', region: 'Szklany Las' }, { nazwa: 'C', kraj: 'Polska', region: 'Lubuskie' },
    ], [['kraj', 'Polskaa'], ['region', 'lubuskie', 'Polskaa'], ['region', 'Szklany Las', 'Polskaa']]);
    await otworzWlasna(page, 'Polskaa', 'Polska');
    await expect(skutki(page)).toContainText('„Polska” już jest na liście.');
    await expect(skutki(page)).toContainText('Nową nazwę dostaną wina, butelki i „Chcę spróbować”, razem zapisów: 2. Zmieni się też kraj przy własnych regionach: 2.');
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    expect(await miejsca(page)).toEqual({ A: 'Polska/Lubuskie', B: 'Polska/Szklany Las', C: 'Polska/Lubuskie' });
    expect(await nazwyWlasnych(page)).toEqual(['region|Szklany Las|Polska']);
  });

  test('usunięcie kraju usuwa jego własne regiony, a wina się nie zmieniają; pytanie podaje, ile regionów zniknie', async ({ page }) => {
    await wstawStareDane(page, 'baza-v2.1.json');
    await otworz(page);
    const przed = await magazyny(page);
    await otworzWlasna(page, 'Zielona Wyspaa');
    await page.click('#wl-usun');
    await expect(page.locator('#tytul-usun-wlasna')).toHaveText('Usunąć „Zielona Wyspaa” z listy?');
    await expect(page.locator('#opis-usun-wlasna')).toHaveText('Kraj zniknie z listy, a razem z nim jego własne regiony: 1. Wina, butelki i „Chcę spróbować” zachowają nazwy kraju i regionów (razem zapisów: 1).');
    await page.click('#wl-usun-tak');
    await expect(wlasnaPozycja(page, 'Zielona Wyspaa')).toHaveCount(0);
    expect(await nazwyWlasnych(page)).toEqual(['region|Duoro|', 'szczep|Rieslng|', 'szczep|Zmyślak|']);
    const po = await magazyny(page);
    for (const m of ['wina', 'zdjecia', 'chce']) expect(po[m], m).toEqual(przed[m]);
  });
});

/* ---------- usuwanie, gotowe pozycje, pusta lista ---------- */

test('usunięcie: pyta, „Anuluj” zostawia, potwierdzenie zdejmuje tylko z listy', async ({ page }) => {
  await wstawStareDane(page, 'baza-v2.1.json');
  await otworz(page);
  const przed = await magazyny(page);
  await otworzWlasna(page, 'Zmyślak');
  await page.click('#wl-usun');
  await expect(page.locator('#opis-usun-wlasna')).toHaveText('Pozycja zniknie tylko z listy szczepów. Wina, butelki i „Chcę spróbować” zachowają tę nazwę (razem zapisów: 1).');
  await page.click('#wl-usun-nie');
  await expect(page.locator('#ekran-popraw')).toBeVisible();
  expect(await magazyny(page)).toEqual(przed);
  await page.click('#wl-usun');
  await page.click('#wl-usun-tak');
  await expect(page.locator('#ekran-wlasne')).toBeVisible();
  const po = await magazyny(page);
  expect(po).toEqual({ ...przed, wlasne: przed.wlasne.filter((w) => w.nazwa !== 'Zmyślak') });

  // W formularzu nie ma go na liście, a wino nadal go pokazuje.
  await page.click('#do-ustawien');
  await page.click('#do-listy');
  await otworzWpis(page, 'Srebrna Sowa');
  expect((await polaSzczegolow(page)).Szczep).toBe('Riesling, Zmyślak');
  await page.click('#s-do-listy');
  await noweWino(page);
  await rozwin(page);
  await page.click('.otworz[data-lista="szczep"]');
  await page.fill('#szukaj', 'zmyslak');
  await expect(page.locator('#pozycje .pozycja')).toHaveCount(0);
  await expect(page.locator('#dodaj-wlasna')).toHaveText('Dodaj „zmyslak”');
});

test('na ekranie są tylko własne pozycje, w grupach, z krajem i liczbą zapisów', async ({ page }) => {
  await wstawStareDane(page, 'baza-v2.1.json');
  await otworz(page);
  await page.click('#ustawienia');
  await expect(page.locator('#ile-wlasnych')).toHaveText('Kraje, regiony i szczepy dodane przez Ciebie: 5');
  await page.click('#do-wlasnych');
  await expect(page.locator('.wlasne-grupa h2')).toHaveText(['Kraje', 'Regiony', 'Szczepy']);
  await expect(page.locator('.wlasna:visible b')).toHaveText(['Zielona Wyspaa', 'Dolina Bursztynwa', 'Duoro', 'Rieslng', 'Zmyślak']);
  await expect(page.locator('.wlasna:visible small')).toHaveText(['1 zapis', 'Zielona Wyspaa · 1 zapis', 'Bez kraju · 1 zapis', '1 zapis', '1 zapis']);
});

test('gotowej pozycji nie da się poprawić ani usunąć, także z pominięciem ekranu', async ({ page }) => {
  await wstaw(page, [{ nazwa: 'A', kraj: 'Polska', szczepy: ['Riesling'] }], []);
  const przed = await stanBazy(page);
  await page.evaluate(async () => {
    for (const id of ['Riesling', 'Polska', undefined]) {
      await Baza.zmienWlasne((l, w) => policzPoprawke(l, w, id, 'Inna'));
      await Baza.zmienWlasne((l) => policzUsuniecie(l, id));
    }
  });
  expect(await stanBazy(page)).toEqual(przed);
});

test('bez własnych pozycji: 0 w Ustawieniach i tekst zamiast grup, także po usunięciu ostatniej (55.13)', async ({ page }) => {
  await wstaw(page, [], [['szczep', 'Srebrnik']]);
  await usunWlasna(page, 'Srebrnik');
  for (let i = 0; i < 2; i++) {
    await expect(page.locator('#wlasne-pusto')).toHaveText(/Nie masz własnych pozycji\.\s*Dodasz je w formularzu, przy wyborze kraju, regionu lub szczepu\./);
    await expect(page.locator('#wlasne-podpowiedz')).toBeHidden();
    await expect(page.locator('.wlasne-grupa')).toHaveCount(0);
    await page.click('#do-ustawien');
    await expect(page.locator('#ile-wlasnych')).toHaveText('Kraje, regiony i szczepy dodane przez Ciebie: 0');
    await page.click('#do-wlasnych');
  }
});

/* ---------- wszystko albo nic ---------- */

test('błąd w trakcie zapisu cofa wszystko, a drugi zapis się udaje', async ({ page }) => {
  await wstawStareDane(page, 'baza-v2.1.json');
  await otworz(page);
  const przed = await stanBazy(page);
  await otworzWlasna(page, 'Zielona Wyspaa', 'Polska');
  // Wina już się zapisały, a usunięcie pozycji z listy się nie udaje.
  await page.evaluate(() => {
    const usun = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.delete = function () { IDBObjectStore.prototype.delete = usun; this.transaction.abort(); };
  });
  await page.click('#wl-zapisz');
  await expect(page.locator('#wl-alert')).toHaveText('Nie zapisano. Spróbuj jeszcze raz.');
  await expect(page.locator('#wl-nazwa')).toHaveValue('Polska');
  expect(await stanBazy(page)).toEqual(przed);
  await page.click('#wl-zapisz');
  await expect(page.locator('#ekran-wlasne')).toBeVisible();
  expect((await wino(page, 'Zielony Lampion')).kraj).toBe('Polska');
});

test('dwa zapisy naraz dają to samo co jeden', async ({ page }) => {
  await wstawStareDane(page, 'baza-v2.1.json');
  await otworz(page);
  await otworzWlasna(page, 'Rieslng', 'Riesling');
  await page.locator('#wl-form').evaluate((f) => { f.requestSubmit(); f.requestSubmit(); });
  await expect(page.locator('#ekran-wlasne')).toBeVisible();
  const po = await magazyny(page);
  // Ten sam zapis jeszcze raz, już bez ochrony ekranu.
  await page.evaluate((id) => Baza.zmienWlasne((l, w) => policzPoprawke(l, w, id, 'Riesling', 'nowa data')), JSON.parse(daneTestowe('baza-v2.1.json')).bazy['winna-piwniczka'].magazyny.wlasne.find((w) => w.nazwa === 'Rieslng').id);
  expect(await magazyny(page)).toEqual(po);
  expect((await wino(page, 'Zielony Lampion')).szczepy).toEqual(['Regent', 'Riesling', 'Rondo']);
});

/* ---------- nowa nazwa działa od razu ---------- */

test('wyszukiwanie, lista w formularzu, podpowiedź koloru i „Wklej opis” od razu używają nowej nazwy', async ({ page }) => {
  await wstaw(page, [{ nazwa: 'A', szczepy: ['Rieslng', 'Bursztynk'], kraj: 'Zmyślonia' }], [['szczep', 'Rieslng'], ['szczep', 'Bursztynk'], ['kraj', 'Zmyślonia']]);
  await poprawWlasna(page, 'Rieslng', 'Riesling');
  await poprawWlasna(page, 'Bursztynk', 'Bursztynek Późny');
  await page.click('#do-ustawien');
  await page.click('#do-listy');
  await page.fill('#szukaj-wina', 'bursztynek');
  expect(await naLiscie(page)).toEqual(['A']);
  await page.fill('#szukaj-wina', 'rieslng');
  expect(await naLiscie(page)).toEqual([]);
  await page.fill('#szukaj-wina', '');

  await otworzWpis(page, 'A');
  await page.click('#s-edytuj');
  await expect(page.locator('#t-szczep')).toHaveText('Riesling, Bursztynek Późny');
  await expect(page.locator('#kolor .podpowiadany')).toHaveText('białe?');
  await page.click('.otworz[data-lista="szczep"]');
  await page.fill('#szukaj', 'bursztyn');
  await expect(page.locator('#pozycje .pozycja')).toHaveText(['Bursztynek Późny✓']);

  const opis = await page.evaluate(() => Opis.rozpoznaj('To Modra Łódka – białe wino wytrawne ze szczepu Bursztynek Późny.', wlasne).szczepy.map((s) => s.wartosc));
  expect(opis).toEqual(['Bursztynek Późny']);
});

test('poprawione wina liczą się do przypomnienia o kopii', async ({ page }) => {
  await wstaw(page, [1, 2, 3, 4, 5].map((n) => ({ nazwa: 'Wino ' + n, szczepy: ['Rieslng'] })), [['szczep', 'Rieslng']]);
  await page.evaluate(() => localStorage.setItem('winna-piwniczka-ostatnia-kopia-czas', '2026-12-01T00:00:00.000Z'));
  await otworz(page);
  await expect(page.locator('#pasek-kopii')).toBeHidden();
  await poprawWlasna(page, 'Rieslng', 'Riesling');
  await page.click('#do-ustawien');
  await page.click('#do-listy');
  await expect(page.locator('#pasek-ile')).toHaveText('5 wpisów bez kopii.');
  await expect(page.locator('#pasek-kopii')).toBeVisible();
});

/* ---------- formularz i „wstecz” ---------- */

test('pusta nazwa nie zapisuje; bez zmian „Zapisz” niczego nie zmienia; długa nazwa i Enter', async ({ page }) => {
  await wstawStareDane(page, 'baza-v2.1.json');
  await otworz(page);
  const przed = await stanBazy(page);
  await otworzWlasna(page, 'Zmyślak', '   ');
  await page.click('#wl-zapisz');
  await expect(page.locator('#wl-b-nazwa')).toBeVisible();
  await page.fill('#wl-nazwa', 'Zmyślak');
  await expect(page.locator('#wl-b-nazwa')).toBeHidden();
  await page.focus('#wl-nazwa');
  await page.keyboard.press('Enter');
  await expect(page.locator('#wl-nazwa')).not.toBeFocused();
  await expect(page.locator('#wl-nazwa')).toHaveValue('Zmyślak');
  await page.click('#wl-zapisz');
  await expect(page.locator('#ekran-wlasne')).toBeVisible();
  expect(await stanBazy(page)).toEqual(przed);
});

test('znaczniki w nazwie zostają tekstem', async ({ page }) => {
  await wstaw(page, [{ nazwa: 'A', szczepy: ['X'] }], [['szczep', 'X']]);
  await poprawWlasna(page, 'X', '<b>Y</b>');
  await expect(page.locator('.wlasna:visible b')).toHaveText(['<b>Y</b>']);
});

test('„wstecz” cofa po jednym kroku: pytanie, poprawianie, własne pozycje, Ustawienia, lista', async ({ page }) => {
  await wstaw(page, [], Array.from({ length: 30 }, (_, i) => ['szczep', 'Zmyślak ' + String(i).padStart(2, '0')]));
  await doWlasnych(page);
  await page.locator('#wlasne-tresc').evaluate((t) => { t.scrollTop = 700; });
  const miejsce = await page.locator('#wlasne-tresc').evaluate((t) => t.scrollTop);
  await page.locator('.wlasna', { hasText: 'Zmyślak 17' }).evaluate((p) => p.click());
  await page.click('#wl-usun');
  await page.goBack();
  await expect(page.locator('#potwierdz-wlasna')).toBeHidden();
  await expect(page.locator('#ekran-popraw')).toBeVisible();

  // Zmieniona nazwa: pyta, a drugie „wstecz” wraca do edycji.
  await page.fill('#wl-nazwa', 'Inna');
  await page.goBack();
  await expect(page.locator('#odrzuc')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#odrzuc')).toBeHidden();
  await expect(page.locator('#wl-nazwa')).toHaveValue('Inna');
  await page.click('#wl-anuluj');
  await page.click('#odrzuc-nie');
  await expect(page.locator('#wl-nazwa')).toHaveValue('Inna');
  await page.click('#wl-anuluj');
  await page.click('#odrzuc-tak');
  await expect(page.locator('#ekran-wlasne')).toBeVisible();
  expect(await page.locator('#wlasne-tresc').evaluate((t) => t.scrollTop)).toBe(miejsce);
  expect((await magazyny(page)).wlasne).toHaveLength(30);

  await page.locator('.wlasna', { hasText: 'Zmyślak 17' }).evaluate((p) => p.click());
  await page.goBack();  // bez zmian: bez pytania
  await expect(page.locator('#ekran-wlasne')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#ekran-ustawienia')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#ekran-lista')).toBeVisible();
  expect(await page.evaluate(() => history.state.e)).toBe('lista');
});

test('dwa szybkie „wstecz” i „naprzód” nie rozjeżdżają historii', async ({ page }) => {
  await wstaw(page, [], [['szczep', 'Zmyślak']]);
  const krok = () => page.evaluate(() => [ekran, history.state.e]);
  await otworzWlasna(page, 'Zmyślak');
  await page.click('#wl-usun');
  await page.evaluate(() => history.go(-2));  // z pytania od razu o dwa kroki: zostaje poprawianie
  await expect(page.locator('#potwierdz-wlasna')).toBeHidden();
  await expect.poll(krok).toEqual(['popraw', 'popraw']);
  await page.goBack();
  await expect.poll(krok).toEqual(['wlasne', 'wlasne']);
  await page.goForward();
  await expect.poll(krok).toEqual(['wlasne', 'wlasne']);
  await page.goBack();
  await expect.poll(krok).toEqual(['ustawienia', 'ustawienia']);
  await page.goForward();
  await expect.poll(krok).toEqual(['ustawienia', 'ustawienia']);
  await page.click('#do-listy');
  await expect.poll(krok).toEqual(['lista', 'lista']);
});

/* ---------- kopia ---------- */

test.describe('kopia', () => {
  test('nowa kopia ma poprawione nazwy i odtwarza wszystko w pustej aplikacji', async ({ page, drugi }) => {
    await wstawStareDane(page, 'baza-v2.1.json');
    await otworz(page);
    await poprawWlasna(page, 'Rieslng', 'Riesling');
    await poprawWlasna(page, 'Zielona Wyspaa', 'Zielona Wyspa');
    await usunWlasna(page, 'Zmyślak');
    await page.click('#do-ustawien');
    const kopia = (await zapiszKopie(page)).tresc;
    expect(kopia).not.toContain('Rieslng');
    expect(kopia).not.toContain('Wyspaa');
    await otworz(drugi);
    await wczytajKopie(drugi, kopia);
    await expect(drugi.locator('#komunikat')).toContainText('Dodane: 3.');
    await expect(drugi.locator('#ile-wlasnych')).toHaveText('Kraje, regiony i szczepy dodane przez Ciebie: 3');
    const [wzor, po] = [await magazyny(page), await magazyny(drugi)];
    for (const m of Object.keys(wzor)) expect(poNumerze(po[m]), m).toEqual(poNumerze(wzor[m]));
  });

  test('starsza kopia po poprawce, połączeniu i usunięciu: poprawiona nazwa zostaje na liście, a połączona i usunięta wracają', async ({ page }) => {
    await wstawStareDane(page, 'baza-v2.1.json');
    await otworz(page);
    await poprawWlasna(page, 'Zielona Wyspaa', 'Zielona Wyspa');
    await poprawWlasna(page, 'Rieslng', 'Riesling');
    await usunWlasna(page, 'Zmyślak');
    await page.click('#do-ustawien');
    const przed = await magazyny(page);
    await wczytajKopie(page, daneTestowe('kopia-v2.1.txt'));
    // Pyta tylko o jedyne zmienione wino.
    await expect(page.locator('#licznik')).toHaveText('Powtórka 1 z 1');
    await expect(page.locator('#roznice')).toContainText('Różnice: kraj i szczepy.');
    await page.click('#pomin');
    await expect(page.locator('#komunikat')).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 3.');
    const po = await magazyny(page);
    for (const m of ['wina', 'zdjecia', 'chce']) expect(po[m], m).toEqual(przed[m]);
    expect(await nazwyWlasnych(page)).toEqual(['kraj|Zielona Wyspa|', 'region|Dolina Bursztynwa|Zielona Wyspa', 'region|Duoro|', 'szczep|Rieslng|', 'szczep|Zmyślak|']);
  });
});

/* ---------- wygląd ---------- */

test('nic się nie ucina na 390 i 360 px: długie nazwy bez spacji i ze spacjami, klawiatura', async ({ page }) => {
  const DLUGA = 'Dolina Siedmiu Źródeł i Wzgórza Bursztynowe';
  const BEZ_SPACJI = 'Wzgórzabursztynowosrebrnozielonegolasu';
  await wstaw(page, [{ nazwa: 'A', kraj: 'Nowa Zelandia', region: DLUGA }], [['region', DLUGA, 'Nowa Zelandia'], ['kraj', BEZ_SPACJI], ['szczep', 'Srebrnik']]);
  const wystaje = (sel) => page.locator(sel).evaluate((korzen) => [...korzen.querySelectorAll('*')].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width && (r.right > innerWidth + 0.5 || r.left < -0.5 || (el.matches('button, b, textarea') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline'));
  }).map((el) => el.id || el.className || el.tagName));
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    await doWlasnych(page);
    expect(await wystaje('#ekran-wlasne')).toEqual([]);
    for (const nazwa of [DLUGA, BEZ_SPACJI]) {
      await page.setViewportSize({ width, height: 844 });
      await otworzWlasna(page, nazwa, nazwa + ' Górne');
      expect(await wystaje('#ekran-popraw')).toEqual([]);
      expect(await page.locator('#wl-nazwa').evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
      // Klawiatura zabiera 290 px: pole nazwy i „Zapisz” nadal widać.
      await page.focus('#wl-nazwa');
      await page.setViewportSize({ width, height: 554 });
      await expect(page.locator('#wl-nazwa')).toBeInViewport();
      await expect(page.locator('#wl-zapisz')).toBeInViewport({ ratio: 1 });
      await page.setViewportSize({ width, height: 844 });
      await page.click('#wl-usun');
      expect(await wystaje('#potwierdz-wlasna')).toEqual([]);
      await page.click('#wl-usun-nie');
      await page.click('#wl-anuluj');
      await page.click('#odrzuc-tak');
    }
    for (const el of await page.locator('.wlasna:visible, #do-ustawien').all()) expect((await el.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
});
