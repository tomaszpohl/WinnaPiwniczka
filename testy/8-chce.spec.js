// „Chcę spróbować”: edycja (Ogólne 48) i podpowiedź przy nazwie (Ogólne 49).
'use strict';
const {
  test, expect, otworz, stanBazy, etykieta, widacObraz, dodajWino, dodajDoSprobowania, edytujPozycje, dodajZdjecieChce, noweWino,
} = require('./pomoc');

const DLUGA = 'Winnica Stary Dąb Rezerwa Rodzinna Wybór Gospodarza 2019';
const NOTATKA = 'Widziane w restauracji przy rynku. Podobno dobre do pieczonych warzyw i dojrzałych serów. W sklepie szukać zielonej etykiety z dębem.';
const dane = async (strona) => (await stanBazy(strona)).magazyny;
const godzina = (strona, h) => strona.clock.setFixedTime(new Date(Date.UTC(2026, 11, 26, h)));
const wyjscia = [['„Anuluj”', (s) => s.click('#chce-anuluj')], ['„wstecz”', (s) => s.goBack()]];

test.beforeEach(async ({ page }) => { await otworz(page); });

test.describe('edycja (Ogólne 48)', () => {
  test('zmiana nazwy, notatki i zdjęcia: data dodania, kolejność i inne zdjęcia zostają', async ({ page }) => {
    await dodajWino(page, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(page) });
    await godzina(page, 12);
    await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia', await etykieta(page, '#23395b'));
    await godzina(page, 13);
    await dodajDoSprobowania(page, 'Modra Łódka');
    const przed = await dane(page);
    const stara = przed.chce.find((p) => p.nazwa === 'Szary Zając');
    await godzina(page, 14);
    await edytujPozycje(page, 'Szary Zając');
    await expect(page.locator('#chce-nazwa')).toHaveValue('Szary Zając');
    await expect(page.locator('#chce-notatka')).toHaveValue('z polecenia');
    await widacObraz(page.locator('#chce-foto-podglad'));
    await page.fill('#chce-nazwa', 'Szary Zając 2020');
    await page.fill('#chce-notatka', 'inna notatka');
    await dodajZdjecieChce(page, await etykieta(page, '#2f5d3a'));
    await page.click('#chce-zapisz');
    await expect(page.locator('#chce-lista li b')).toHaveText(['Modra Łódka', 'Szary Zając 2020']);
    const po = await dane(page);
    const nowa = po.chce.find((p) => p.id === stara.id);
    expect(nowa).toEqual({
      ...stara, nazwa: 'Szary Zając 2020', notatka: 'inna notatka', zmieniono: '2026-12-26T14:00:00.000Z', miniatura: nowa.miniatura,
    });
    expect(nowa.miniatura).not.toEqual(stara.miniatura);
    expect(po.zdjecia).toHaveLength(2);
    expect(po.zdjecia.find((z) => z.id === stara.id).dane).not.toEqual(przed.zdjecia.find((z) => z.id === stara.id).dane);
    expect(po.zdjecia.filter((z) => z.id !== stara.id)).toEqual(przed.zdjecia.filter((z) => z.id !== stara.id));
    expect(po.wina).toEqual(przed.wina);
  });

  test('do pozycji bez zdjęcia można je dodać, a zmiana tekstu nie rusza zdjęcia', async ({ page }) => {
    await dodajDoSprobowania(page, 'Szary Zając');
    await edytujPozycje(page, 'Szary Zając');
    await expect(page.locator('#chce-foto-opis')).toHaveText('Zrób zdjęcie');
    await dodajZdjecieChce(page, await etykieta(page));
    await page.click('#chce-zapisz');
    await widacObraz(page.getByAltText('Etykieta Szary Zając'));
    const przed = await dane(page);
    expect(przed.zdjecia.map((z) => z.id)).toEqual([przed.chce[0].id]);
    await edytujPozycje(page, 'Szary Zając');
    await page.fill('#chce-nazwa', 'Szary Zając 2020');
    await page.click('#chce-zapisz');
    await widacObraz(page.getByAltText('Etykieta Szary Zając 2020'));
    const po = await dane(page);
    expect(po.zdjecia).toEqual(przed.zdjecia);
    expect(po.chce[0].miniatura).toEqual(przed.chce[0].miniatura);
  });

  for (const [sposob, wyjdz] of wyjscia) {
    test(`${sposob}: bez zmian nie pyta, po zmianie pyta i niczego nie zapisuje`, async ({ page }) => {
      await dodajDoSprobowania(page, 'Szary Zając', 'z polecenia', await etykieta(page));
      const przed = await dane(page);
      await edytujPozycje(page, 'Szary Zając');
      await wyjdz(page);
      await expect(page.locator('#ekran-lista')).toBeVisible();
      await expect(page.locator('#odrzuc')).toBeHidden();

      for (const zmien of [
        () => page.fill('#chce-nazwa', 'Inna'),
        () => page.fill('#chce-notatka', ''),
        async () => dodajZdjecieChce(page, await etykieta(page, '#2f5d3a')),
      ]) {
        await edytujPozycje(page, 'Szary Zając');
        await zmien();
        await wyjdz(page);
        await expect(page.locator('#odrzuc')).toBeVisible();
        await page.click('#odrzuc-nie');
        await expect(page.locator('#ekran-chce-dodaj')).toBeVisible();
        await wyjdz(page);
        await page.click('#odrzuc-tak');
        await expect(page.locator('#ekran-lista')).toBeVisible();
        expect(await dane(page)).toEqual(przed);
      }
      // Zmiana cofnięta ręcznie to brak zmian.
      await edytujPozycje(page, 'Szary Zając');
      await page.fill('#chce-nazwa', 'Inna');
      await page.fill('#chce-nazwa', 'Szary Zając');
      await wyjdz(page);
      await expect(page.locator('#ekran-lista')).toBeVisible();
    });
  }

  test('usuwanie: „wstecz” zamyka tylko pytanie, a po usunięciu „wstecz” nie wraca do formularza', async ({ page }) => {
    await dodajWino(page, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(page) });
    const { zdjecia } = await dane(page);
    await dodajDoSprobowania(page, 'Szary Zając', '', await etykieta(page));
    await edytujPozycje(page, 'Szary Zając');
    await page.fill('#chce-nazwa', 'Niezapisana');
    await page.click('#chce-usun');
    await expect(page.locator('#tytul-usun-chce')).toHaveText('Usunąć „Szary Zając” z listy?');
    await page.goBack();
    await expect(page.locator('#potwierdz-chce')).toBeHidden();
    await expect(page.locator('#chce-nazwa')).toHaveValue('Niezapisana');
    await expect(page.locator('#odrzuc')).toBeHidden();
    await page.click('#chce-usun');
    await page.click('#chce-usun-tak');
    await expect(page.locator('#chce-pusto')).toBeVisible();
    await expect.poll(() => page.evaluate(() => history.state.e)).toBe('lista');
    const po = await dane(page);
    expect(po.chce).toEqual([]);
    expect(po.zdjecia).toEqual(zdjecia);
    await page.goForward();
    await expect(page.locator('#ekran-lista')).toBeVisible();
    await expect(page.locator('#potwierdz-chce')).toBeHidden();
    // Nowe dodawanie nie dziedziczy niczego po edycji.
    await page.click('#chce-dodaj');
    await expect(page.locator('#tytul-chce')).toHaveText('Chcę spróbować');
    await expect(page.locator('#chce-nazwa')).toHaveValue('');
    await expect(page.locator('#chce-usun')).toBeHidden();
  });

  test('błąd zapisu: formularz zostaje, pozycja i zdjęcie bez zmian', async ({ page }) => {
    await dodajDoSprobowania(page, 'Szary Zając', '', await etykieta(page));
    const przed = await dane(page);
    await edytujPozycje(page, 'Szary Zając');
    await page.fill('#chce-nazwa', 'Inna');
    await dodajZdjecieChce(page, await etykieta(page, '#2f5d3a'));
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...a) {
        if (this.name === 'zdjecia') { IDBObjectStore.prototype.put = put; throw new DOMException('pełno', 'QuotaExceededError'); }
        return put.apply(this, a);
      };
    });
    await page.click('#chce-zapisz');
    await expect(page.locator('#chce-alert')).toHaveText('Nie zapisano. Brakuje miejsca na telefonie.');
    expect(await dane(page)).toEqual(przed);
    await page.click('#chce-zapisz');
    await expect(page.locator('#chce-lista li b')).toHaveText(['Inna']);
  });

  test('po edycji lista zostaje w tym samym miejscu', async ({ page }) => {
    for (let i = 1; i <= 10; i++) { await godzina(page, i); await dodajDoSprobowania(page, `Pozycja ${i}`, NOTATKA); }
    await page.locator('#chce-lista li').last().scrollIntoViewIfNeeded();
    const miejsce = await page.locator('#widok-chce').evaluate((e) => e.scrollTop);
    expect(miejsce).toBeGreaterThan(300);
    await edytujPozycje(page, 'Pozycja 1');
    await page.fill('#chce-nazwa', 'Pozycja jeden');
    await page.click('#chce-zapisz');
    await expect(page.locator('#ekran-lista')).toBeVisible();
    expect(Math.abs(await page.locator('#widok-chce').evaluate((e) => e.scrollTop) - miejsce)).toBeLessThan(5);
  });

  test('po edycji „Spróbowałem” przenosi nowe dane i zdjęcie', async ({ page }) => {
    await dodajDoSprobowania(page, 'Szary Zając', '', await etykieta(page));
    await edytujPozycje(page, 'Szary Zając');
    await page.fill('#chce-nazwa', 'Szary Zając 2020');
    await dodajZdjecieChce(page, await etykieta(page, '#2f5d3a'));
    await page.click('#chce-zapisz');
    const { zdjecia } = await dane(page);
    await page.getByRole('button', { name: 'Spróbowałem: Szary Zając 2020' }).click();
    await expect(page.locator('#nazwa')).toHaveValue('Szary Zając 2020');
    await page.click('#wiecej');
    await page.click('#zapisz');
    await expect(page.locator('#s-nazwa')).toHaveText('Szary Zając 2020');
    const po = await dane(page);
    expect(po.chce).toEqual([]);
    expect(po.zdjecia).toEqual([{ ...zdjecia[0], id: po.wina[0].id }]);
    expect(po.wina[0].zmieniono).toBe(po.wina[0].utworzono);
  });

  test('nazwa: długa jest cała widoczna, Enter nie dodaje linii, wklejone linie łączą się', async ({ page }) => {
    await dodajDoSprobowania(page, DLUGA, NOTATKA);
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      await edytujPozycje(page, DLUGA);
      for (const pole of ['#chce-nazwa', '#chce-notatka']) {
        expect(await page.locator(pole).evaluate((p) => p.scrollHeight - p.clientHeight), pole).toBeLessThanOrEqual(0);
      }
      await page.click('#chce-anuluj');
      await expect(page.locator('#ekran-lista')).toBeVisible();
    }
    await edytujPozycje(page, DLUGA);
    await page.locator('#chce-nazwa').press('Enter');
    await expect(page.locator('#chce-nazwa')).toHaveValue(DLUGA);
    await expect(page.locator('#chce-nazwa')).not.toBeFocused();
    await page.fill('#chce-nazwa', 'Szary\nZając');
    await expect(page.locator('#chce-nazwa')).toHaveValue('Szary Zając');
    await page.fill('#chce-nazwa', '  ');
    await page.click('#chce-zapisz');
    await expect(page.locator('#chce-b-nazwa')).toBeVisible();
  });

  test('układ karty: przyciski w jednym rzędzie pod zdjęciem i tekstem, na 390 i 360 px', async ({ page }) => {
    await dodajDoSprobowania(page, DLUGA, NOTATKA, await etykieta(page));
    await dodajDoSprobowania(page, 'Bez zdjęcia ' + DLUGA, NOTATKA);
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      const karty = await page.locator('#chce-lista li').evaluateAll((lista) => lista.map((li) => {
        const r = (x) => x.getBoundingClientRect();
        const [a, k, b] = [...li.querySelectorAll('.chce-przyciski button')].map(r);
        const tresc = r(li.querySelector('.chce-tresc') || li.firstElementChild);
        return {
          rzad: a.top === b.top && a.top === k.top && a.right < k.left && k.right < b.left, pod: a.top >= tresc.bottom, szerszy: a.width > b.width, wysokosc: [a.height, k.height, b.height],
          pelna: Math.round(r(li).right - b.right) === 14 && Math.round(a.left - r(li).left) === 14,
          napisy: [...li.querySelectorAll('.chce-przyciski button')].map((p) => p.textContent),
        };
      }));
      const wzor = { rzad: true, pod: true, szerszy: true, wysokosc: [48, 48, 48], pelna: true, napisy: ['Spróbowałem', 'Kupiłem', 'Edytuj'] };
      expect(karty).toEqual([wzor, wzor]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });
});

test.describe('podpowiedź przy nazwie (Ogólne 49)', () => {
  const wypite = (page) => page.locator('#chce-wypite-lista .wiersz-wina');
  const naLiscie = (page) => page.locator('#chce-juz-lista .wiersz-wina');
  const pisz = async (page, tekst) => { await page.locator('#chce-nazwa').click(); await page.fill('#chce-nazwa', tekst); };

  async function przygotuj(page) {
    await dodajWino(page, { nazwa: 'Srebrna Polana', rocznik: '2024', ocena: 3.5, zdjecie: await etykieta(page) });
    await dodajDoSprobowania(page, 'Srebrny Potok', 'Polecone przez znajomych');
    await dodajDoSprobowania(page, 'Modra Łódka');
  }

  test('widać wypite wino z oceną i pozycję z listy, od 3 znaków, bez akcentów; można zapisać', async ({ page }) => {
    await przygotuj(page);
    await page.click('#chce-dodaj');
    await pisz(page, 'śr');
    await expect(page.locator('#chce-masz')).toBeHidden();
    await pisz(page, 'ŚRE');
    await expect(wypite(page)).toHaveText(['Srebrna Polana 202426.12.2026 · 3,5 ★›']);
    await expect(naLiscie(page)).toHaveText(['Srebrny PotokPolecone przez znajomych›']);
    await pisz(page, 'srebrny p');
    await expect(page.locator('#chce-wypite')).toBeHidden();
    await expect(naLiscie(page)).toHaveCount(1);
    await pisz(page, 'Srebrny Potok');
    await page.click('#chce-zapisz');
    await expect(page.locator('#chce-lista li b').filter({ hasText: 'Srebrny Potok' })).toHaveCount(2);
    await page.click('#chce-dodaj');
    await expect(page.locator('#chce-masz')).toBeHidden();
  });

  test('najwyżej 3 wina i 3 pozycje', async ({ page }) => {
    for (let i = 1; i <= 4; i++) await dodajWino(page, { nazwa: `Sowa ${i}` });
    for (let i = 1; i <= 4; i++) await dodajDoSprobowania(page, `Sowa z listy ${i}`);
    await page.click('#chce-dodaj');
    await pisz(page, 'sowa');
    await expect(wypite(page)).toHaveCount(3);
    await expect(naLiscie(page)).toHaveCount(3);
  });

  test('przy edycji nie ma edytowanej pozycji, a formularz wina nie wie o liście', async ({ page }) => {
    await przygotuj(page);
    await edytujPozycje(page, 'Srebrny Potok');
    await pisz(page, 'Srebrny');
    await expect(page.locator('#chce-masz')).toBeHidden();
    await pisz(page, 'Modra');
    await expect(naLiscie(page)).toHaveText(['Modra Łódka›']);
    await page.click('#chce-anuluj');
    await page.click('#odrzuc-tak');
    await page.click('#z-wina');
    await noweWino(page);
    await page.fill('#nazwa', 'Srebrny');
    await expect(page.locator('#masz')).toBeHidden();
  });

  test('dotknięcie wina: pytanie, Szczegóły, a „Lista” wraca do „Chcę spróbować”', async ({ page }) => {
    await przygotuj(page);
    const przed = await dane(page);
    await page.click('#chce-dodaj');
    await pisz(page, 'sreb');
    await wypite(page).click();
    await expect(page.locator('#odrzuc')).toBeVisible();
    await page.click('#odrzuc-nie');
    await expect(page.locator('#chce-nazwa')).toHaveValue('sreb');
    // Zwykłe „Anuluj” po rezygnacji nie otwiera już wina.
    await page.click('#chce-anuluj');
    await page.click('#odrzuc-tak');
    await expect(page.locator('#ekran-lista')).toBeVisible();
    await page.click('#chce-dodaj');
    await pisz(page, 'sreb');
    await wypite(page).click();
    await page.click('#odrzuc-tak');
    await expect(page.locator('#s-nazwa')).toHaveText('Srebrna Polana');
    await page.click('#s-do-listy');
    await expect(page.locator('#widok-chce')).toBeVisible();
    await expect.poll(() => page.evaluate(() => history.state.e)).toBe('lista');
    expect(await dane(page)).toEqual(przed);
  });

  test('dotknięcie pozycji z listy: pytanie, potem jej edycja, a „wstecz” wraca do listy', async ({ page }) => {
    await przygotuj(page);
    await page.click('#chce-dodaj');
    await pisz(page, 'sreb');
    await naLiscie(page).click();
    await page.click('#odrzuc-tak');
    await expect(page.locator('#tytul-chce')).toHaveText('Edycja');
    await expect(page.locator('#chce-nazwa')).toHaveValue('Srebrny Potok');
    await page.goBack();
    await expect(page.locator('#ekran-lista')).toBeVisible();
    await expect(page.locator('#odrzuc')).toBeHidden();
  });

  for (const width of [390, 360]) {
    test(`pole nazwy stoi w miejscu, a „Zapisz” jest nad klawiaturą, ${width} px`, async ({ page }) => {
      for (let i = 1; i <= 3; i++) await dodajWino(page, { nazwa: `Srebrna ${DLUGA} ${i}`, rocznik: '2020' });
      for (let i = 1; i <= 3; i++) await dodajDoSprobowania(page, `Srebrny ${DLUGA} ${i}`, NOTATKA);
      for (const otworzFormularz of [() => page.click('#chce-dodaj'), () => edytujPozycje(page, `Srebrny ${DLUGA} 1`)]) {
        await page.setViewportSize({ width, height: 844 });
        await otworzFormularz();
        await page.locator('#chce-nazwa').click();
        await page.setViewportSize({ width, height: 844 - 290 });  // klawiatura
        await page.fill('#chce-nazwa', 'sr');
        const gora = () => page.locator('#chce-nazwa').evaluate((p) => p.getBoundingClientRect().top);
        const przed = await gora();
        for (const tekst of ['sre', 'srebr', 'srebrny', 'sr']) {
          await page.fill('#chce-nazwa', tekst);
          expect(await gora(), tekst).toBe(przed);
          await expect(page.locator('#chce-nazwa')).toBeInViewport({ ratio: 1 });
          await expect(page.locator('#chce-zapisz')).toBeInViewport({ ratio: 1 });
        }
        await page.fill('#chce-nazwa', 'sreb');
        const zaslania = await page.locator('#chce-zapisz').evaluate((p) => {
          const r = p.getBoundingClientRect();
          return document.elementFromPoint(r.left + r.width / 2, r.top + 5) !== p;
        });
        expect(zaslania).toBe(false);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        await page.click('#chce-anuluj');
        await page.click('#odrzuc-tak');
        await expect(page.locator('#ekran-lista')).toBeVisible();
      }
    });
  }
});
