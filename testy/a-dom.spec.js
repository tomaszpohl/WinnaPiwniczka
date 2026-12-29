// Zakładka „W domu” (Ogólne 51) i licznik „Pominięte” (Ogólne 52).
'use strict';
const {
  test, expect, otworz, otworzPonownie, stanBazy, wina, wino, etykieta, widacObraz, rozwin, ustawOcene, wypelnij, dodajWino, dodajDoSprobowania, edytujPozycje,
  dodajZdjecieChce, dodajZdjecieButelki, wypelnijButelke, dodajButelke, kartaButelki, edytujButelke, otwieram, butelki, butelkiZ, butelka,
  bezOsieroconychZdjec, zdjecieO, jakPrzedV24, otworzWpis, naLiscie, zapiszKopie, wczytajKopie, poNumerze,
} = require('./pomoc');

const chce = async (strona) => (await stanBazy(strona)).magazyny.chce;
const komunikat = (strona) => strona.locator('#komunikat');
const zapiszWpis = async (strona, ocena = 4) => {
  await ustawOcene(strona, ocena);
  await strona.click('#zapisz');
  await expect(strona.locator('#ekran-szczegoly')).toBeVisible();
};
const wDomu = async (strona) => {
  await expect(strona.locator('#ekran-lista')).toBeVisible();
  await expect(strona.locator('#z-dom')).toHaveAttribute('aria-current', 'page');
};
const szkic = async (strona, id) => {
  const s = await stanBazy(strona, 'winna-piwniczka-szkic');
  return (s && s.magazyny.szkic.find((r) => r.id === id)) || null;
};
// Następny zapis w tym magazynie kończy się błędem.
const zepsujZapis = (strona, magazyn, metoda = 'put') => strona.evaluate(([m, co]) => {
  const oryginal = IDBObjectStore.prototype[co];
  IDBObjectStore.prototype[co] = function (...a) {
    if (this.name !== m) return oryginal.apply(this, a);
    IDBObjectStore.prototype[co] = oryginal;
    throw new DOMException('pełno', 'QuotaExceededError');
  };
}, [magazyn, metoda]);

test.beforeEach(async ({ page }) => { await otworz(page); });
test.afterEach(async ({ page }) => { if (!page.isClosed()) await bezOsieroconychZdjec(page); });

test.describe('dodawanie', () => {
  test('pusta zakładka, ręczne dodanie ze wszystkimi polami, kółko z sumą sztuk', async ({ page }) => {
    await expect(page.locator('#dom-ile')).toHaveText('0');
    await page.click('#z-dom');
    await expect(page.locator('#dom-pusto')).toBeVisible();
    await expect(page.locator('#dom-dodaj')).toHaveText('Dodaj pierwszą butelkę');
    await expect(page.locator('#ustawienia')).toBeHidden();
    await expect(page.locator('#szukanie')).toBeHidden();
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 3, rocznik: '2022', cena: '64', miejsce: 'Sklep Zielona Beczka', notatka: 'na zimę', zdjecie: await etykieta(page) });
    await wDomu(page);
    const b = await butelka(page, 'Wzgórze Lisa');
    expect(b).toMatchObject({ sztuk: 3, rocznik: '2022', cena: '64', miejsce: 'Sklep Zielona Beczka', notatka: 'na zimę' });
    await widacObraz(page.getByAltText('Etykieta Wzgórze Lisa'));
    await page.clock.setFixedTime(new Date('2026-12-26T12:05:00+01:00'));
    await dodajButelke(page, { nazwa: 'Modra Łódka', sztuk: 9 });
    await expect(page.locator('#dom-lista b')).toHaveText(['Modra Łódka', 'Wzgórze Lisa']);
    await expect(kartaButelki(page, 'Modra Łódka')).toContainText('Bez rocznika');
    await expect(kartaButelki(page, 'Wzgórze Lisa').locator('.butelka-sztuk')).toHaveText('3 szt.');
    await expect(page.locator('#dom-ile')).toHaveText('12');
    await expect(page.locator('#z-dom')).toHaveAttribute('aria-label', 'W domu, sztuk: 12');
    await expect(page.locator('#dom-dodaj')).toHaveText('Dodaj butelkę');
    await otworz(page);
    await expect(page.locator('#dom-ile')).toHaveText('12');
  });

  test('nazwa jest wymagana, a liczba sztuk to liczba całkowita od 1; puste pole znaczy 1', async ({ page }) => {
    await page.click('#z-dom');
    await page.click('#dom-dodaj');
    await page.click('#but-zapisz');
    await expect(page.locator('#but-b-nazwa')).toBeVisible();
    await expect(page.locator('#but-b-sztuk')).toBeHidden();
    await page.fill('#but-nazwa', 'Modra Łódka');
    for (const zla of ['0', '1,5', '-2', '2.0', 'dwa', '1e2']) {
      await page.fill('#but-sztuk', zla);
      await page.click('#but-zapisz');
      await expect(page.locator('#but-b-sztuk'), zla).toBeVisible();
    }
    expect(await butelki(page)).toEqual([]);
    await page.click('#but-mniej');
    await expect(page.locator('#but-sztuk')).toHaveValue('1');
    await page.fill('#but-sztuk', '');
    await page.click('#but-mniej');
    await expect(page.locator('#but-sztuk')).toHaveValue('1');
    await page.click('#but-wiecej');
    await expect(page.locator('#but-sztuk')).toHaveValue('2');
    await page.click('#but-zapisz');
    await wDomu(page);
    expect((await butelka(page, 'Modra Łódka')).sztuk).toBe(2);
  });

  test('„Mam w domu”: nazwa, rocznik i kopia zdjęcia; wpis się nie zmienia', async ({ page }) => {
    await dodajWino(page, { nazwa: 'Srebrna Sowa', rocznik: '2023', cena: '50', miejsce: 'Targ', notatka: 'miękkie', zdjecie: await etykieta(page) });
    const przed = await wino(page, 'Srebrna Sowa');
    await otworzWpis(page, 'Srebrna Sowa');
    await page.click('#s-dom');
    await expect(page.locator('#but-nazwa')).toHaveValue('Srebrna Sowa');
    await expect(page.locator('#but-rocznik')).toHaveValue('2023');
    for (const p of ['cena', 'miejsce', 'notatka']) await expect(page.locator('#but-' + p)).toHaveValue('');
    await widacObraz(page.locator('#but-foto-podglad'));
    await page.click('#but-zapisz');
    await wDomu(page);
    const b = await butelka(page, 'Srebrna Sowa');
    expect(b.wpisId).toBe(przed.id);
    expect(b.zdjecieId).not.toBe(przed.zdjecieId);
    expect(await zdjecieO(page, b.zdjecieId)).toEqual(await zdjecieO(page, przed.zdjecieId));
    expect(await wino(page, 'Srebrna Sowa')).toEqual(przed);
    // „Wstecz” po zapisie nie wraca do formularza ani do Szczegółów.
    await expect.poll(() => page.evaluate(() => history.state.e)).toBe('lista');
  });

  test('„Kupiłem”: po „Anuluj” pozycja zostaje, po zapisie znika razem ze swoim zdjęciem', async ({ page }) => {
    await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia', await etykieta(page, '#23395b', 900, 1200));
    const [pozycja] = await chce(page);
    const obraz = await zdjecieO(page, pozycja.id);
    const przed = await stanBazy(page);
    await page.getByRole('button', { name: 'Kupiłem: Szary Zając' }).click();
    await expect(page.locator('#but-informacja')).toHaveText('Dane i zdjęcie przeniesione z listy. Po zapisaniu wino zniknie z „Chcę spróbować”. Po „Anuluj” zostanie na liście.');
    await expect(page.locator('#but-notatka')).toHaveValue('z polecenia');
    await widacObraz(page.locator('#but-foto-podglad'));
    await page.click('#but-anuluj');
    await expect(page.locator('#z-chce')).toHaveAttribute('aria-current', 'page');
    expect(await stanBazy(page)).toEqual(przed);
    await page.getByRole('button', { name: 'Kupiłem: Szary Zając' }).click();
    await page.fill('#but-sztuk', '2');
    await page.click('#but-zapisz');
    await wDomu(page);
    const b = await butelka(page, 'Szary Zając');
    expect(b).toMatchObject({ sztuk: 2, notatka: 'z polecenia' });
    expect(await zdjecieO(page, b.zdjecieId)).toEqual(obraz);
    expect(await chce(page)).toEqual([]);
    await page.click('#z-chce');
    await expect(page.locator('#chce-pusto')).toBeVisible();
  });

  test('„Kupiłem” z błędem zapisu: nie ma butelki, a pozycja i zdjęcie zostają', async ({ page }) => {
    await dodajDoSprobowania(page, 'Szary Zając', '', await etykieta(page));
    const przed = await stanBazy(page);
    await page.getByRole('button', { name: 'Kupiłem: Szary Zając' }).click();
    await zepsujZapis(page, 'chce', 'delete');
    await page.click('#but-zapisz');
    await expect(page.locator('#but-alert')).toHaveText('Nie zapisano. Brakuje miejsca na telefonie.');
    expect(await stanBazy(page)).toEqual(przed);
    await page.click('#but-zapisz');
    await wDomu(page);
    expect(await chce(page)).toEqual([]);
  });
});

test.describe('takie samo wino już stoi w domu', () => {
  test('„Zwiększ”: zostają dane pierwszej butelki, a nowe uzupełniają puste pola i brakujące zdjęcie', async ({ page }) => {
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 2, rocznik: '2022', cena: '64' });
    const pierwsza = await butelka(page, 'Wzgórze Lisa');
    await page.click('#dom-dodaj');
    await wypelnijButelke(page, { nazwa: 'wzgorze  LISA', sztuk: 3, rocznik: '2022', cena: '99', miejsce: 'Targ', notatka: 'druga', zdjecie: await etykieta(page) });
    const przed = await stanBazy(page);
    await page.click('#but-zapisz');
    await expect(page.locator('#okno-stoi')).toBeVisible();
    await expect(page.locator('#stoi-nazwa')).toHaveText('Wzgórze Lisa');
    await expect(page.locator('#stoi-rocznik')).toHaveText('Rocznik 2022');
    await expect(page.locator('#stoi-ile')).toHaveText('Masz: 2 szt. Dodajesz: 3 szt.');
    await expect(page.locator('#okno-stoi')).toContainText('Zapisane dane się nie zmienią. Nowe uzupełnią tylko puste pola.');
    await expect(page.locator('#okno-stoi button')).toHaveText(['Zwiększ do 5 szt.', 'Anuluj']);
    // „Anuluj” i „wstecz” wracają do formularza i niczego nie zmieniają.
    await page.click('#stoi-nie');
    await expect(page.locator('#okno-stoi')).toBeHidden();
    await expect(page.locator('#but-cena')).toHaveValue('99');
    await page.click('#but-zapisz');
    await page.goBack();
    await expect(page.locator('#okno-stoi')).toBeHidden();
    await expect(page.locator('#ekran-butelka')).toBeVisible();
    expect(await stanBazy(page)).toEqual(przed);

    await page.click('#but-zapisz');
    await page.locator('#stoi-zwieksz').dblclick();
    await wDomu(page);
    const po = await butelka(page, 'Wzgórze Lisa');
    expect(po).toMatchObject({ id: pierwsza.id, utworzono: pierwsza.utworzono, sztuk: 5, cena: '64', miejsce: 'Targ', notatka: 'druga' });
    expect(await butelki(page)).toHaveLength(1);
    await widacObraz(page.getByAltText('Etykieta Wzgórze Lisa'));
    await expect.poll(() => page.evaluate(() => history.state.e)).toBe('lista');
  });

  test('wypełnione pola i zdjęcie pierwszej butelki się nie zmieniają; inny rocznik to inna butelka', async ({ page }) => {
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 1, rocznik: '2022', cena: '64', miejsce: 'Sklep', notatka: 'pierwsza', zdjecie: await etykieta(page) });
    const b = await butelka(page, 'Wzgórze Lisa');
    const obraz = await zdjecieO(page, b.zdjecieId);
    await page.click('#dom-dodaj');
    await wypelnijButelke(page, { nazwa: 'Wzgórze Lisa', rocznik: '2022', cena: '1', miejsce: 'x', notatka: 'y', zdjecie: await etykieta(page, '#2f5d3a') });
    await page.click('#but-zapisz');
    await widacObraz(page.locator('#stoi-foto'));
    await page.click('#stoi-zwieksz');
    await wDomu(page);
    const po = await butelka(page, 'Wzgórze Lisa');
    expect(po).toEqual({ ...b, sztuk: 2, zmieniono: po.zmieniono, dolaczona: po.dolaczona });
    expect(await zdjecieO(page, b.zdjecieId)).toEqual(obraz);
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', rocznik: '2021' });
    expect(await butelki(page)).toHaveLength(2);
  });

  test('„Kupiłem” i „Zwiększ”: pozycja znika dopiero przy zwiększeniu, a przy błędzie nic się nie zmienia', async ({ page }) => {
    await dodajButelke(page, { nazwa: 'Szary Zając', sztuk: 2 });
    await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia', await etykieta(page));
    const przed = await stanBazy(page);
    await page.getByRole('button', { name: 'Kupiłem: Szary Zając' }).click();
    await page.click('#but-zapisz');
    await expect(page.locator('#stoi-zwieksz')).toHaveText('Zwiększ do 3 szt.');
    expect(await stanBazy(page)).toEqual(przed);
    await page.evaluate(() => {
      const oryginal = IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.delete = function (...a) {
        // Ostatni krok: usunięcie zdjęcia pozycji. Butelka jest już wtedy zwiększona, a pozycja usunięta.
        if (this.name !== 'zdjecia' || /^(butelka|etykieta)-/.test(a[0])) return oryginal.apply(this, a);
        IDBObjectStore.prototype.delete = oryginal;
        this.transaction.abort();
        return undefined;
      };
    });
    await page.click('#stoi-zwieksz');
    await expect(page.locator('#stoi-blad')).toHaveText('Nie zapisano. Spróbuj jeszcze raz.');
    expect(await stanBazy(page)).toEqual(przed);
    await page.click('#stoi-zwieksz');
    await wDomu(page);
    expect(await butelka(page, 'Szary Zając')).toMatchObject({ sztuk: 3, notatka: 'z polecenia' });
    expect(await chce(page)).toEqual([]);
    await widacObraz(page.getByAltText('Etykieta Szary Zając'));
  });

  test('edycja na takie samo wino łączy butelki (3.1) i uprzedza o tym', async ({ page }) => {
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 2, rocznik: '2022', cena: '64' });
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 1, rocznik: '2021', cena: '10', miejsce: 'Targ', zdjecie: await etykieta(page) });
    const obraz = await zdjecieO(page, (await butelki(page)).find((b) => b.rocznik === '2021').zdjecieId);
    await kartaButelki(page, 'Wzgórze Lisa').filter({ hasText: '2021' }).locator('.butelka-dane').click();
    await page.fill('#but-rocznik', '2022');
    await page.click('#but-zapisz');
    await expect(page.locator('#stoi-ile')).toHaveText('Masz: 2 szt. Dołączasz: 1 szt.');
    await expect(page.locator('#stoi-edycja')).toHaveText('Edytowana butelka połączy się z tą i zniknie z listy.');
    await page.click('#stoi-zwieksz');
    await wDomu(page);
    const po = await butelka(page, 'Wzgórze Lisa');
    expect(po).toMatchObject({ sztuk: 3, rocznik: '2022', cena: '64', miejsce: 'Targ' });
    expect(await zdjecieO(page, po.zdjecieId)).toEqual(obraz);
  });
});

test.describe('edycja i usuwanie', () => {
  test('poprawia dane i zdjęcie; kolejność i data dodania zostają', async ({ page }) => {
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 2, zdjecie: await etykieta(page) });
    await page.clock.setFixedTime(new Date('2026-12-26T12:05:00+01:00'));
    await dodajButelke(page, { nazwa: 'Modra Łódka' });
    const b = await butelka(page, 'Wzgórze Lisa');
    const stare = await zdjecieO(page, b.zdjecieId);
    await edytujButelke(page, 'Wzgórze Lisa');
    await expect(page.locator('#but-sztuk')).toHaveValue('2');
    await wypelnijButelke(page, { nazwa: 'Wzgórze Lisa Rezerwa', sztuk: 4, cena: '70', zdjecie: await etykieta(page, '#2f5d3a') });
    await page.click('#but-zapisz');
    await wDomu(page);
    const po = await butelka(page, 'Wzgórze Lisa Rezerwa');
    expect(po).toMatchObject({ id: b.id, utworzono: b.utworzono, sztuk: 4, cena: '70', zdjecieId: b.zdjecieId });
    expect(await zdjecieO(page, po.zdjecieId)).not.toEqual(stare);
    await expect(page.locator('#dom-lista b')).toHaveText(['Modra Łódka', 'Wzgórze Lisa Rezerwa']);
    // Zapis bez zmian niczego nie zapisuje.
    const przed = await stanBazy(page);
    await edytujButelke(page, 'Wzgórze Lisa Rezerwa');
    await page.click('#but-zapisz');
    await wDomu(page);
    expect(await stanBazy(page)).toEqual(przed);
  });

  test('usuwanie: „Anuluj” i „wstecz” zostawiają butelkę, potwierdzenie usuwa wszystkie sztuki i tylko jej zdjęcie', async ({ page }) => {
    await dodajWino(page, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(page) });
    await otworzWpis(page, 'Srebrna Sowa');
    await page.click('#s-dom');
    await wypelnijButelke(page, { sztuk: 2, notatka: 'x' });
    await page.click('#but-zapisz');
    await wDomu(page);
    const przed = await stanBazy(page);
    await edytujButelke(page, 'Srebrna Sowa');
    await page.click('#but-usun');
    await expect(page.locator('#tytul-usun-butelke')).toHaveText('Usunąć „Srebrna Sowa”?');
    await expect(page.locator('#opis-usun-butelke')).toHaveText('Z zakładki „W domu” znikną wszystkie sztuki (2), notatka i zdjęcie. Tego nie da się cofnąć.');
    await page.click('#but-usun-nie');
    await page.click('#but-usun');
    await page.goBack();
    await expect(page.locator('#potwierdz-butelke')).toBeHidden();
    await expect(page.locator('#ekran-butelka')).toBeVisible();
    expect(await stanBazy(page)).toEqual(przed);
    await page.click('#but-usun');
    await page.click('#but-usun-tak');
    await wDomu(page);
    await expect(page.locator('#dom-pusto')).toBeVisible();
    const po = await stanBazy(page);
    expect(butelkiZ(po)).toEqual([]);
    expect(po.magazyny.wina).toEqual(przed.magazyny.wina);
    expect(po.magazyny.zdjecia.map((z) => z.id)).toEqual(po.magazyny.wina.map((w) => w.id));
    await expect.poll(() => page.evaluate(() => history.state.e)).toBe('lista');
  });
});

test.describe('„Otwieram”', () => {
  const PELNE = { nazwa: 'Wzgórze Lisa', sztuk: 2, rocznik: '2022', cena: '64', miejsce: 'Zielona Beczka', notatka: 'na zimę' };

  test('zapis tworzy wpis z danymi butelki i odejmuje jedną sztukę, także przy podwójnym dotknięciu', async ({ page }) => {
    await dodajButelke(page, { ...PELNE, sztuk: 3, zdjecie: await etykieta(page) });
    const b = await butelka(page, 'Wzgórze Lisa');
    await otwieram(page, 'Wzgórze Lisa');
    await expect(page.locator('#informacja')).toContainText('Po zapisaniu zostanie w domu: 2 szt.');
    await ustawOcene(page, 4.5);
    await page.evaluate(() => { const f = document.getElementById('form'); f.requestSubmit(); f.requestSubmit(); document.getElementById('zapisz').click(); });
    await expect(page.locator('#ekran-szczegoly')).toBeVisible();
    await expect(page.locator('#s-nazwa')).toHaveText('Wzgórze Lisa');
    const w = await wino(page, 'Wzgórze Lisa');
    expect(w).toMatchObject({ rocznik: '2022', cena: '64', miejsce: 'Zielona Beczka', notatka: 'na zimę', ocena: 4.5, data: '2026-12-26' });
    expect(await butelka(page, 'Wzgórze Lisa')).toEqual({ ...b, sztuk: 2 });
    expect(await zdjecieO(page, w.zdjecieId)).toEqual(await zdjecieO(page, b.zdjecieId));
    await page.click('#s-do-listy');
    await expect(page.locator('#dom-ile')).toHaveText('2');
  });

  test('ten sam wpis zapisany drugi raz nie odejmuje drugiej sztuki', async ({ page }) => {
    await dodajButelke(page, PELNE);
    const b = await butelka(page, 'Wzgórze Lisa');
    const wynik = await page.evaluate(async (id) => {
      const w = { id: 'ten-sam', utworzono: '2026-12-26T10:00:00.000Z', nazwa: 'Próba', data: '2026-12-26', ocena: 3, szczepy: [] };
      return (await Promise.allSettled([Baza.dodajWino(w, null, null, id), Baza.dodajWino(w, null, null, id)])).map((r) => r.status);
    }, b.id);
    expect(wynik).toEqual(['fulfilled', 'rejected']);
    expect((await butelka(page, 'Wzgórze Lisa')).sztuk).toBe(1);
  });

  for (const [jak, wyjdz] of [['„Anuluj”', (p) => p.click('#anuluj')], ['„wstecz”', (p) => p.goBack()]]) {
    test(`${jak} niczego nie zmienia i wraca do „W domu”, także po zmianach`, async ({ page }) => {
      await dodajButelke(page, { ...PELNE, sztuk: 1, zdjecie: await etykieta(page) });
      const przed = await stanBazy(page);
      await otwieram(page, 'Wzgórze Lisa');
      await expect(page.locator('#informacja')).toContainText('To ostatnia sztuka');
      await wyjdz(page);
      await wDomu(page);
      await otwieram(page, 'Wzgórze Lisa');
      await ustawOcene(page, 2);
      await wyjdz(page);
      await page.click('#odrzuc-tak');
      await wDomu(page);
      expect(await stanBazy(page)).toEqual(przed);
      await expect(page.locator('#dom-ile')).toHaveText('1');
    });
  }

  test('błąd zapisu: nie ma wpisu, a liczba sztuk się nie zmienia', async ({ page }) => {
    await dodajButelke(page, PELNE);
    const przed = await stanBazy(page);
    await otwieram(page, 'Wzgórze Lisa');
    await ustawOcene(page, 3);
    // Wpis się zapisał, ale zmniejszenie liczby sztuk nie: cofa się wszystko.
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...a) {
        if (this.name !== 'zdjecia') return put.apply(this, a);
        IDBObjectStore.prototype.put = put;
        this.transaction.abort();
        return undefined;
      };
    });
    await page.click('#zapisz');
    await expect(page.locator('#alert')).toContainText('Nie zapisano.');
    expect(await stanBazy(page)).toEqual(przed);
    await page.click('#zapisz');
    await expect(page.locator('#ekran-szczegoly')).toBeVisible();
    expect((await butelka(page, 'Wzgórze Lisa')).sztuk).toBe(1);
    expect(await wina(page)).toHaveLength(1);
  });

  test('po ostatniej sztuce butelka znika, a jej zdjęcie jest we wpisie', async ({ page }) => {
    await dodajButelke(page, { ...PELNE, sztuk: 1, zdjecie: await etykieta(page) });
    const obraz = await zdjecieO(page, (await butelka(page, 'Wzgórze Lisa')).zdjecieId);
    await otwieram(page, 'Wzgórze Lisa');
    await zapiszWpis(page);
    await widacObraz(page.locator('#s-foto'));
    expect(await butelki(page)).toEqual([]);
    expect(await zdjecieO(page, (await wino(page, 'Wzgórze Lisa')).id)).toEqual(obraz);
    await page.click('#s-do-listy');
    await expect(page.locator('#dom-ile')).toHaveText('0');
    await page.click('#z-dom');
    await expect(page.locator('#dom-pusto')).toBeVisible();
  });

  async function zWpisu(page) {
    await dodajWino(page, {
      nazwa: 'Srebrna Sowa', rocznik: '2021', producent: 'Winnica Pod Lasem', kraj: 'Polska', region: 'Dolny Śląsk', szczepy: ['Riesling'], kolor: 'białe', rodzaj: 'wytrawne',
      cena: '20', miejsce: 'Targ', notatka: 'stara', profil: 'kwiatowe', zdjecie: await etykieta(page),
    });
    await otworzWpis(page, 'Srebrna Sowa');
    await page.click('#s-dom');
    await wypelnijButelke(page, { rocznik: '2023', cena: '55', sztuk: 2 });
    await page.click('#but-zapisz');
    await wDomu(page);
  }
  const resztaDanych = { producent: 'Winnica Pod Lasem', kraj: 'Polska', region: 'Dolny Śląsk', szczepy: ['Riesling'], kolor: 'białe', rodzaj: 'wytrawne' };
  const pusteDane = { producent: '', kraj: '', region: '', szczepy: [], kolor: '', rodzaj: '' };

  // Butelka sprzed v2.4 nie ma swoich danych wina. Nowsze sprawdza e-pola.spec.js.
  test('butelka sprzed v2.4 ze Szczegółów: reszta danych z wpisu, a rocznik, cena i miejsce z butelki', async ({ page }) => {
    await zWpisu(page);
    await jakPrzedV24(page);
    const stary = await wino(page, 'Srebrna Sowa');
    await otwieram(page, 'Srebrna Sowa');
    await expect(page.locator('#informacja')).toContainText('Resztę danych wina uzupełnił wcześniejszy wpis.');
    await zapiszWpis(page);
    const nowy = (await wina(page)).find((w) => w.id !== stary.id);
    expect(nowy).toMatchObject({ ...resztaDanych, nazwa: 'Srebrna Sowa', rocznik: '2023', cena: '55', miejsce: '', notatka: '', profil: '', kupie: null });
    expect((await wina(page)).find((w) => w.id === stary.id)).toEqual(stary);
  });

  test('wpis poprawiony, butelka sprzed v2.4: liczą się jego obecne dane; pod inną nazwą nie są przenoszone (4.1)', async ({ page }) => {
    await zWpisu(page);
    await jakPrzedV24(page);
    const popraw = async (zmiany) => {
      await page.click('#z-wina');
      await page.locator('#lista li').first().click();
      await page.click('#s-edytuj');
      await wypelnij(page, zmiany);
      await page.click('#zapisz');
      await page.click('#s-do-listy');
      await page.click('#z-dom');
    };
    await popraw({ producent: 'Winnica Poprawiona', nazwa: 'srebrna sowa' });
    await otwieram(page, 'Srebrna Sowa');
    await rozwin(page);
    await expect(page.locator('#producent')).toHaveValue('Winnica Poprawiona');
    await page.click('#anuluj');
    await popraw({ nazwa: 'Inne Wino' });
    await otwieram(page, 'Srebrna Sowa');
    await expect(page.locator('#informacja')).toContainText('ma teraz inną nazwę');
    await zapiszWpis(page);
    expect(await wino(page, 'Srebrna Sowa')).toMatchObject({ ...pusteDane, rocznik: '2023' });
    expect((await butelka(page, 'Srebrna Sowa')).sztuk).toBe(1);
  });

  test('wpis usunięty, butelka sprzed v2.4: zostają dane i zdjęcie butelki, a liczba sztuk maleje', async ({ page }) => {
    await zWpisu(page);
    await jakPrzedV24(page);
    await page.click('#z-wina');
    await otworzWpis(page, 'Srebrna Sowa');
    await page.click('#s-usun');
    await page.click('#usun-tak');
    await page.click('#z-dom');
    await otwieram(page, 'Srebrna Sowa');
    await expect(page.locator('#informacja')).toContainText('został usunięty');
    await widacObraz(page.locator('#foto-podglad'));
    await zapiszWpis(page);
    expect(await wino(page, 'Srebrna Sowa')).toMatchObject({ ...pusteDane, rocznik: '2023', cena: '55' });
    expect((await butelka(page, 'Srebrna Sowa')).sztuk).toBe(1);
  });
});

test.describe('szkic', () => {
  test('przerwane „Otwieram” pamięta butelkę i po zapisie odejmuje jedną sztukę', async ({ page, bledy }) => {
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 2, zdjecie: await etykieta(page) });
    await otwieram(page, 'Wzgórze Lisa');
    await page.fill('#notatka', 'przerwane');
    await expect.poll(async () => { const s = await szkic(page, 'formularz'); return s && s.dane.pola.notatka; }).toBe('przerwane');
    let nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#informacja')).toContainText('Przywrócono niezapisany wpis. Dane i zdjęcie przeniesione z butelki. Po zapisaniu zostanie w domu: 1 szt.');
    expect((await butelka(nowa, 'Wzgórze Lisa')).sztuk).toBe(2);
    await zapiszWpis(nowa);
    expect((await butelka(nowa, 'Wzgórze Lisa')).sztuk).toBe(1);
    await bezOsieroconychZdjec(nowa);
    nowa = await otworzPonownie(nowa, bledy);
    await expect(nowa.locator('#ekran-lista')).toBeVisible();
    expect((await butelka(nowa, 'Wzgórze Lisa')).sztuk).toBe(1);
  });

  test('przerwane „Otwieram” po „Anuluj” wraca do „W domu” i nic nie odejmuje', async ({ page, bledy }) => {
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 2 });
    await otwieram(page, 'Wzgórze Lisa');
    await page.fill('#notatka', 'przerwane');
    await expect.poll(async () => Boolean(await szkic(page, 'formularz'))).toBe(true);
    const nowa = await otworzPonownie(page, bledy);
    await nowa.click('#anuluj');
    await nowa.click('#odrzuc-tak');
    await wDomu(nowa);
    expect((await butelka(nowa, 'Wzgórze Lisa')).sztuk).toBe(2);
  });

  test('gdy butelki już nie ma, przerwane „Otwieram” i tak zapisuje wpis', async ({ page, bledy }) => {
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa' });
    await otwieram(page, 'Wzgórze Lisa');
    await page.fill('#notatka', 'przerwane');
    await expect.poll(async () => Boolean(await szkic(page, 'formularz'))).toBe(true);
    await page.evaluate(async () => Baza.usunButelke((await Baza.butelki())[0].id));
    const nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#informacja')).toContainText('Tej butelki nie ma już');
    await zapiszWpis(nowa);
    expect(await wina(nowa)).toHaveLength(1);
    expect(await butelki(nowa)).toEqual([]);
  });

  test('nowa butelka i jej zdjęcie wracają; szkic jest osobny od wina i „Chcę spróbować”', async ({ page, bledy }) => {
    await page.click('#z-dom');
    await page.click('#dom-dodaj');
    await wypelnijButelke(page, { nazwa: 'Niedokończona', sztuk: 7, cena: '12', zdjecie: await etykieta(page) });
    await expect.poll(async () => { const s = await szkic(page, 'dom-formularz'); return s && s.dane.pola.cena; }).toBe('12');
    expect(await szkic(page, 'formularz')).toBeNull();
    expect(await szkic(page, 'chce-formularz')).toBeNull();
    // Dokładamy szkice wina i pozycji: wracają po kolei, żaden nie kasuje innego.
    await page.evaluate(() => Szkic.chce.zapisz({ id: nowyNumer(), nazwa: 'Pozycja ze szkicu', notatka: '' }, { zdjecie: null, miniatura: null }));
    let nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#chce-nazwa')).toHaveValue('Pozycja ze szkicu');
    await nowa.click('#chce-anuluj');
    await nowa.click('#odrzuc-tak');
    await expect(nowa.locator('#ekran-lista')).toBeVisible();
    await expect.poll(() => szkic(nowa, 'chce-formularz')).toBeNull();
    nowa = await otworzPonownie(nowa, bledy);
    await expect(nowa.locator('#but-informacja')).toHaveText('Przywrócono niezapisaną butelkę.');
    await expect(nowa.locator('#but-nazwa')).toHaveValue('Niedokończona');
    await expect(nowa.locator('#but-sztuk')).toHaveValue('7');
    await widacObraz(nowa.locator('#but-foto-podglad'));
    await nowa.click('#but-zapisz');
    await wDomu(nowa);
    expect(await butelka(nowa, 'Niedokończona')).toMatchObject({ sztuk: 7, cena: '12' });
    await bezOsieroconychZdjec(nowa);
    await expect.poll(() => szkic(nowa, 'dom-formularz')).toBeNull();
  });

  test('przerwana edycja wraca jako edycja i nie dubluje butelki', async ({ page, bledy }) => {
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 2, zdjecie: await etykieta(page) });
    const b = await butelka(page, 'Wzgórze Lisa');
    await edytujButelke(page, 'Wzgórze Lisa');
    await wypelnijButelke(page, { cena: '33', sztuk: 5 });
    await expect.poll(async () => { const s = await szkic(page, 'dom-formularz'); return s && s.dane.pola.sztuk; }).toBe('5');
    // W międzyczasie ubyła jedna sztuka: 5 wpisane przy 2 znaczy „o trzy więcej”.
    await page.evaluate((id) => Baza.dodajWino({ id: nowyNumer(), utworzono: '2026-12-26T10:00:00.000Z', nazwa: 'Obok', data: '2026-12-26', ocena: 3, szczepy: [] }, null, null, id), b.id);
    const nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#tytul-butelki')).toHaveText('Edycja butelki');
    await expect(nowa.locator('#but-informacja')).toHaveText('Przywrócono niezapisane zmiany.');
    await expect(nowa.locator('#but-sztuk')).toHaveValue('4');
    await expect(nowa.locator('#but-usun')).toBeVisible();
    await widacObraz(nowa.locator('#but-foto-podglad'));
    await nowa.click('#but-zapisz');
    await wDomu(nowa);
    expect(await butelka(nowa, 'Wzgórze Lisa')).toMatchObject({ id: b.id, cena: '33', sztuk: 4, zdjecieId: b.zdjecieId });
    await bezOsieroconychZdjec(nowa);
  });

  test('przerwane „Kupiłem” i „Mam w domu” wracają na swoje miejsce i pamiętają źródło', async ({ page, bledy }) => {
    await dodajWino(page, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(page) });
    await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia', await etykieta(page));
    await page.getByRole('button', { name: 'Kupiłem: Szary Zając' }).click();
    await page.fill('#but-cena', '20');
    await expect.poll(async () => { const s = await szkic(page, 'dom-formularz'); return s && s.dane.pola.cena; }).toBe('20');
    let nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#but-informacja')).toContainText('Po zapisaniu wino zniknie z „Chcę spróbować”.');
    await widacObraz(nowa.locator('#but-foto-podglad'));
    await nowa.click('#but-zapisz');
    await wDomu(nowa);
    expect(await chce(nowa)).toEqual([]);
    expect((await butelka(nowa, 'Szary Zając')).cena).toBe('20');
    await bezOsieroconychZdjec(nowa);

    await nowa.click('#z-wina');
    await otworzWpis(nowa, 'Srebrna Sowa');
    await nowa.click('#s-dom');
    await nowa.fill('#but-cena', '30');
    await expect.poll(async () => { const s = await szkic(nowa, 'dom-formularz'); return s && s.dane.pola.cena; }).toBe('30');
    nowa = await otworzPonownie(nowa, bledy);
    await nowa.click('#but-anuluj');
    await nowa.click('#odrzuc-tak');
    await expect(nowa.locator('#ekran-szczegoly')).toBeVisible();
    await expect(nowa.locator('#s-nazwa')).toHaveText('Srebrna Sowa');
    await nowa.goBack();
    await expect(nowa.locator('#ekran-lista')).toBeVisible();
  });

  test('sztuki dołączone tuż przed zamknięciem aplikacji nie doliczają się drugi raz', async ({ page, bledy }) => {
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 2 });
    await page.click('#dom-dodaj');
    await wypelnijButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 3 });
    await expect.poll(async () => Boolean(await szkic(page, 'dom-formularz'))).toBe(true);
    await page.evaluate(() => { Szkic.dom.usun = async () => {}; });
    await page.click('#but-zapisz');
    await page.click('#stoi-zwieksz');
    await wDomu(page);
    const nowa = await otworzPonownie(page, bledy);
    await expect(nowa.locator('#ekran-lista')).toBeVisible();
    await expect.poll(() => szkic(nowa, 'dom-formularz')).toBeNull();
    expect((await butelka(nowa, 'Wzgórze Lisa')).sztuk).toBe(5);
  });
});

test.describe('kopia', () => {
  const linie = (tresc) => tresc.trimEnd().split('\n').map((l) => JSON.parse(l));
  const plik = (rekordy) => rekordy.map((r) => JSON.stringify(r)).join('\n') + '\n';

  async function dane(page) {
    await dodajWino(page, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(page) });
    await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia', await etykieta(page));
    await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 3, rocznik: '2022', cena: '64', zdjecie: await etykieta(page, '#23395b') });
    await dodajButelke(page, { nazwa: 'Modra Łódka', sztuk: 2 });
    await page.click('#z-wina');
    const kopia = await zapiszKopie(page);
    await page.click('#do-listy');
    return kopia.tresc;
  }

  test('odtwarza wszystko w pustej aplikacji', async ({ page, drugi }) => {
    const kopia = await dane(page);
    expect(linie(kopia)[0].dane.format).toBe(5);
    expect(linie(kopia).filter((r) => r.rekord === 'butelka')).toHaveLength(2);
    await otworz(drugi);
    await wczytajKopie(drugi, kopia);
    await expect(komunikat(drugi)).toHaveText('Wczytano kopię. Dodane: 1. Zastąpione: 0. Pominięte: 0. Na listę „Chcę spróbować”: 1. Do „W domu”: 2 (5 szt.).');
    const [a, b] = [(await stanBazy(page)).magazyny, (await stanBazy(drugi)).magazyny];
    for (const m of Object.keys(a)) expect(poNumerze(b[m]), m).toEqual(poNumerze(a[m]));
    await drugi.click('#do-listy');
    await expect(drugi.locator('#dom-ile')).toHaveText('5');
    await drugi.click('#z-dom');
    await widacObraz(drugi.getByAltText('Etykieta Wzgórze Lisa'));
    // Identyczne są pomijane bez pytania.
    await drugi.click('#z-wina');
    await wczytajKopie(drugi, kopia);
    await expect(komunikat(drugi)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 1.');
    expect((await stanBazy(drugi)).magazyny).toEqual(b);
  });

  test('pyta o każdą różną butelkę; „Pomiń” liczy się do „Pominięte” (Ogólne 52)', async ({ page }) => {
    const kopia = await dane(page);
    const wKopii = await butelka(page, 'Wzgórze Lisa');
    const obraz = await zdjecieO(page, wKopii.zdjecieId);
    await page.click('#z-dom');
    await edytujButelke(page, 'Wzgórze Lisa');
    await wypelnijButelke(page, { sztuk: 1, cena: '70', zdjecie: await etykieta(page, '#2f5d3a') });
    await page.click('#but-zapisz');
    await edytujButelke(page, 'Modra Łódka');
    await wypelnijButelke(page, { notatka: 'moja', zdjecie: await etykieta(page) });
    await page.click('#but-zapisz');
    await wDomu(page);
    await page.click('#z-chce');
    await edytujPozycje(page, 'Szary Zając');
    await page.fill('#chce-notatka', 'zmieniona');
    await page.click('#chce-zapisz');
    await page.click('#z-wina');
    const przed = await stanBazy(page);

    await wczytajKopie(page, kopia);
    await expect(page.locator('#licznik')).toHaveText('Powtórka 1 z 3 · Chcę spróbować');
    await page.click('#pomin');
    const pytania = {};
    for (const nr of [2, 3]) {
      await expect(page.locator('#licznik')).toHaveText(`Powtórka ${nr} z 3 · W domu`);
      const nazwa = await page.locator('#tytul-powtorki').textContent();
      pytania[nazwa] = await page.locator('#roznice > div').first().textContent();
      if (nazwa === 'Wzgórze Lisa') await widacObraz(page.locator('#roznice img').first());
      else await expect(page.locator('#roznice')).toContainText('Bez zdjęcia');
      await page.click(nazwa === 'Wzgórze Lisa' ? '#zastap' : '#pomin');
    }
    expect(pytania).toEqual({ 'Wzgórze Lisa': 'Różnice: liczba sztuk, cena (zł) i zdjęcie.', 'Modra Łódka': 'Różnice: notatka i zdjęcie.' });
    await expect(komunikat(page)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 3. Zastąpione w „W domu”: 1.');
    expect(await butelka(page, 'Wzgórze Lisa')).toEqual(wKopii);
    expect(await zdjecieO(page, wKopii.zdjecieId)).toEqual(obraz);
    expect((await butelka(page, 'Modra Łódka')).notatka).toBe('moja');
    const po = await stanBazy(page);
    for (const m of ['wina', 'chce']) expect(po.magazyny[m]).toEqual(przed.magazyny[m]);
  });

  test('„Zastąp” wersją bez zdjęcia usuwa tylko zdjęcie butelki; „Anuluj” niczego nie zmienia', async ({ page }) => {
    const kopia = await dane(page);
    await page.click('#z-dom');
    await edytujButelke(page, 'Modra Łódka');
    await dodajZdjecieButelki(page, await etykieta(page));
    await page.click('#but-zapisz');
    await wDomu(page);
    await page.click('#z-wina');
    const przed = await stanBazy(page);
    await wczytajKopie(page, kopia);
    await page.click('#przerwij');
    await expect(komunikat(page)).toHaveText('Przerwano. Nic się nie zmieniło.');
    expect(await stanBazy(page)).toEqual(przed);
    await wczytajKopie(page, kopia);
    await page.click('#zastap');
    await expect(komunikat(page)).toContainText('Zastąpione w „W domu”: 1.');
    expect((await butelka(page, 'Modra Łódka')).zdjecieId).toBeNull();
    expect((await stanBazy(page)).magazyny.zdjecia).toHaveLength(przed.magazyny.zdjecia.length - 1);
  });

  test('wypita i usunięta butelka wracają, a komunikat podaje, ile doszło', async ({ page }) => {
    const kopia = await dane(page);
    await page.click('#z-dom');
    for (let i = 0; i < 2; i++) {
      await otwieram(page, 'Modra Łódka');
      await zapiszWpis(page);
      await page.click('#s-do-listy');
      await page.click('#z-dom');
    }
    await edytujButelke(page, 'Wzgórze Lisa');
    await page.click('#but-usun');
    await page.click('#but-usun-tak');
    await expect(page.locator('#dom-pusto')).toBeVisible();
    await page.click('#z-wina');
    await wczytajKopie(page, kopia);
    await expect(komunikat(page)).toHaveText('Wczytano kopię. Dodane: 0. Zastąpione: 0. Pominięte: 1. Do „W domu”: 2 (5 szt.).');
    expect((await butelki(page)).map((b) => b.sztuk).sort()).toEqual([2, 3]);
  });

  test('uszkodzone butelki: plik odrzucony w całości', async ({ page, drugi }) => {
    const kopia = await dane(page);
    await otworz(drugi);
    const psuj = {
      'liczba sztuk 0': (r) => { r.find((x) => x.rekord === 'butelka').dane.sztuk = 0; },
      'pół sztuki': (r) => { r.find((x) => x.rekord === 'butelka').dane.sztuk = 1.5; },
      'brak butelki': (r) => { r.splice(r.findIndex((x) => x.rekord === 'butelka'), 1); },
      'brak zdjęcia butelki': (r) => { r.splice(r.findIndex((x) => x.rekord === 'zdjecie' && x.dane.id.startsWith('etykieta-')), 1); r.at(-1).dane.zdjecia--; },
    };
    for (const [opis, zepsuj] of Object.entries(psuj)) {
      const rekordy = linie(kopia);
      zepsuj(rekordy);
      await wczytajKopie(drugi, plik(rekordy));
      await expect(komunikat(drugi), opis).toHaveText(/^Nie wczytano kopii\. .*uszkodzony\.$/);
      const { magazyny } = await stanBazy(drugi);
      expect([...magazyny.wina, ...magazyny.zdjecia, ...magazyny.chce], opis).toEqual([]);
    }
  });
});

test('przypomnienie: butelka liczy się raz, „Otwieram” raz (5.1), „Kupiłem” raz', async ({ page }) => {
  const ile = (n) => expect(page.locator('#pasek-ile')).toHaveText(n + (n >= 2 && n <= 4 ? ' wpisy' : ' wpisów') + ' bez kopii.');
  await dodajButelke(page, { nazwa: 'Wzgórze Lisa', sztuk: 4 });
  await ile(1);
  await dodajDoSprobowania(page, 'Szary Zając');
  await ile(2);
  await page.getByRole('button', { name: 'Kupiłem: Szary Zając' }).click();
  await page.click('#but-zapisz');
  await wDomu(page);
  await ile(2);
  await page.click('#z-wina');
  await zapiszKopie(page);
  await page.click('#do-listy');
  await ile(0);
  await page.clock.setFixedTime(new Date('2026-12-27T12:00:00+01:00'));
  await page.click('#z-dom');
  await otwieram(page, 'Wzgórze Lisa');
  await zapiszWpis(page);
  await page.click('#s-do-listy');
  await ile(1);
  await page.click('#z-dom');
  await edytujButelke(page, 'Wzgórze Lisa');
  await page.fill('#but-cena', '5');
  await page.click('#but-zapisz');
  await wDomu(page);
  await ile(2);
});

test.describe('„wstecz” i miejsce na liście', () => {
  for (const [jak, wyjdz] of [['„Anuluj”', (p) => p.click('#but-anuluj')], ['„wstecz”', (p) => p.goBack()]]) {
    test(`${jak} z formularza butelki wraca do tej samej zakładki i miejsca`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 600 });
      await page.evaluate(async () => {
        const t = '2026-12-20T10:00:0';
        for (let i = 0; i < 9; i++) {
          await Baza.zapiszButelke({ id: Baza.nowyNumerButelki(), utworzono: t + i, nazwa: 'Butelka ' + i, sztuk: 1, rocznik: '', cena: '', miejsce: '', notatka: '', wpisId: null, zdjecieId: null, miniatura: null }, null);
          await Baza.dodajChce({ id: nowyNumer(), utworzono: t + i, nazwa: 'Pozycja ' + i, notatka: '' });
        }
      });
      await dodajWino(page, { nazwa: 'Srebrna Sowa', notatka: 'długa '.repeat(150) });
      const przewin = (id) => page.locator(id).evaluate((el) => { el.scrollTop = 120; return el.scrollTop; });
      const gdzie = (id) => page.locator(id).evaluate((el) => el.scrollTop);
      await otworz(page);
      for (const [zakladka, widok, otworzFormularz] of [
        ['#z-dom', '#widok-dom', () => page.locator('.butelka-dane:visible').nth(4).click()],
        ['#z-dom', '#widok-dom', () => page.click('#dom-dodaj')],
        ['#z-chce', '#widok-chce', () => page.locator('#chce-lista li').nth(3).getByRole('button', { name: /Kupiłem/ }).click()],
      ]) {
        await page.click(zakladka);
        const bylo = await przewin(widok);
        expect(bylo).toBeGreaterThan(50);
        await page.evaluate((sel) => { document.querySelector(sel).scrollTop = 120; }, widok);
        await otworzFormularz();
        await expect(page.locator('#ekran-butelka')).toBeVisible();
        await page.fill('#but-cena', '1');
        await wyjdz(page);
        await page.click('#odrzuc-nie');
        await expect(page.locator('#ekran-butelka')).toBeVisible();
        await wyjdz(page);
        await page.click('#odrzuc-tak');
        await expect(page.locator('#ekran-lista')).toBeVisible();
        await expect(page.locator(zakladka)).toHaveAttribute('aria-current', 'page');
        // Klikany element mógł się najpierw dosunąć do widoku, więc pytamy tylko, czy lista nie skoczyła na górę.
        expect(await gdzie(widok)).toBeGreaterThan(50);
      }
      await page.click('#z-wina');
      await otworzWpis(page, 'Srebrna Sowa');
      await page.click('#s-dom');
      await wyjdz(page);
      await expect(page.locator('#ekran-szczegoly')).toBeVisible();
      await page.goBack();
      await expect(page.locator('#ekran-lista')).toBeVisible();
      await expect(page.locator('#z-wina')).toHaveAttribute('aria-current', 'page');
      expect(await butelki(page)).toHaveLength(9);
    });
  }

  test('ze Szczegółów: dwa razy „wstecz” z okna zostawia formularz, a „Zwiększ” kończy na „W domu” bez śladu w historii', async ({ page }) => {
    await dodajButelke(page, { nazwa: 'Srebrna Sowa', sztuk: 2 });
    await page.click('#z-wina');
    await dodajWino(page, { nazwa: 'Srebrna Sowa' });
    await otworzWpis(page, 'Srebrna Sowa');
    await page.click('#s-dom');
    await page.click('#but-zapisz');
    await expect(page.locator('#okno-stoi')).toBeVisible();
    await page.evaluate(() => history.go(-2));
    await expect(page.locator('#okno-stoi')).toBeHidden();
    await expect(page.locator('#ekran-butelka')).toBeVisible();
    await page.goBack();
    await expect(page.locator('#ekran-szczegoly')).toBeVisible();
    await page.click('#s-dom');
    await page.click('#but-zapisz');
    await page.click('#stoi-zwieksz');
    await wDomu(page);
    expect((await butelka(page, 'Srebrna Sowa')).sztuk).toBe(3);
    await expect.poll(() => page.evaluate(() => history.state.e)).toBe('lista');
    await page.click('#z-wina');
    await otworzWpis(page, 'Srebrna Sowa');
    await page.goBack();
    await expect(page.locator('#ekran-lista')).toBeVisible();
  });

  test('„naprzód” nie otwiera zamkniętego formularza butelki', async ({ page }) => {
    await page.click('#z-dom');
    await page.click('#dom-dodaj');
    await page.goBack();
    await wDomu(page);
    await page.goForward();
    await wDomu(page);
    await expect(page.locator('#ekran-butelka')).toBeHidden();
  });
});

test('nic się nie ucina na 390 i 360 px: długa nazwa, bez zdjęcia, bez rocznika, dwucyfrowa liczba sztuk', async ({ page }) => {
  const DLUGA = 'Dwór Siedmiu Lip Późny Zbiór Wybór Gospodarza Rezerwa Rodzinna';
  await dodajButelke(page, { nazwa: DLUGA, sztuk: 12, rocznik: '2021' });
  await dodajButelke(page, { nazwa: 'Bez ' + DLUGA, sztuk: 99, zdjecie: await etykieta(page) });
  const wystaje = (sel) => page.locator(sel).evaluate((korzen) => [...korzen.querySelectorAll('*')].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width && (r.right > innerWidth + 0.5 || r.left < -0.5 || (el.matches('button, b') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline'));
  }).map((el) => el.id || el.className || el.tagName));
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await wystaje('#ekran-lista')).toEqual([]);
    const zakladki = await page.locator('.zakladki button').evaluateAll((p) => p.map((x) => [x.getBoundingClientRect().height, x.scrollWidth <= x.clientWidth]));
    expect(zakladki).toEqual([[60, true], [60, true], [60, true]]);
    await expect(page.locator('#dom-ile')).toHaveText('111');
    await edytujButelke(page, DLUGA);
    expect(await wystaje('#ekran-butelka')).toEqual([]);
    expect(await page.locator('#but-nazwa').evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    await page.click('#but-usun');
    expect(await wystaje('#potwierdz-butelke')).toEqual([]);
    await page.click('#but-usun-nie');
    await page.click('#but-anuluj');
    await wDomu(page);
  }
});

test('Enter w polach jednej linii nie dodaje linii, a w notatce tak; podpowiedzi wina nie obejmują butelek', async ({ page }) => {
  await page.click('#z-dom');
  await page.click('#dom-dodaj');
  await page.locator('#but-nazwa').click();
  await page.keyboard.type('Wzgórze Lisa');
  await page.keyboard.press('Enter');
  await expect(page.locator('#but-nazwa')).toHaveValue('Wzgórze Lisa');
  await expect(page.locator('#ekran-butelka')).toBeVisible();
  await page.locator('#but-notatka').click();
  await page.keyboard.type('a');
  await page.keyboard.press('Enter');
  await page.keyboard.type('b');
  await expect(page.locator('#but-notatka')).toHaveValue('a\nb');
  await page.click('#but-zapisz');
  await wDomu(page);
  await page.click('#z-wina');
  await page.click('#dodaj');
  await page.fill('#nazwa', 'Wzgórze');
  await expect(page.locator('#masz')).toBeHidden();
  await page.click('#anuluj');
  await page.click('#odrzuc-tak');
  expect(await naLiscie(page)).toEqual([]);
});
