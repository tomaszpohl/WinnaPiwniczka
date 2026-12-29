// Zapis i wczytanie kopii danych (specyfikacja, punkt 6).
'use strict';
const {
  test, expect, DZIS, otworz, stanBazy, wino, wstawStareDane, etykieta, dodajWino, dodajDoSprobowania, edytujPozycje, dodajZdjecieChce, noweWino, wypelnij,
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

for (const wersja of ['v1.3', 'v1.5', 'v1.6', 'v1.8', 'v1.9', 'v2.0', 'v2.1']) {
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

test.describe('zdjęcia w „Chcę spróbować” (Ogólne 46)', () => {
  const linie = (tresc) => tresc.trimEnd().split('\n').map((l) => JSON.parse(l));
  const plik = (rekordy) => rekordy.map((r) => JSON.stringify(r)).join('\n') + '\n';

  async function zeZdjeciem(strona) {
    await otworz(strona);
    await dodajWino(strona, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(strona) });
    await dodajDoSprobowania(strona, 'Szary Zając', 'z polecenia', await etykieta(strona, '#23395b', 900, 1200));
    await dodajDoSprobowania(strona, 'Modra Łódka');
    await strona.click('#z-wina');
  }

  test('kopia ma format 3 i odtwarza zdjęcia w pustej aplikacji', async ({ page, drugi }) => {
    await zeZdjeciem(page);
    const kopia = await zapiszKopie(page);
    expect(linie(kopia.tresc)[0].dane.format).toBe(3);
    await otworz(drugi);
    await wczytajKopie(drugi, kopia.tresc);
    await expect(komunikat(drugi)).toHaveText('Wczytano kopię. Dodane: 1. Zastąpione: 0. Pominięte: 0. Na listę „Chcę spróbować”: 2.');
    await porownajBazy(drugi, (await stanBazy(page)).magazyny);
    await drugi.click('#do-listy');
    await drugi.click('#z-chce');
    await widacObraz(drugi.getByAltText('Etykieta Szary Zając'));
    // Drugie wczytanie niczego nie dubluje.
    await drugi.click('#z-wina');
    await wczytajKopie(drugi, kopia.tresc);
    await expect(komunikat(drugi)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 1.');
    await porownajBazy(drugi, (await stanBazy(page)).magazyny);
  });

  test('bez zdjęć na liście plik ma format 2 i takie same pola jak w v1.8', async ({ page }) => {
    await otworz(page);
    await dodajDoSprobowania(page, 'Szary Zając', 'polecony przez sąsiadkę');
    await page.click('#z-wina');
    const nowa = linie((await zapiszKopie(page)).tresc);
    const stara = linie(daneTestowe('kopia-v1.8.txt'));
    expect(nowa[0].dane.format).toBe(stara[0].dane.format);
    const pozycja = (rekordy) => rekordy.find((r) => r.rekord === 'chce').dane;
    expect(Object.keys(pozycja(nowa))).toEqual(Object.keys(pozycja(stara)));
  });

  test('kopia zrobiona w v1.8 po powrocie: miniatura odtwarza się z dużego zdjęcia', async ({ page, drugi }) => {
    await zeZdjeciem(page);
    // Tak zapisuje v1.8: format 2, a zamiast danych miniatury pusty obiekt.
    const rekordy = linie((await zapiszKopie(page)).tresc);
    rekordy[0].dane.format = 2;
    rekordy.find((r) => r.rekord === 'chce' && r.dane.miniatura).dane.miniatura.dane = {};
    await otworz(drugi);
    await wczytajKopie(drugi, plik(rekordy));
    await expect(komunikat(drugi)).toContainText('Na listę „Chcę spróbować”: 2.');
    await drugi.click('#do-listy');
    await drugi.click('#z-chce');
    const obraz = drugi.getByAltText('Etykieta Szary Zając');
    await widacObraz(obraz);
    expect(await obraz.evaluate((i) => [i.naturalWidth, i.naturalHeight])).toEqual([312, 416]);
  });

  test('pozycja bez zdjęcia dostaje je z kopii, a pozycja ze zdjęciem nie traci go', async ({ page, drugi }) => {
    await zeZdjeciem(page);
    const wzor = (await stanBazy(page)).magazyny;
    const pelna = (await zapiszKopie(page)).tresc;
    // Ta sama lista bez zdjęć, np. po wczytaniu starszą wersją.
    const bez = linie(pelna);
    bez[0].dane.format = 2;
    const { id } = bez.find((r) => r.rekord === 'chce' && r.dane.zdjecieId).dane;
    const okrojone = bez.filter((r) => !(r.rekord === 'zdjecie' && r.dane.id === id));
    for (const r of okrojone) if (r.rekord === 'chce') { delete r.dane.zdjecieId; delete r.dane.miniatura; }
    okrojone[okrojone.length - 1].dane.zdjecia--;

    // Zdjęcie jest tylko w telefonie: od v2.0 aplikacja pyta, a „Pomiń” je zostawia.
    await wczytajKopie(page, plik(okrojone));
    await expect(page.locator('#roznice')).toContainText('Różnice: zdjęcie.');
    await page.click('#pomin');
    // Od v2.1 „Pomiń” przy pozycji z listy też się liczy (Ogólne 52).
    await expect(komunikat(page)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 2.');
    await porownajBazy(page, wzor);

    await otworz(drugi);
    await wczytajKopie(drugi, plik(okrojone));
    await expect(komunikat(drugi)).toContainText('Na listę „Chcę spróbować”: 2.');
    await wczytajKopie(drugi, pelna);
    await expect(komunikat(drugi)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 1. Dodane zdjęcia na liście „Chcę spróbować”: 1.');
    await porownajBazy(drugi, wzor);
  });

  test('plik bez zdjęcia pozycji jest odrzucany w całości', async ({ page, drugi }) => {
    await zeZdjeciem(page);
    const rekordy = linie((await zapiszKopie(page)).tresc);
    const { id } = rekordy.find((r) => r.rekord === 'chce' && r.dane.zdjecieId).dane;
    const uszkodzone = rekordy.filter((r) => !(r.rekord === 'zdjecie' && r.dane.id === id));
    uszkodzone[uszkodzone.length - 1].dane.zdjecia--;
    await otworz(drugi);
    await wczytajKopie(drugi, plik(uszkodzone));
    await expect(komunikat(drugi)).toHaveText('Nie wczytano kopii. W kopii brakuje zdjęcia. Plik jest uszkodzony.');
    const { wina, chce, zdjecia } = (await stanBazy(drugi)).magazyny;
    expect([wina, chce, zdjecia]).toEqual([[], [], []]);
  });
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

test.describe('przypomnienie obejmuje „Chcę spróbować” (Ogólne 47)', () => {
  const minuta = (page, m) => page.clock.setFixedTime(new Date(Date.UTC(2026, 11, 26, 12, m)));

  test('3 wina i 2 pozycje wywołują pasek, po kopii licznik zaczyna od zera, poprawka się liczy', async ({ page }) => {
    await otworz(page);
    const pasek = page.locator('#pasek-kopii');
    let m = 0;
    for (let i = 1; i <= 3; i++) { await minuta(page, ++m); await dodajWino(page, { nazwa: `Wino ${i}` }); }
    await minuta(page, ++m);
    await dodajDoSprobowania(page, 'Pozycja 1');
    await page.click('#z-wina');
    await expect(pasek).toBeHidden();
    await minuta(page, ++m);
    await dodajDoSprobowania(page, 'Pozycja 2');
    await page.click('#z-wina');
    await expect(pasek).toContainText('5 wpisów bez kopii.');

    await minuta(page, ++m);
    await Promise.all([page.waitForEvent('download'), page.click('#pasek-zrob')]);
    await page.click('#do-listy');
    await expect(pasek).toBeHidden();
    await expect(page.locator('#pasek-ile')).toHaveText('0 wpisów bez kopii.');

    for (let i = 3; i <= 6; i++) { await minuta(page, ++m); await dodajDoSprobowania(page, `Pozycja ${i}`); }
    await page.click('#z-wina');
    await expect(pasek).toBeHidden();
    await page.click('#z-chce');
    // Otwarcie i zapis bez zmian się nie liczą, poprawka starej pozycji tak.
    await minuta(page, ++m);
    await edytujPozycje(page, 'Pozycja 1');
    await page.click('#chce-zapisz');
    await expect(page.locator('#ekran-lista')).toBeVisible();
    await expect(page.locator('#pasek-ile')).toHaveText('4 wpisy bez kopii.');
    await edytujPozycje(page, 'Pozycja 1');
    await page.fill('#chce-notatka', 'poprawiona');
    await page.click('#chce-zapisz');
    await page.click('#z-wina');
    await expect(pasek).toContainText('5 wpisów bez kopii.');
    // Usunięcia się nie liczą.
    await page.click('#z-chce');
    await edytujPozycje(page, 'Pozycja 1');
    await page.click('#chce-usun');
    await page.click('#chce-usun-tak');
    await page.click('#z-wina');
    await expect(pasek).toBeHidden();
  });
});

test.describe('różnice w „Chcę spróbować” przy wczytaniu (Ogólne 48)', () => {
  const linie = (tresc) => tresc.trimEnd().split('\n').map((l) => JSON.parse(l));
  const plik = (rekordy) => rekordy.map((r) => JSON.stringify(r)).join('\n') + '\n';

  async function kopiaIZmiany(page) {
    await otworz(page);
    await dodajWino(page, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(page) });
    await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia', await etykieta(page, '#23395b'));
    await dodajDoSprobowania(page, 'Modra Łódka', 'stara notatka');
    await dodajDoSprobowania(page, 'Zielony Lampion');
    await page.click('#z-wina');
    const kopia = (await zapiszKopie(page)).tresc;
    const zKopii = (await stanBazy(page)).magazyny;
    await page.click('#do-listy');
    await page.click('#z-chce');
    await page.clock.setFixedTime(new Date('2026-12-27T12:00:00+01:00'));
    await edytujPozycje(page, 'Szary Zając');
    await page.fill('#chce-nazwa', 'Szary Zając 2020');
    await dodajZdjecieChce(page, await etykieta(page, '#2f5d3a'));
    await page.click('#chce-zapisz');
    await edytujPozycje(page, 'Modra Łódka');
    await page.fill('#chce-notatka', 'nowa notatka');
    await dodajZdjecieChce(page, await etykieta(page, '#7a2036'));
    await page.click('#chce-zapisz');
    await expect(page.locator('#ekran-lista')).toBeVisible();
    await page.click('#z-wina');
    return { kopia, zKopii };
  }

  test('pyta o każdą różną pozycję: jedna zostaje, druga wraca z kopii; bez osieroconych zdjęć', async ({ page }) => {
    const { kopia, zKopii } = await kopiaIZmiany(page);
    const przed = (await stanBazy(page)).magazyny;
    await wczytajKopie(page, kopia);
    for (let i = 1; i <= 2; i++) {
      await expect(page.locator('#licznik')).toHaveText(`Powtórka ${i} z 2 · Chcę spróbować`);
      if ((await page.locator('#tytul-powtorki').textContent()) === 'Szary Zając 2020') {
        await expect(page.locator('#roznice')).toContainText('Różnice: nazwa i zdjęcie.');
        await expect(page.locator('#roznice img')).toHaveCount(2);
        await page.click('#pomin');
      } else {
        await expect(page.locator('#tytul-powtorki')).toHaveText('Modra Łódka');
        await expect(page.locator('#roznice')).toContainText('Różnice: notatka i zdjęcie.');
        await expect(page.locator('#roznice')).toContainText('Bez zdjęcia');
        await page.click('#zastap');
      }
    }
    await expect(komunikat(page)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 2. Zastąpione na liście „Chcę spróbować”: 1.');
    const po = (await stanBazy(page)).magazyny;
    const wedlug = (stan, nazwa) => stan.chce.find((p) => p.nazwa === nazwa);
    expect(wedlug(po, 'Szary Zając 2020')).toEqual(wedlug(przed, 'Szary Zając 2020'));
    expect(wedlug(po, 'Modra Łódka')).toEqual(wedlug(zKopii, 'Modra Łódka'));
    expect(po.wina).toEqual(przed.wina);
    // Zostają: zdjęcie wina i zdjęcie „Szary Zając 2020”.
    const bez = wedlug(przed, 'Modra Łódka').id;
    expect(po.zdjecia).toEqual(przed.zdjecia.filter((z) => z.id !== bez));
    expect(po.zdjecia).toHaveLength(2);
  });

  test('„Zastąp” przywraca nazwę i zdjęcie z kopii, a drugie wczytanie o nic nie pyta', async ({ page }) => {
    const { kopia, zKopii } = await kopiaIZmiany(page);
    await wczytajKopie(page, kopia);
    await page.click('#zastap');
    await expect(page.locator('#licznik')).toHaveText('Powtórka 2 z 2 · Chcę spróbować');
    await page.click('#zastap');
    await expect(komunikat(page)).toContainText('Zastąpione na liście „Chcę spróbować”: 2.');
    await porownajBazy(page, zKopii);
    await wczytajKopie(page, kopia);
    await expect(komunikat(page)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 1.');
  });

  test('przerwanie niczego nie zmienia; najpierw są wina, potem lista', async ({ page }) => {
    const { kopia } = await kopiaIZmiany(page);
    await zmien(page, 'Srebrna Sowa', { notatka: 'zmieniona' });
    const przed = (await stanBazy(page)).magazyny;
    await wczytajKopie(page, kopia);
    await expect(page.locator('#licznik')).toHaveText('Powtórka 1 z 3');
    await page.click('#zastap');
    await expect(page.locator('#licznik')).toHaveText('Powtórka 2 z 3 · Chcę spróbować');
    await page.click('#zastap');
    await page.goBack();
    await expect(komunikat(page)).toHaveText('Przerwano. Nic się nie zmieniło.');
    await porownajBazy(page, przed);
  });

  test('sama data zmiany albo jej brak to nie różnica', async ({ page }) => {
    await kopiaIZmiany(page);
    const kopia = linie((await zapiszKopie(page)).tresc);
    const przed = (await stanBazy(page)).magazyny;
    expect(kopia.filter((r) => r.rekord === 'chce' && r.dane.zmieniono)).toHaveLength(2);
    for (const zmiana of [(d) => { delete d.zmieniono; }, (d) => { d.zmieniono = '2027-01-01T00:00:00.000Z'; }]) {
      for (const r of kopia) if (r.rekord === 'chce') zmiana(r.dane);
      await wczytajKopie(page, plik(kopia));
      await expect(komunikat(page)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 1.');
      await porownajBazy(page, przed);
    }
  });

  test('zdjęcie tylko w kopii (48.11): samo dodaje się bez pytania, z inną notatką aplikacja pyta', async ({ page, drugi }) => {
    await otworz(page);
    await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia', await etykieta(page));
    await page.click('#z-wina');
    const kopia = linie((await zapiszKopie(page)).tresc);
    const wzor = (await stanBazy(page)).magazyny;
    const bez = kopia.filter((r) => r.rekord !== 'zdjecie').map((r) => JSON.parse(JSON.stringify(r)));
    for (const r of bez) if (r.rekord === 'chce') { delete r.dane.zdjecieId; delete r.dane.miniatura; }
    bez[bez.length - 1].dane.zdjecia = 0;

    await otworz(drugi);
    await wczytajKopie(drugi, plik(bez));
    await expect(komunikat(drugi)).toContainText('Na listę „Chcę spróbować”: 1.');
    const inna = JSON.parse(JSON.stringify(kopia));
    inna.find((r) => r.rekord === 'chce').dane.notatka = 'inna';
    await wczytajKopie(drugi, plik(inna));
    await expect(drugi.locator('#roznice')).toContainText('Różnice: notatka i zdjęcie.');
    await drugi.click('#pomin');
    await expect(komunikat(drugi)).toContainText('Wczytano kopię.');
    expect((await stanBazy(drugi)).magazyny.zdjecia).toEqual([]);

    await wczytajKopie(drugi, plik(kopia));
    await expect(komunikat(drugi)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 0. Dodane zdjęcia na liście „Chcę spróbować”: 1.');
    await porownajBazy(drugi, wzor);
  });

  test('kopia z poprawioną pozycją zachowuje datę zmiany i nie zmienia formatu', async ({ page, drugi }) => {
    await kopiaIZmiany(page);
    const kopia = (await zapiszKopie(page)).tresc;
    expect(linie(kopia)[0].dane.format).toBe(3);
    await otworz(drugi);
    await wczytajKopie(drugi, kopia);
    await expect(komunikat(drugi)).toContainText('Na listę „Chcę spróbować”: 3.');
    await porownajBazy(drugi, (await stanBazy(page)).magazyny);
  });
});
