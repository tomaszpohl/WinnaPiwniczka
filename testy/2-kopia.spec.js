// Zapis i wczytanie kopii danych (specyfikacja, punkt 6).
'use strict';
const {
  test, expect, DZIS, otworz, stanBazy, wino, wstawStareDane, etykieta, dodajWino, dodajDoSprobowania, noweWino, wypelnij,
  naLiscie, otworzWpis, widacObraz, zapiszKopie, wczytajKopie, daneTestowe, poNumerze,
} = require('./pomoc');

const komunikat = (strona) => strona.locator('#komunikat');

async function porownajBazy(strona, wzor) {
  const teraz = (await stanBazy(strona)).magazyny;
  for (const [magazyn, rekordy] of Object.entries(wzor)) expect(poNumerze(teraz[magazyn]), magazyn).toEqual(poNumerze(rekordy));
}

// Trzy wina (dwa ze zdjęciem), własny szczep i pozycja „Chcę spróbować”.
async function przygotujDane(strona) {
  await otworz(strona);
  await noweWino(strona);
  await wypelnij(strona, {
    nazwa: 'Srebrna Sowa', ocena: 4.5, kupie: true, notatka: 'pierwsza linia\ndruga „linia”', zdjecie: await etykieta(strona, '#7a2036'),
    kraj: 'Polska', region: 'Dolny Śląsk', szczepy: ['Riesling'], rocznik: '2023', kolor: 'białe', rodzaj: 'półwytrawne', cena: '49,99', profil: 'kwiatowe',
  });
  await strona.click('.otworz[data-lista="szczep"]');
  await strona.fill('#szukaj', 'Zmyślak');
  await strona.click('#dodaj-wlasna');
  await strona.click('#gotowe');
  await strona.click('#zapisz');
  await dodajWino(strona, { nazwa: 'Modra Łódka', ocena: 2, zdjecie: await etykieta(strona, '#23395b') });
  await dodajWino(strona, { nazwa: 'Zielony Lampion', ocena: 3, kupie: false });
  await dodajDoSprobowania(strona, 'Szary Zając', 'z polecenia');
  await strona.click('#z-wina');
}

async function zmien(strona, nazwa, zmiany) {
  await otworzWpis(strona, nazwa);
  await strona.click('#s-edytuj');
  await wypelnij(strona, zmiany);
  await strona.click('#zapisz');
  await expect(strona.locator('#ekran-szczegoly')).toBeVisible();
  await strona.click('#s-do-listy');
  await expect(strona.locator('#ekran-lista')).toBeVisible();
}

async function usun(strona, nazwa) {
  await otworzWpis(strona, nazwa);
  await strona.click('#s-usun');
  await strona.click('#usun-tak');
  await expect(strona.locator('#ekran-lista')).toBeVisible();
}

test('kopia wczytana w pustej aplikacji odtwarza wszystko', async ({ page, drugi }) => {
  await przygotujDane(page);
  const kopia = await zapiszKopie(page);
  expect(kopia.nazwa).toBe(`winna-piwniczka-kopia-${DZIS}.txt`);
  await expect(page.locator('#ostatnia-kopia')).toHaveText('Ostatnia kopia: 26.12.2026');

  await otworz(drugi);
  await wczytajKopie(drugi, kopia.tresc);
  await expect(komunikat(drugi)).toHaveText('Wczytano kopię. Dodane: 3. Zastąpione: 0. Pominięte: 0. Na listę „Chcę spróbować”: 1.');
  await porownajBazy(drugi, (await stanBazy(page)).magazyny);
  await drugi.click('#do-listy');
  expect((await naLiscie(drugi)).sort()).toEqual(['Modra Łódka', 'Srebrna Sowa', 'Zielony Lampion']);
  await otworzWpis(drugi, 'Srebrna Sowa');
  await widacObraz(drugi.locator('#s-foto'));
});

test('identyczne wpisy są pomijane, także przy drugim wczytaniu', async ({ page }) => {
  await przygotujDane(page);
  const przed = (await stanBazy(page)).magazyny;
  const kopia = await zapiszKopie(page);
  for (let i = 0; i < 2; i++) {
    await wczytajKopie(page, kopia.tresc);
    await expect(komunikat(page)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 3.');
  }
  await porownajBazy(page, przed);
});

test('przy różnicach pyta o każdy wpis: jeden pominięty, drugi zastąpiony', async ({ page }) => {
  await przygotujDane(page);
  const zKopii = await wino(page, 'Modra Łódka');
  const zdjecieZKopii = (await stanBazy(page)).magazyny.zdjecia.find((z) => z.id === zKopii.id);
  const kopia = await zapiszKopie(page);
  await page.click('#do-listy');
  await zmien(page, 'Srebrna Sowa', { notatka: 'zmieniona' });
  await zmien(page, 'Modra Łódka', { ocena: 5, zdjecie: await etykieta(page, '#2f5d3a') });
  const poZmianie = await wino(page, 'Srebrna Sowa');

  await wczytajKopie(page, kopia.tresc);
  for (let i = 1; i <= 2; i++) {
    await expect(page.locator('#licznik')).toHaveText(`Powtórka ${i} z 2`);
    const tytul = await page.locator('#tytul-powtorki').textContent();
    if (tytul.startsWith('Srebrna Sowa')) {
      await expect(page.locator('#roznice')).toContainText('Różnice: notatka.');
      await expect(page.locator('#roznice')).toContainText('zmieniona');
      await page.click('#pomin');
    } else {
      expect(tytul).toBe('Modra Łódka, 26.12.2026');
      await expect(page.locator('#roznice')).toContainText('Różnice: ocena i zdjęcie.');
      await page.click('#zastap');
    }
  }
  await expect(komunikat(page)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 1. Pominięte: 2.');
  expect(await wino(page, 'Srebrna Sowa')).toEqual(poZmianie);
  expect(await wino(page, 'Modra Łódka')).toEqual(zKopii);
  const zdjecia = (await stanBazy(page)).magazyny.zdjecia;
  expect(zdjecia).toHaveLength(2);
  expect(zdjecia.find((z) => z.id === zKopii.id)).toEqual(zdjecieZKopii);
});

for (const [sposob, przerwij] of [
  ['„Anuluj”', (strona) => strona.click('#przerwij')],
  ['„wstecz”', (strona) => strona.goBack()],
]) {
  test(`przerwanie przez ${sposob} niczego nie zmienia, nawet po jednej odpowiedzi`, async ({ page }) => {
    await przygotujDane(page);
    const kopia = await zapiszKopie(page);
    await page.click('#do-listy');
    await zmien(page, 'Srebrna Sowa', { notatka: 'zmieniona' });
    await zmien(page, 'Modra Łódka', { ocena: 5 });
    await usun(page, 'Zielony Lampion');
    const przed = (await stanBazy(page)).magazyny;

    await wczytajKopie(page, kopia.tresc);
    await expect(page.locator('#licznik')).toHaveText('Powtórka 1 z 2');
    await page.click('#zastap');
    await expect(page.locator('#licznik')).toHaveText('Powtórka 2 z 2');
    await przerwij(page);
    await expect(komunikat(page)).toHaveText('Przerwano. Nic się nie zmieniło.');
    await porownajBazy(page, przed);
  });
}

test('bez potwierdzenia nic się nie wczytuje', async ({ page }) => {
  await otworz(page);
  await page.click('#ustawienia');
  let pytanie = false;
  page.on('filechooser', () => { pytanie = true; });
  await page.click('#wczytaj-kopie');
  await expect(page.locator('#potwierdz-wczytanie')).toBeVisible();
  await page.click('#wczytaj-nie');
  await expect(page.locator('#potwierdz-wczytanie')).toBeHidden();
  expect(pytanie).toBe(false);
});

test('wpis usunięty z aplikacji wraca z kopii', async ({ page }) => {
  await przygotujDane(page);
  const przed = (await stanBazy(page)).magazyny;
  const kopia = await zapiszKopie(page);
  await page.click('#do-listy');
  await usun(page, 'Modra Łódka');
  await wczytajKopie(page, kopia.tresc);
  await expect(komunikat(page)).toHaveText('Wczytano kopię. Dodane: 1. Zastąpione: 0. Pominięte: 2.');
  await porownajBazy(page, przed);
});

test.describe('zły plik jest odrzucany w całości', () => {
  const linie = () => daneTestowe('kopia-v1.6.txt').trimEnd().split('\n');
  const zmienNaglowek = (zmiana) => { const l = linie(); const n = JSON.parse(l[0]); Object.assign(n.dane, zmiana); l[0] = JSON.stringify(n); return l; };
  const pliki = {
    'ucięty w połowie': () => { const t = linie().join('\n'); return t.slice(0, t.length / 2); },
    'bez ostatniej linii': () => linie().slice(0, -1).join('\n'),
    'bez jednego wina': () => { const l = linie(); l.splice(l.findIndex((x) => x.startsWith('{"rekord":"wino"')), 1); return l.join('\n'); },
    'bez zdjęcia, ze zmienioną liczbą': () => {
      const l = linie();
      l.splice(l.findIndex((x) => x.startsWith('{"rekord":"zdjecie"')), 1);
      const k = JSON.parse(l[l.length - 1]);
      k.dane.zdjecia--;
      l[l.length - 1] = JSON.stringify(k);
      return l.join('\n');
    },
    'z oceną 9': () => linie().map((x) => x.replace('"ocena":4.5', '"ocena":9')).join('\n'),
    'z innej aplikacji': () => zmienNaglowek({ aplikacja: 'inna' }).join('\n'),
    'zwykły tekst': () => 'Lista zakupów: chleb, masło',
    pusty: () => '',
  };
  for (const [nazwa, tresc] of Object.entries(pliki)) {
    test(nazwa, async ({ page }) => {
      await otworz(page);
      await dodajWino(page, { nazwa: 'Obecne Wino' });
      const przed = (await stanBazy(page)).magazyny;
      await wczytajKopie(page, tresc());
      await expect(komunikat(page)).toHaveText(/^Nie wczytano kopii\. .*uszkodzony\.$/);
      await porownajBazy(page, przed);
    });
  }

  test('z nowszej wersji aplikacji: prosi o aktualizację', async ({ page }) => {
    await otworz(page);
    await wczytajKopie(page, zmienNaglowek({ format: 99 }).join('\n'));
    await expect(komunikat(page)).toHaveText('Nie wczytano kopii. Ta kopia pochodzi z innej wersji aplikacji. Zaktualizuj aplikację.');
    expect((await stanBazy(page)).magazyny.wina).toEqual([]);
  });
});

for (const wersja of ['v1.3', 'v1.5', 'v1.6']) {
  test(`kopia z ${wersja} wczytuje się w obecnej aplikacji`, async ({ page, drugi }) => {
    const stare = (await wstawStareDane(drugi, `baza-${wersja}.json`)).bazy['winna-piwniczka'].magazyny;
    await otworz(page);
    await wczytajKopie(page, daneTestowe(`kopia-${wersja}.txt`));
    await expect(komunikat(page)).toHaveText(/^Wczytano kopię\. Dodane: 3\. Zastąpione: 0\. Pominięte: 0\./);
    // Pole „Profil” doszło w v1.6, a przy wczytaniu dostaje pustą wartość.
    await porownajBazy(page, { ...stare, wina: stare.wina.map((w) => ({ profil: '', ...w })) });

    // Ta sama kopia w aplikacji, która ma już te dane: nic się nie dubluje.
    await otworz(drugi);
    await wczytajKopie(drugi, daneTestowe(`kopia-${wersja}.txt`));
    await expect(komunikat(drugi)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 3.');
    await porownajBazy(drugi, stare);
  });
}

test('własna pozycja o tej samej nazwie nie dubluje się po wczytaniu', async ({ page, drugi }) => {
  await przygotujDane(page);
  const kopia = await zapiszKopie(page);
  await otworz(drugi);
  await noweWino(drugi);
  await drugi.click('#wiecej-pol');
  await drugi.click('.otworz[data-lista="szczep"]');
  await drugi.fill('#szukaj', 'zmyslak');
  await drugi.click('#dodaj-wlasna');
  await drugi.click('#gotowe');
  await wypelnij(drugi, { nazwa: 'Inne Wino', ocena: 3 });
  await drugi.click('#zapisz');
  await expect(drugi.locator('#ekran-lista')).toBeVisible();
  await wczytajKopie(drugi, kopia.tresc);
  await expect(komunikat(drugi)).toContainText('Dodane: 3.');
  expect((await stanBazy(drugi)).magazyny.wlasne.map((w) => w.nazwa)).toEqual(['zmyslak']);
});

test('format pliku: 1 bez listy „Chcę spróbować”, 2 z listą; szkicu w kopii nie ma', async ({ page }) => {
  const format = (tresc) => JSON.parse(tresc.split('\n')[0]).dane.format;
  await otworz(page);
  await dodajWino(page, { nazwa: 'Srebrna Sowa' });
  expect(format((await zapiszKopie(page)).tresc)).toBe(1);
  await page.click('#do-listy');
  await dodajDoSprobowania(page, 'Szary Zając');
  await page.click('#z-wina');
  const kopia = await zapiszKopie(page);
  expect(format(kopia.tresc)).toBe(2);
  expect(kopia.tresc.trimEnd().split('\n').map((l) => JSON.parse(l).rekord)).toEqual(['naglowek', 'wino', 'chce', 'koniec']);
});

test('przypomnienie o kopii: od 5 wpisów, znika po kopii, liczy od nowa', async ({ page }) => {
  await otworz(page);
  const pasek = page.locator('#pasek-kopii');
  let minuta = 0;
  const dodaj = async (ile) => {
    for (let i = 0; i < ile; i++) {
      await page.clock.setFixedTime(new Date(Date.UTC(2026, 11, 26, 11, ++minuta)));
      await dodajWino(page, { nazwa: `Wino ${minuta}` });
    }
  };
  await dodaj(4);
  await expect(pasek).toBeHidden();
  await dodaj(1);
  await expect(pasek).toContainText('5 wpisów bez kopii.');
  await page.click('#pasek-zamknij');
  await expect(pasek).toBeHidden();
  await otworz(page);
  await expect(pasek).toBeVisible();
  await Promise.all([page.waitForEvent('download'), page.click('#pasek-zrob')]);
  await page.click('#do-listy');
  await expect(pasek).toBeHidden();
  await dodaj(4);
  await expect(pasek).toBeHidden();
  await page.clock.setFixedTime(new Date(Date.UTC(2026, 11, 26, 13)));
  await zmien(page, 'Wino 1', { notatka: 'zmiana też się liczy' });
  await expect(pasek).toContainText('5 wpisów bez kopii.');
});
