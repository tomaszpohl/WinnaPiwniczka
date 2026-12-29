// Aktualizacja z prawdziwej v1.9, v2.0, v2.1, v2.2, v2.3 i v2.4, powrót do nich i kopie w obie strony. Kod starych wersji pochodzi z historii repozytorium.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  test, expect, przygotujStrone, otworz, stanBazy, etykieta, widacObraz, dodajWino, dodajDoSprobowania, edytujPozycje, dodajZdjecieChce,
  dodajButelke, edytujButelke, otwieram, kartaButelki, butelki, butelkiZ, bezOsieroconychZdjec, ustawOcene, zapiszKopie, wczytajKopie, poNumerze,
  wstawStareDane, daneTestowe, wino, butelka, wypelnijPola, otworzWpis, polaSzczegolow, poprawWlasna, usunWlasna,
} = require('./pomoc');
const { uruchom } = require('./serwer');
const { kodWersji, REPO } = require('./wersje');

function wgrajObecna(folder) {
  for (const plik of fs.readdirSync(REPO).filter((p) => /\.(?:js|html|css|png|webmanifest)$/.test(p))) fs.copyFileSync(path.join(REPO, plik), path.join(folder, plik));
}
const numer = async (strona) => strona.evaluate(() => WERSJA_APLIKACJI);
const szkice = async (strona) => { const s = await stanBazy(strona, 'winna-piwniczka-szkic'); return s ? s.magazyny.szkic : []; };
const ODRZUCONA = 'Nie wczytano kopii. Ta kopia pochodzi z innej wersji aplikacji. Zaktualizuj aplikację.';
// Tylko te pola pozycji „Chcę spróbować” zna wersja przed v2.4. Resztę gubi przy wczytaniu kopii.
const znaneWStarej = ({ id, nazwa, notatka, utworzono, zmieniono, zdjecieId, miniatura }) => JSON.parse(JSON.stringify({ id, nazwa, notatka, utworzono, zmieniono, zdjecieId, miniatura }));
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

  // Kopię z nowymi polami pusta v1.9 odrzuca, a swoją po powrocie wczytuje: wszystko oprócz daty zmiany i nowych pól.
  const pusty = await nowyTelefon();
  await otworz(pusty);
  await wczytajKopie(pusty, kopia20);
  await expect(komunikat(pusty)).toHaveText(ODRZUCONA);
  await telefon.click('#z-wina');
  await wczytajKopie(pusty, (await zapiszKopie(telefon)).tresc);
  await telefon.click('#do-listy');
  await telefon.click('#z-chce');
  await expect(komunikat(pusty)).toHaveText('Wczytano kopię. Dodane: 1. Zastąpione: 0. Pominięte: 0. Na listę „Chcę spróbować”: 2.');
  const wPustym = (await stanBazy(pusty)).magazyny;
  const bezDaty = dane20.magazyny.chce.map((p) => { const { zmieniono, ...reszta } = znaneWStarej(p); return reszta; });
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
  for (const m of ['wina', 'zdjecia']) expect(poNumerze(koniec[m]), m).toEqual(poNumerze(dane19.magazyny[m]));
  // Pozycja zapisana wcześniej w v2.4 zachowuje nowe pola, bo kopia z v1.9 ich nie zna (61.21).
  expect(poNumerze(koniec.chce).map(znaneWStarej)).toEqual(poNumerze(dane19.magazyny.chce));

  await telefon.context().close();
  await pusty.context().close();
  await serwer.zamknij();
  fs.rmSync(folder, { recursive: true });
});

// Butelki leżą w magazynie „zdjecia” (decyzje.md, wariant 1.3): v2.0 ich nie widzi, ale też nie rusza.
test('v2.0 → obecna wersja z butelkami → v2.0 → obecna wersja: nic nie ginie', async ({ browser, contextOptions, bledy }) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'winna-powrot-'));
  const serwer = await uruchom(folder);
  const nowyTelefon = async () => {
    const okno = await browser.newContext({ ...contextOptions, baseURL: serwer.adres });
    const strona = await okno.newPage();
    await przygotujStrone(strona, bledy);
    await otworz(strona);
    return strona;
  };
  const wgraj20 = () => { kodWersji('v2.0', folder); fs.rmSync(path.join(folder, 'dom.js'), { force: true }); };

  wgraj20();
  const telefon = await nowyTelefon();
  expect(await numer(telefon)).toBe('2.0');
  await dodajWino(telefon, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(telefon) });
  await dodajDoSprobowania(telefon, 'Szary Zając', 'z polecenia', await etykieta(telefon, '#23395b', 900, 1200));
  const dane20 = await stanBazy(telefon);

  // Aktualizacja niczego nie zmienia, a wersja bazy zostaje ta sama także po dodaniu butelek.
  wgrajObecna(folder);
  await otworz(telefon);
  expect(await numer(telefon)).not.toBe('2.0');
  expect(await stanBazy(telefon)).toEqual(dane20);
  await dodajButelke(telefon, { nazwa: 'Wzgórze Lisa', sztuk: 3, rocznik: '2022', zdjecie: await etykieta(telefon, '#2f5d3a') });
  await dodajButelke(telefon, { nazwa: 'Modra Łódka', sztuk: 2 });
  await telefon.click('#z-wina');
  const kopia21 = (await zapiszKopie(telefon)).tresc;
  await telefon.click('#do-listy');
  await telefon.click('#z-dom');
  await edytujButelke(telefon, 'Modra Łódka');
  await telefon.fill('#but-cena', '15');
  await expect.poll(async () => (await szkice(telefon)).length).toBe(2);
  const dane21 = await stanBazy(telefon);
  expect(dane21.wersja).toBe(dane20.wersja);
  const butelki21 = butelkiZ(dane21);

  // Powrót: v2.0 otwiera dane, niczego nie zmienia i nie rusza szkicu butelki.
  wgraj20();
  await otworz(telefon);
  expect(await numer(telefon)).toBe('2.0');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  expect(await stanBazy(telefon)).toEqual(dane21);
  expect(await szkice(telefon)).toHaveLength(2);
  await telefon.click('#z-chce');
  await expect(telefon.locator('#chce-lista li b')).toHaveText(['Szary Zając']);

  // Zwykła praca w v2.0 nie rusza butelek ani ich zdjęć.
  await telefon.getByRole('button', { name: 'Spróbowałem: Szary Zając' }).click();
  await ustawOcene(telefon, 3);
  await telefon.click('#zapisz');
  await telefon.click('#s-usun');
  await telefon.click('#usun-tak');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await dodajWino(telefon, { nazwa: 'Drugie Wino', zdjecie: await etykieta(telefon) });
  expect(butelkiZ(await stanBazy(telefon))).toEqual(butelki21);
  await bezOsieroconychZdjec(telefon);

  // Kopię z butelkami v2.0 odrzuca w całości, zamiast po cichu je zgubić.
  const pusty = await nowyTelefon();
  await wczytajKopie(pusty, kopia21);
  await expect(komunikat(pusty)).toHaveText('Nie wczytano kopii. Ta kopia pochodzi z innej wersji aplikacji. Zaktualizuj aplikację.');
  expect((await stanBazy(pusty)).magazyny.wina).toEqual([]);

  // Kopia zrobiona w v2.0 po powrocie: v2.0 ją wczytuje, a obecna wersja znajduje w niej też butelki.
  const kopia20 = (await zapiszKopie(telefon)).tresc;
  await wczytajKopie(pusty, kopia20);
  await expect(komunikat(pusty)).toContainText('Dodane: 2.');

  // Znowu obecna wersja: butelki, zdjęcia i przerwana edycja są na miejscu.
  wgrajObecna(folder);
  const swiezy = await nowyTelefon();
  await wczytajKopie(swiezy, kopia20);
  await expect(komunikat(swiezy)).toHaveText('Wczytano kopię. Dodane: 2. Zastąpione: 0. Pominięte: 0. Do „W domu”: 2 (5 szt.).');
  const wzor = await stanBazy(telefon);
  const wSwiezym = await stanBazy(swiezy);
  for (const m of ['wina', 'chce']) expect(poNumerze(wSwiezym.magazyny[m]), m).toEqual(poNumerze(wzor.magazyny[m]));
  // v2.0 gubi w kopii miniaturę butelki, a obecna wersja robi ją od nowa z dużego zdjęcia.
  const bezMiniatur = (stan) => poNumerze(stan.magazyny.zdjecia).map((z) => (z.butelka ? { ...z, butelka: { ...z.butelka, miniatura: Boolean(z.butelka.miniatura) } } : z));
  expect(bezMiniatur(wSwiezym)).toEqual(bezMiniatur(wzor));
  await swiezy.click('#do-listy');
  await swiezy.click('#z-dom');
  await widacObraz(swiezy.getByAltText('Etykieta Wzgórze Lisa'));

  await otworz(telefon);
  await expect(telefon.locator('#but-cena')).toHaveValue('15');
  await telefon.click('#but-zapisz');
  await otwieram(telefon, 'Wzgórze Lisa');
  await ustawOcene(telefon, 5);
  await telefon.click('#zapisz');
  await telefon.click('#s-do-listy');
  await telefon.click('#z-dom');
  await expect(kartaButelki(telefon, 'Wzgórze Lisa')).toContainText('2 szt.');
  expect((await butelki(telefon)).map((b) => b.sztuk).sort()).toEqual([2, 2]);
  await bezOsieroconychZdjec(telefon);

  for (const t of [telefon, pusty, swiezy]) await t.context().close();
  await serwer.zamknij();
  fs.rmSync(folder, { recursive: true });
});

// v2.2 nie zmienia układu bazy ani kopii: v2.1 otwiera dane po poprawkach, usunięciach i bez zdjęć.
test('v2.1 → obecna wersja → v2.1 → obecna wersja: poprawki, usunięte pozycje i zdjęcia, kopie w obie strony', async ({ browser, contextOptions, bledy }) => {
  test.slow();
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'winna-powrot-'));
  const serwer = await uruchom(folder);
  const nowyTelefon = async (plik) => {
    const okno = await browser.newContext({ ...contextOptions, baseURL: serwer.adres });
    const strona = await okno.newPage();
    await przygotujStrone(strona, bledy);
    if (plik) await wstawStareDane(strona, plik);
    await otworz(strona);
    return strona;
  };
  const wgraj21 = () => { kodWersji('v2.1', folder); fs.rmSync(path.join(folder, 'wlasne.js'), { force: true }); };
  const wszystko = async (strona) => { const s = await stanBazy(strona); return { ...s, magazyny: Object.fromEntries(Object.entries(s.magazyny).map(([m, r]) => [m, poNumerze(r)])) }; };

  // Aktualizacja sama niczego nie zmienia.
  wgraj21();
  const telefon = await nowyTelefon('baza-v2.1.json');
  expect(await numer(telefon)).toBe('2.1');
  const dane21 = await wszystko(telefon);
  wgrajObecna(folder);
  await otworz(telefon);
  expect(await numer(telefon)).not.toBe('2.1');
  expect(await wszystko(telefon)).toEqual(dane21);

  // Poprawka kraju, połączenie szczepu, usunięcie pozycji i trzech zdjęć.
  await poprawWlasna(telefon, 'Zielona Wyspaa', 'Zielona Wyspa');
  await poprawWlasna(telefon, 'Rieslng', 'Riesling');
  await usunWlasna(telefon, 'Zmyślak');
  await telefon.click('#do-ustawien');
  await telefon.click('#do-listy');
  await otworzWpis(telefon, 'Srebrna Sowa');
  await telefon.click('#s-edytuj');
  await telefon.click('#usun-zdjecie');
  await telefon.click('#zapisz');
  await telefon.click('#s-do-listy');
  await telefon.click('#z-chce');
  await edytujPozycje(telefon, 'Błękitna Latarnia');
  await telefon.click('#chce-usun-zdjecie');
  await telefon.click('#chce-zapisz');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await telefon.click('#z-dom');
  await edytujButelke(telefon, 'Srebrna Sowa');
  await telefon.click('#but-usun-zdjecie');
  await telefon.click('#but-zapisz');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await bezOsieroconychZdjec(telefon);
  await telefon.click('#z-wina');
  const kopia22 = (await zapiszKopie(telefon)).tresc;
  const dane22 = await wszystko(telefon);
  expect(dane22.wersja).toBe(dane21.wersja);

  // Powrót: prawdziwa v2.1 otwiera dane, niczego nie zmienia i zna poprawione nazwy.
  wgraj21();
  await otworz(telefon);
  expect(await numer(telefon)).toBe('2.1');
  expect(await wszystko(telefon)).toEqual(dane22);
  await otworzWpis(telefon, 'Zielony Lampion');
  expect(await polaSzczegolow(telefon)).toMatchObject({ Kraj: 'Zielona Wyspa', Szczep: 'Regent, Riesling, Rondo' });
  await telefon.click('#s-do-listy');
  await otworzWpis(telefon, 'Srebrna Sowa');
  await expect(telefon.locator('#s-bez-zdjecia')).toBeVisible();
  // Edycja wina i butelki bez zdjęcia w v2.1 działa i nie zostawia śmieci.
  await telefon.click('#s-edytuj');
  await telefon.fill('#profil', 'z powrotu');
  await telefon.click('#zapisz');
  await telefon.click('#s-do-listy');
  await telefon.click('#z-dom');
  await edytujButelke(telefon, 'Srebrna Sowa');
  await telefon.fill('#but-cena', '20');
  await telefon.click('#but-zapisz');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await bezOsieroconychZdjec(telefon);

  // Kopię z nowymi polami pusta v2.1 odrzuca, zamiast po cichu je zgubić (61.14).
  const pusty = await nowyTelefon();
  expect(await numer(pusty)).toBe('2.1');
  await wczytajKopie(pusty, kopia22);
  await expect(komunikat(pusty)).toHaveText(ODRZUCONA);

  // Znowu obecna wersja: kopia z v2.1 po powrocie i oryginalna starsza kopia.
  await telefon.click('#z-wina');
  const kopiaPowrotu = (await zapiszKopie(telefon)).tresc;
  const danePowrotu = await wszystko(telefon);
  await wczytajKopie(pusty, kopiaPowrotu);
  await expect(komunikat(pusty)).toHaveText('Wczytano kopię. Dodane: 3. Zastąpione: 0. Pominięte: 0. Na listę „Chcę spróbować”: 2. Do „W domu”: 2 (5 szt.).');
  expect((await wszystko(pusty)).magazyny).toEqual({ ...danePowrotu.magazyny, chce: danePowrotu.magazyny.chce.map(znaneWStarej) });
  wgrajObecna(folder);
  await otworz(telefon);
  expect(await wszystko(telefon)).toEqual(danePowrotu);
  const swiezy = await nowyTelefon();
  await wczytajKopie(swiezy, kopiaPowrotu);
  await expect(komunikat(swiezy)).toContainText('Dodane: 3.');
  expect((await wszystko(swiezy)).magazyny).toEqual(danePowrotu.magazyny);
  const zeStarej = await nowyTelefon();
  await wczytajKopie(zeStarej, daneTestowe('kopia-v2.1.txt'));
  await expect(komunikat(zeStarej)).toContainText('Dodane: 3.');
  expect((await wszystko(zeStarej)).magazyny).toEqual(dane21.magazyny);

  for (const t of [telefon, pusty, swiezy, zeStarej]) await t.context().close();
  await serwer.zamknij();
  fs.rmSync(folder, { recursive: true });
});

test('szkic z usuniętym zdjęciem w prawdziwej v2.1: otwiera się, zdjęcie wraca do formularza, a dane są całe', async ({ browser, contextOptions, bledy }) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'winna-powrot-'));
  const serwer = await uruchom(folder);
  wgrajObecna(folder);
  const okno = await browser.newContext({ ...contextOptions, baseURL: serwer.adres });
  const telefon = await okno.newPage();
  await przygotujStrone(telefon, bledy);
  await wstawStareDane(telefon, 'baza-v2.1.json');
  await otworz(telefon);
  const przed = await stanBazy(telefon);
  await otworzWpis(telefon, 'Srebrna Sowa');
  await telefon.click('#s-edytuj');
  await telefon.click('#usun-zdjecie');
  await expect.poll(async () => (await szkice(telefon)).length).toBe(2);
  kodWersji('v2.1', folder);
  await otworz(telefon);
  expect(await numer(telefon)).toBe('2.1');
  await expect(telefon.locator('#tytul-form')).toHaveText('Edycja wpisu');
  await widacObraz(telefon.locator('#foto-podglad'));
  expect(await stanBazy(telefon)).toEqual(przed);
  await okno.close();
  await serwer.zamknij();
  fs.rmSync(folder, { recursive: true });
});

// v2.3 zmienia tylko ochronę przed drugim dotknięciem.
test('v2.2 → obecna wersja → v2.2: dane się nie zmieniają, a kopie wczytują się w obie strony', async ({ browser, contextOptions, bledy }) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'winna-powrot-'));
  const serwer = await uruchom(folder);
  const nowyTelefon = async (plik) => {
    const okno = await browser.newContext({ ...contextOptions, baseURL: serwer.adres });
    const strona = await okno.newPage();
    await przygotujStrone(strona, bledy);
    if (plik) await wstawStareDane(strona, plik);
    await otworz(strona);
    return strona;
  };
  const wszystko = async (strona) => Object.fromEntries(Object.entries((await stanBazy(strona)).magazyny).map(([m, r]) => [m, poNumerze(r)]));

  kodWersji('v2.2', folder);
  const telefon = await nowyTelefon('baza-v2.1.json');
  expect(await numer(telefon)).toBe('2.2');
  await poprawWlasna(telefon, 'Zielona Wyspaa', 'Zielona Wyspa');
  await telefon.click('#do-ustawien');
  const kopia22 = (await zapiszKopie(telefon)).tresc;
  const dane22 = await wszystko(telefon);

  wgrajObecna(folder);
  await otworz(telefon);
  expect(await numer(telefon)).not.toBe('2.2');
  expect(await wszystko(telefon)).toEqual(dane22);
  const pusty = await nowyTelefon();
  await wczytajKopie(pusty, kopia22);
  await expect(komunikat(pusty)).toContainText('Dodane: 3.');
  expect(await wszystko(pusty)).toEqual(dane22);
  await dodajWino(telefon, { nazwa: 'Nowe Wino' });
  const kopia23 = (await zapiszKopie(telefon)).tresc;
  const dane23 = await wszystko(telefon);

  kodWersji('v2.2', folder);
  await otworz(telefon);
  expect(await numer(telefon)).toBe('2.2');
  expect(await wszystko(telefon)).toEqual(dane23);
  const stary = await nowyTelefon();
  await wczytajKopie(stary, kopia23);
  await expect(komunikat(stary)).toContainText('Dodane: 4.');
  expect(await wszystko(stary)).toEqual(dane23);

  for (const t of [telefon, pusty, stary]) await t.context().close();
  await serwer.zamknij();
  fs.rmSync(folder, { recursive: true });
});

// v2.4 dodaje pola w „Chcę spróbować” i w butelkach. Baza i nazwy magazynów zostają.
test('v2.3 → v2.4 → prawdziwa v2.3 → v2.4: nowe pola zostają, także po edycji w v2.3, a kopie działają w obie strony', async ({ browser, contextOptions, bledy }) => {
  test.slow();
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'winna-powrot-'));
  const serwer = await uruchom(folder);
  const nowyTelefon = async (plik) => {
    const okno = await browser.newContext({ ...contextOptions, baseURL: serwer.adres });
    const strona = await okno.newPage();
    await przygotujStrone(strona, bledy);
    if (plik) await wstawStareDane(strona, plik);
    await otworz(strona);
    return strona;
  };
  const wgraj23 = () => { kodWersji('v2.3', folder); fs.rmSync(path.join(folder, 'pola.js'), { force: true }); };
  const wszystko = async (strona) => { const s = await stanBazy(strona); return { ...s, magazyny: Object.fromEntries(Object.entries(s.magazyny).map(([m, r]) => [m, poNumerze(r)])) }; };
  const format = (tresc) => JSON.parse(tresc.split('\n')[0]).dane.format;
  const PELNE = { producent: 'Winnica Pod Lasem', kraj: 'Polska', region: 'Dolny Śląsk', szczepy: ['Rieslng', 'Regent'], kolor: 'białe', rodzaj: 'wytrawne', profil: 'gruszka' };

  wgraj23();
  const telefon = await nowyTelefon('baza-v2.3.json');
  expect(await numer(telefon)).toBe('2.3');
  const dane23 = await wszystko(telefon);

  // Aktualizacja niczego nie zmienia, a kopia ma stary format, dopóki nic nie zapisano w v2.4 (61.14).
  wgrajObecna(folder);
  await otworz(telefon);
  expect(await wszystko(telefon)).toEqual(dane23);
  const kopiaPrzed = (await zapiszKopie(telefon)).tresc;
  expect(format(kopiaPrzed)).toBe(4);
  await telefon.click('#do-listy');

  // Pozycja i butelka ze wszystkimi polami, edycja butelki z v2.3 i poprawka własnej pozycji.
  await telefon.click('#z-chce');
  await telefon.click('#chce-dodaj');
  await telefon.fill('#chce-nazwa', 'Cicha Dolina');
  await wypelnijPola(telefon, 'chce-', { ...PELNE, rocznik: '2021', cena: '40', miejsce: 'Targ' });
  await telefon.click('#chce-zapisz');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await telefon.click('#z-dom');
  await telefon.click('#dom-dodaj');
  await telefon.fill('#but-nazwa', 'Stary Dąb');
  await wypelnijPola(telefon, 'but-', PELNE);
  await telefon.click('#but-zapisz');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await edytujButelke(telefon, 'Srebrna Sowa');
  await telefon.click('#but-wiecej');
  await telefon.click('#but-zapisz');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await telefon.click('#z-wina');
  await poprawWlasna(telefon, 'Rieslng', 'Riesling');
  expect((await butelka(telefon, 'Stary Dąb')).szczepy).toEqual(['Riesling', 'Regent']);
  await telefon.click('#do-ustawien');
  const kopia24 = (await zapiszKopie(telefon)).tresc;
  expect(format(kopia24)).toBe(5);
  await telefon.click('#do-listy');
  const dane24 = await wszystko(telefon);
  expect(dane24.wersja).toBe(dane23.wersja);

  // Powrót do prawdziwej v2.3: wszystko się otwiera i zostaje. Edycja w v2.3 nie gubi nowych pól.
  wgraj23();
  await otworz(telefon);
  expect(await numer(telefon)).toBe('2.3');
  expect(await wszystko(telefon)).toEqual(dane24);
  await telefon.click('#z-chce');
  await edytujPozycje(telefon, 'Cicha Dolina');
  await telefon.fill('#chce-notatka', 'z v2.3');
  await telefon.click('#chce-zapisz');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await telefon.click('#z-dom');
  await edytujButelke(telefon, 'Stary Dąb');
  await telefon.fill('#but-sztuk', '4');
  await telefon.click('#but-zapisz');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  const poEdycji = await wszystko(telefon);
  const w24 = dane24.magazyny.chce.find((p) => p.nazwa === 'Cicha Dolina');
  expect(poEdycji.magazyny.chce.find((p) => p.id === w24.id)).toEqual({ ...w24, notatka: 'z v2.3', zmieniono: '2026-12-26T11:00:00.000Z' });
  const b24 = butelkiZ(dane24).find((b) => b.nazwa === 'Stary Dąb');
  expect(await butelka(telefon, 'Stary Dąb')).toEqual({ ...b24, sztuk: 4, zmieniono: '2026-12-26T11:00:00.000Z' });

  // Kopie: v2.3 wczytuje tę sprzed zmian, a kopię z nowymi polami odrzuca w całości.
  const pusty = await nowyTelefon();
  await wczytajKopie(pusty, kopia24);
  await expect(komunikat(pusty)).toHaveText(ODRZUCONA);
  expect((await stanBazy(pusty)).magazyny.wina).toEqual([]);
  await wczytajKopie(pusty, kopiaPrzed);
  await expect(komunikat(pusty)).toContainText('Dodane: 3.');
  expect((await wszystko(pusty)).magazyny).toEqual(dane23.magazyny);

  // Butelka dodana w v2.3 przez „Mam w domu” nie ma nowych pól.
  await telefon.click('#z-wina');
  await otworzWpis(telefon, 'Zielony Lampion');
  await telefon.click('#s-dom');
  await telefon.click('#but-zapisz');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await telefon.click('#z-wina');
  const kopiaPowrotu = (await zapiszKopie(telefon)).tresc;
  expect(format(kopiaPowrotu)).toBe(4);
  const danePowrotu = await wszystko(telefon);

  // Znowu v2.4: nic się nie zmieniło, a kopia zrobiona w v2.3 po powrocie ma w środku nowe pola mimo formatu 4.
  wgrajObecna(folder);
  await otworz(telefon);
  expect(await wszystko(telefon)).toEqual(danePowrotu);
  for (const [tresc, dane] of [[kopiaPowrotu, danePowrotu], [kopia24, dane24]]) {
    const swiezy = await nowyTelefon();
    await wczytajKopie(swiezy, tresc);
    await expect(komunikat(swiezy)).toContainText('Dodane: 3.');
    expect((await wszystko(swiezy)).magazyny).toEqual(dane.magazyny);
    await swiezy.context().close();
  }
  await telefon.click('#z-dom');
  await otwieram(telefon, 'Zielony Lampion');
  expect(await telefon.evaluate(() => wpis.szczepy)).toEqual((await wino(telefon, 'Zielony Lampion')).szczepy);
  await telefon.click('#anuluj');
  await bezOsieroconychZdjec(telefon);

  for (const t of [telefon, pusty]) await t.context().close();
  await serwer.zamknij();
  fs.rmSync(folder, { recursive: true });
});

test('szkice z prawdziwej v2.3: edycja starej butelki i „Mam w domu” dostają dane z wpisu, a szkic z v2.4 otwiera się w v2.3', async ({ browser, contextOptions, bledy }) => {
  test.slow();
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'winna-powrot-'));
  const serwer = await uruchom(folder);
  const wgraj23 = () => { kodWersji('v2.3', folder); fs.rmSync(path.join(folder, 'pola.js'), { force: true }); };
  const kroki = {
    edycja: async (s) => { await s.click('#z-dom'); await edytujButelke(s, 'Srebrna Sowa'); },
    'Mam w domu': async (s) => { await otworzWpis(s, 'Srebrna Sowa'); await s.click('#s-dom'); await s.fill('#but-rocznik', '2020'); },
  };
  for (const [nazwa, otworzFormularz] of Object.entries(kroki)) {
    wgraj23();
    const okno = await browser.newContext({ ...contextOptions, baseURL: serwer.adres });
    const telefon = await okno.newPage();
    await przygotujStrone(telefon, bledy);
    await wstawStareDane(telefon, 'baza-v2.3.json');
    await otworz(telefon);
    await otworzFormularz(telefon);
    await telefon.fill('#but-miejsce', 'Targ');
    await expect.poll(async () => (await szkice(telefon)).filter((r) => r.id === 'dom-formularz').map((r) => r.dane.pola.miejsce), nazwa).toEqual(['Targ']);
    wgrajObecna(folder);
    await otworz(telefon);
    await expect(telefon.locator('#but-miejsce'), nazwa).toHaveValue('Targ');
    await expect(telefon.locator('#but-producent'), nazwa).toHaveValue('Winnica Pod Lasem');
    await telefon.fill('#but-profil', 'z v2.4');
    await expect.poll(async () => (await szkice(telefon)).filter((r) => r.id === 'dom-formularz').map((r) => r.dane.pola.profil), nazwa).toEqual(['z v2.4']);
    // Szkic z v2.4 w prawdziwej v2.3 i z powrotem.
    wgraj23();
    await otworz(telefon);
    await expect(telefon.locator('#but-miejsce'), nazwa).toHaveValue('Targ');
    wgrajObecna(folder);
    await otworz(telefon);
    await telefon.click('#but-zapisz');
    await expect(telefon.locator('#ekran-lista'), nazwa).toBeVisible();
    const zapisana = (await butelki(telefon)).find((b) => b.miejsce === 'Targ');
    expect(zapisana, nazwa).toMatchObject({ producent: 'Winnica Pod Lasem', kraj: 'Polska', region: 'Dolny Śląsk', szczepy: ['Riesling', 'Zmyślak'], kolor: 'białe', rodzaj: 'półwytrawne' });
    await okno.close();
  }
  await serwer.zamknij();
  fs.rmSync(folder, { recursive: true });
});

// v2.5 nie zmienia danych: „Otwieram” bez zdjęcia z wpisu (58.2) i łączenie takich samych regionów (60.2).
test('v2.4 → obecna wersja → prawdziwa v2.4 → obecna wersja: dane i powtórzony region zostają, szkic „Otwieram” wraca ze zdjęciem (58.4), kopie w obie strony', async ({ browser, contextOptions, bledy }) => {
  test.slow();
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'winna-powrot-'));
  const serwer = await uruchom(folder);
  const nowyTelefon = async (plik) => {
    const okno = await browser.newContext({ ...contextOptions, baseURL: serwer.adres });
    const strona = await okno.newPage();
    await przygotujStrone(strona, bledy);
    if (plik) await wstawStareDane(strona, plik);
    await otworz(strona);
    return strona;
  };
  const wszystko = async (strona) => { const s = await stanBazy(strona); return { ...s, magazyny: Object.fromEntries(Object.entries(s.magazyny).map(([m, r]) => [m, poNumerze(r)])) }; };
  const format = (tresc) => JSON.parse(tresc.split('\n')[0]).dane.format;

  // W prawdziwej v2.4: powtórzony region, butelka bez zdjęcia i przerwane „Otwieram” ze zdjęciem z wpisu.
  const stare = JSON.parse(daneTestowe('baza-v2.4.json'));
  stare.bazy['winna-piwniczka'].magazyny.wlasne.push(
    { id: 'zmyslony-1', typ: 'region', nazwa: 'Szklany Las', kraj: 'Zielona Wyspaa' }, { id: 'zmyslony-2', typ: 'region', nazwa: 'szklany las', kraj: 'Zielona Wyspaa' },
  );
  kodWersji('v2.4', folder);
  const telefon = await nowyTelefon(stare);
  expect(await numer(telefon)).toBe('2.4');
  await telefon.click('#z-dom');
  await edytujButelke(telefon, 'Srebrna Sowa');
  await telefon.click('#but-usun-zdjecie');
  await telefon.click('#but-zapisz');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  await telefon.click('#z-wina');
  const kopia24 = (await zapiszKopie(telefon)).tresc;
  await telefon.click('#do-listy');
  await telefon.click('#z-dom');
  await otwieram(telefon, 'Srebrna Sowa');
  await widacObraz(telefon.locator('#foto-podglad'));
  await telefon.fill('#notatka', 'przerwane');
  await expect.poll(async () => (await szkice(telefon)).filter((r) => r.id === 'formularz').map((r) => r.dane.pola.notatka)).toEqual(['przerwane']);
  const dane24 = await wszystko(telefon);
  const szkice24 = await szkice(telefon);

  // Aktualizacja niczego nie zmienia. Szkic wraca tak, jak go zostawiono, a zdjęcie można usunąć.
  wgrajObecna(folder);
  await otworz(telefon);
  expect(await numer(telefon)).toBe('2.5');
  expect(await wszystko(telefon)).toEqual(dane24);
  expect(await szkice(telefon)).toEqual(szkice24);
  await expect(telefon.locator('#notatka')).toHaveValue('przerwane');
  await widacObraz(telefon.locator('#foto-podglad'));
  await telefon.click('#anuluj');
  await telefon.click('#odrzuc-tak');
  await expect(telefon.locator('#ekran-lista')).toBeVisible();
  expect(await wszystko(telefon)).toEqual(dane24);

  // Otwarte od nowa: już bez zdjęcia. Ten szkic działa też w v2.4.
  await otwieram(telefon, 'Srebrna Sowa');
  await expect(telefon.locator('#foto-podglad')).toBeHidden();
  await telefon.fill('#notatka', 'z v2.5');
  await expect.poll(async () => (await szkice(telefon)).filter((r) => r.id === 'formularz').map((r) => r.dane.pola.notatka)).toEqual(['z v2.5']);
  kodWersji('v2.4', folder);
  await otworz(telefon);
  expect(await numer(telefon)).toBe('2.4');
  await expect(telefon.locator('#notatka')).toHaveValue('z v2.5');
  await expect(telefon.locator('#foto-podglad')).toBeHidden();
  expect(await wszystko(telefon)).toEqual(dane24);
  await telefon.click('#anuluj');
  await telefon.click('#odrzuc-tak');

  // Poprawka kraju w obecnej wersji łączy regiony, a v2.4 otwiera i odczytuje wynik.
  wgrajObecna(folder);
  await otworz(telefon);
  await poprawWlasna(telefon, 'Zielona Wyspaa', 'Zielona Wyspa');
  await telefon.click('#do-ustawien');
  const kopia25 = (await zapiszKopie(telefon)).tresc;
  const dane25 = await wszystko(telefon);
  expect(dane25.wersja).toBe(dane24.wersja);
  expect(dane25.magazyny.wlasne.filter((w) => /szklany las/i.test(w.nazwa)).map((w) => w.kraj)).toEqual(['Zielona Wyspa']);
  expect([format(kopia24), format(kopia25)]).toEqual([5, 5]);
  const swiezy = await nowyTelefon();
  await wczytajKopie(swiezy, kopia24);
  await expect(komunikat(swiezy)).toContainText('Dodane: 3.');
  // Dwa regiony różne tylko wielkością liter aplikacja wczytuje jako jeden, tak jak dotąd.
  expect({ ...(await wszystko(swiezy)).magazyny, wlasne: null }).toEqual({ ...dane24.magazyny, wlasne: null });
  kodWersji('v2.4', folder);
  await otworz(telefon);
  expect(await numer(telefon)).toBe('2.4');
  expect(await wszystko(telefon)).toEqual(dane25);
  const stary = await nowyTelefon();
  await wczytajKopie(stary, kopia25);
  await expect(komunikat(stary)).toContainText('Dodane: 3.');
  expect((await wszystko(stary)).magazyny).toEqual(dane25.magazyny);

  for (const t of [telefon, swiezy, stary]) await t.context().close();
  await serwer.zamknij();
  fs.rmSync(folder, { recursive: true });
});
