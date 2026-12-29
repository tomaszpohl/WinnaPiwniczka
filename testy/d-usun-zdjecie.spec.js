// „Usuń zdjęcie” w formularzu wina, „Chcę spróbować” i butelki (Ogólne 56).
'use strict';
const {
  test, expect, otworz, otworzPonownie, stanBazy, wino, wstawStareDane, etykieta, dodajZdjecie, dodajZdjecieChce, dodajZdjecieButelki, widacObraz, ustawOcene,
  noweWino, otworzWpis, edytujPozycje, edytujButelke, kartaButelki, otwieram, butelka, bezOsieroconychZdjec, zdjecieO, zapiszKopie, wczytajKopie, daneTestowe,
} = require('./pomoc');

// Dane z prawdziwej v2.1: wina Srebrna Sowa i Zielony Lampion, pozycja Błękitna Latarnia i butelka Srebrna Sowa mają zdjęcia.
const magazyny = async (strona) => (await stanBazy(strona)).magazyny;
const szkic = async (strona, id) => {
  const s = await stanBazy(strona, 'winna-piwniczka-szkic');
  return (s && s.magazyny.szkic.find((r) => r.id === id)) || null;
};
const pozycja = async (strona, nazwa) => (await magazyny(strona)).chce.find((p) => p.nazwa === nazwa);

// Trzy formularze działają tak samo. p: przedrostek numerów na stronie.
const FORMULARZE = {
  wino: {
    p: '', nazwa: 'Srebrna Sowa', dodaj: dodajZdjecie, szkic: 'formularz', lista: async () => {},
    edytuj: async (s) => { await otworzWpis(s, 'Srebrna Sowa'); await s.click('#s-edytuj'); },
    nowy: async (s) => { await noweWino(s); await s.fill('#nazwa', 'Nowe'); await ustawOcene(s, 3); },
    rekord: (s, nazwa) => wino(s, nazwa), poZapisie: '#ekran-szczegoly', poNowym: '#ekran-lista', bez: { zdjecieId: null, miniatura: null },
  },
  'Chcę spróbować': {
    p: 'chce-', nazwa: 'Błękitna Latarnia', dodaj: dodajZdjecieChce, szkic: 'chce-formularz', lista: (s) => s.click('#z-chce'),
    edytuj: async (s) => { await s.click('#z-chce'); await edytujPozycje(s, 'Błękitna Latarnia'); },
    nowy: async (s) => { await s.click('#z-chce'); await s.click('#chce-dodaj'); await s.fill('#chce-nazwa', 'Nowe'); },
    rekord: pozycja, poZapisie: '#ekran-lista', poNowym: '#ekran-lista', bez: {},
    dochodzi: { producent: '', kraj: '', region: '', szczepy: [], kolor: '', rodzaj: '', profil: '', rocznik: '', cena: '', miejsce: '' },
  },
  butelka: {
    p: 'but-', nazwa: 'Srebrna Sowa', dodaj: dodajZdjecieButelki, szkic: 'dom-formularz', lista: (s) => s.click('#z-dom'),
    edytuj: async (s) => { await s.click('#z-dom'); await edytujButelke(s, 'Srebrna Sowa'); },
    nowy: async (s) => { await s.click('#z-dom'); await s.click('#dom-dodaj'); await s.fill('#but-nazwa', 'Nowe'); },
    rekord: butelka, poZapisie: '#ekran-lista', poNowym: '#ekran-lista', bez: { zdjecieId: null, miniatura: null },
    // Butelka z v2.1 dostaje przy zapisie dane z wpisu (61.17).
    dochodzi: { producent: 'Winnica Pod Lasem', kraj: 'Polska', region: 'Dolny Śląsk', szczepy: ['Riesling', 'Zmyślak'], kolor: 'białe', rodzaj: 'półwytrawne', profil: '' },
  },
};

test.beforeEach(async ({ page }) => {
  await wstawStareDane(page, 'baza-v2.1.json');
  await otworz(page);
});
test.afterEach(async ({ page }) => { if (!page.isClosed()) await bezOsieroconychZdjec(page); });

async function widacBezZdjecia(strona, p) {
  await expect(strona.locator(`#${p}foto-podglad`)).toBeHidden();
  await expect(strona.locator(`#${p}usun-zdjecie`)).toBeHidden();
  await expect(strona.locator(`#${p}foto-opis`)).toHaveText('Zrób zdjęcie');
  await expect(strona.locator(`#${p}foto-galeria`)).toBeVisible();
}

for (const [ktory, f] of Object.entries(FORMULARZE)) {
  const id = (nazwa) => `#${f.p}${nazwa}`;

  test.describe('formularz: ' + ktory, () => {
    test('edycja: po „Zapisz” znika duże zdjęcie, miniatura i numer, a reszta danych i inne zdjęcia zostają', async ({ page }) => {
      const przed = await magazyny(page);
      const bylo = await f.rekord(page, f.nazwa);
      await f.edytuj(page);
      await widacObraz(page.locator(id('foto-podglad')));
      await expect(page.locator(id('foto-zniknie'))).toBeHidden();
      await page.click(id('usun-zdjecie'));
      await widacBezZdjecia(page, f.p);
      await expect(page.locator(id('foto-zniknie'))).toHaveText('Zdjęcie zniknie na stałe dopiero po „Zapisz”.');
      expect(await magazyny(page)).toEqual(przed);  // na razie nic nie zniknęło

      await page.click(id('zapisz'));
      await expect(page.locator(f.poZapisie)).toBeVisible();
      const { zdjecieId, miniatura, ...reszta } = bylo;
      expect(await f.rekord(page, f.nazwa)).toEqual({ ...reszta, ...f.bez, ...f.dochodzi, zmieniono: '2026-12-26T11:00:00.000Z' });
      const po = await magazyny(page);
      const bezButelek = (m) => m.zdjecia.filter((z) => !z.butelka);
      expect(bezButelek(po)).toEqual(bezButelek(przed).filter((z) => z.id !== zdjecieId));
      expect(bezButelek(po)).toHaveLength(bezButelek(przed).length - 1);
    });

    test('„Anuluj” i „wstecz” pytają, a odrzucenie zostawia zdjęcie', async ({ page }) => {
      const przed = await magazyny(page);
      for (const wyjdz of [() => page.click(id('anuluj')), () => page.goBack()]) {
        await otworz(page);
        await f.edytuj(page);
        await page.click(id('usun-zdjecie'));
        await wyjdz();
        await expect(page.locator('#odrzuc')).toBeVisible();
        await page.click('#odrzuc-nie');
        await widacBezZdjecia(page, f.p);
        await wyjdz();
        await page.click('#odrzuc-tak');
        await expect(page.locator(f.poZapisie)).toBeVisible();
        expect(await magazyny(page)).toEqual(przed);
      }
      await otworz(page);
      await f.edytuj(page);
      await widacObraz(page.locator(id('foto-podglad')));
    });

    test('po usunięciu można od razu dodać nowe, a przy błędzie odczytu zostaje bez zdjęcia', async ({ page }) => {
      const stare = await f.rekord(page, f.nazwa);
      const stareZdjecie = await zdjecieO(page, stare.zdjecieId);
      await f.edytuj(page);
      await page.click(id('usun-zdjecie'));
      await page.locator(id('foto')).setInputFiles({ name: 'zly.png', mimeType: 'image/png', buffer: Buffer.from('to nie obraz') });
      await expect(page.locator(id('blad-foto'))).toBeVisible();
      await widacBezZdjecia(page, f.p);
      await f.dodaj(page, await etykieta(page, '#d08020'));
      await expect(page.locator(id('foto-zniknie'))).toBeHidden();
      await expect(page.locator(id('blad-foto'))).toBeHidden();
      await page.click(id('zapisz'));
      await expect(page.locator(f.poZapisie)).toBeVisible();
      const nowe = await f.rekord(page, f.nazwa);
      expect(nowe.zdjecieId).toBe(stare.zdjecieId);
      expect(await zdjecieO(page, nowe.zdjecieId)).not.toEqual(stareZdjecie);
      expect(nowe.miniatura).not.toEqual(stare.miniatura);
    });

    test('dodawanie: zdjęcie można usunąć przed pierwszym zapisem, bez napisu o znikaniu', async ({ page }) => {
      const przed = await magazyny(page);
      await f.nowy(page);
      await expect(page.locator(id('usun-zdjecie'))).toBeHidden();
      await f.dodaj(page, await etykieta(page));
      await page.click(id('usun-zdjecie'));
      await widacBezZdjecia(page, f.p);
      await expect(page.locator(id('foto-zniknie'))).toBeHidden();
      await page.click(id('zapisz'));
      await expect(page.locator(f.poNowym)).toBeVisible();
      const nowe = await f.rekord(page, 'Nowe');
      expect([nowe.zdjecieId || null, nowe.miniatura || null]).toEqual([null, null]);
      const zdjecia = async (m) => m.zdjecia.filter((z) => !z.butelka);
      expect(await zdjecia(await magazyny(page))).toEqual(await zdjecia(przed));
    });

    test('szkic pamięta usunięcie: po zamknięciu aplikacji zdjęcie nie wraca do formularza ani po zapisie', async ({ page, bledy }) => {
      await f.edytuj(page);
      await page.click(id('usun-zdjecie'));
      await expect.poll(async () => ((await szkic(page, f.szkic)) || { dane: {} }).dane.usunieteZdjecie).toBe(true);
      let strona = page;
      for (let i = 0; i < 2; i++) {  // także po drugim zamknięciu
        strona = await otworzPonownie(strona, bledy);
        await widacBezZdjecia(strona, f.p);
        await expect(strona.locator(id('foto-zniknie'))).toBeVisible();
        await strona.fill(id('notatka'), 'dopisane ' + i);
        await strona.waitForTimeout(600);
      }
      expect((await f.rekord(strona, f.nazwa)).zdjecieId).toBeTruthy();  // zapisane jest jeszcze na miejscu
      await strona.click(id('zapisz'));
      await expect(strona.locator(f.poZapisie)).toBeVisible();
      const po = await f.rekord(strona, f.nazwa);
      expect([po.zdjecieId || null, po.miniatura || null, po.notatka]).toEqual([null, null, 'dopisane 1']);
      await bezOsieroconychZdjec(strona);
    });

    test('szkic: nowe zdjęcie dodane i usunięte przed zamknięciem nie wraca', async ({ page, bledy }) => {
      await f.nowy(page);
      await f.dodaj(page, await etykieta(page));
      await page.waitForTimeout(600);  // szkic ma już zdjęcie
      await page.click(id('usun-zdjecie'));
      await page.waitForTimeout(600);
      const strona = await otworzPonownie(page, bledy);
      await expect(strona.locator(id('nazwa'))).toHaveValue('Nowe');
      await widacBezZdjecia(strona, f.p);
    });

    test('szkic: nowe zdjęcie w miejsce usuniętego wraca jako nowe', async ({ page, bledy }) => {
      const stare = await f.rekord(page, f.nazwa);
      await f.edytuj(page);
      await page.click(id('usun-zdjecie'));
      await f.dodaj(page, await etykieta(page, '#d08020'));
      await page.waitForTimeout(600);
      const strona = await otworzPonownie(page, bledy);
      await widacObraz(strona.locator(id('foto-podglad')));
      await expect(strona.locator(id('foto-zniknie'))).toBeHidden();
      await strona.click(id('zapisz'));
      await expect(strona.locator(f.poZapisie)).toBeVisible();
      const nowe = await f.rekord(strona, f.nazwa);
      expect(nowe.miniatura).not.toEqual(stare.miniatura);
      await bezOsieroconychZdjec(strona);
    });

    test('usunięcie w trakcie wczytywania: zdjęcie już się nie pojawia, a „Zapisz” działa', async ({ page }) => {
      await f.edytuj(page);
      // Wczytywanie czeka, aż test je puści.
      await page.evaluate(() => {
        const decode = HTMLImageElement.prototype.decode;
        HTMLImageElement.prototype.decode = async function () { await new Promise((dalej) => { window.pusc = dalej; }); return decode.call(this); };
      });
      await page.locator(id('foto')).setInputFiles(await etykieta(page, '#d08020'));
      await expect(page.locator(id('foto-opis'))).toHaveText('Wczytuję…');
      await expect(page.locator(id('zapisz'))).toBeDisabled();
      await page.click(id('usun-zdjecie'));
      await expect(page.locator(id('zapisz'))).toBeEnabled();
      await page.evaluate(() => window.pusc());
      await page.waitForTimeout(500);
      await widacBezZdjecia(page, f.p);
      await page.click(id('zapisz'));
      await expect(page.locator(f.poZapisie)).toBeVisible();
      expect((await f.rekord(page, f.nazwa)).zdjecieId || null).toBeNull();
    });

    test('błąd zapisu: zdjęcie zostaje w bazie, a drugi zapis je usuwa', async ({ page }) => {
      const przed = await stanBazy(page);
      await f.edytuj(page);
      await page.click(id('usun-zdjecie'));
      await page.evaluate(() => {
        const usun = IDBObjectStore.prototype.delete;
        IDBObjectStore.prototype.delete = function () { IDBObjectStore.prototype.delete = usun; this.transaction.abort(); };
      });
      await page.click(id('zapisz'));
      await expect(page.locator(id('alert'))).toContainText('Nie zapisano.');
      expect(await stanBazy(page)).toEqual(przed);
      await widacBezZdjecia(page, f.p);
      await page.click(id('zapisz'));
      await expect(page.locator(f.poZapisie)).toBeVisible();
      expect((await f.rekord(page, f.nazwa)).zdjecieId || null).toBeNull();
    });
  });
}

test('wino: po usunięciu znikają „Szukaj po zdjęciu” i „Wklej opis”, a w Szczegółach i na liście nie ma zdjęcia', async ({ page }) => {
  await otworzWpis(page, 'Srebrna Sowa');
  await page.click('#s-edytuj');
  await expect(page.locator('#z-opisu')).toBeVisible();
  await page.click('#usun-zdjecie');
  await expect(page.locator('#z-opisu')).toBeHidden();
  await page.click('#zapisz');
  await expect(page.locator('#s-bez-zdjecia')).toBeVisible();
  await expect(page.locator('#s-powieksz')).toBeHidden();
  await expect(page.locator('#s-lens')).toBeHidden();
  await page.click('#s-do-listy');
  await expect(page.locator('#lista li', { hasText: 'Srebrna Sowa' })).toContainText('brak zdjęcia');
});

/* ---------- zdjęcie przeniesione z innego miejsca ---------- */

test.describe('przeniesione zdjęcie: usunięcie nie rusza miejsca, z którego pochodzi', () => {
  test('„Piję ponownie”', async ({ page }) => {
    const przed = await wino(page, 'Srebrna Sowa');
    const zdjecie = await zdjecieO(page, przed.zdjecieId);
    await otworzWpis(page, 'Srebrna Sowa');
    await page.click('#s-ponownie');
    await page.click('#usun-zdjecie');
    await expect(page.locator('#foto-zniknie')).toBeHidden();
    await page.fill('#nazwa', 'Druga Sowa');
    await ustawOcene(page, 3);
    await page.click('#zapisz');
    await expect(page.locator('#s-nazwa')).toHaveText('Druga Sowa');
    expect(await wino(page, 'Druga Sowa')).toMatchObject({ zdjecieId: null, miniatura: null });
    expect(await wino(page, 'Srebrna Sowa')).toEqual(przed);
    expect(await zdjecieO(page, przed.zdjecieId)).toEqual(zdjecie);
  });

  test('„Mam w domu”', async ({ page }) => {
    const przed = await wino(page, 'Zielony Lampion');
    await otworzWpis(page, 'Zielony Lampion');
    await page.click('#s-dom');
    await page.click('#but-usun-zdjecie');
    await page.click('#but-anuluj');
    await expect(page.locator('#odrzuc')).toBeVisible();  // samo usunięcie to też zmiana
    await page.click('#odrzuc-nie');
    await page.click('#but-zapisz');
    await expect(kartaButelki(page, 'Zielony Lampion')).toBeVisible();
    expect(await butelka(page, 'Zielony Lampion')).toMatchObject({ zdjecieId: null, miniatura: null, wpisId: przed.id });
    expect(await wino(page, 'Zielony Lampion')).toEqual(przed);
  });

  test('„Otwieram”: zdjęcie butelki zostaje, gdy są jeszcze sztuki', async ({ page }) => {
    const przed = await butelka(page, 'Srebrna Sowa');
    await page.click('#z-dom');
    await otwieram(page, 'Srebrna Sowa');
    await page.click('#usun-zdjecie');
    await page.fill('#nazwa', 'Otwarta Sowa');
    await ustawOcene(page, 4);
    await page.click('#zapisz');
    await expect(page.locator('#s-nazwa')).toHaveText('Otwarta Sowa');
    expect(await wino(page, 'Otwarta Sowa')).toMatchObject({ zdjecieId: null, miniatura: null });
    expect(await butelka(page, 'Srebrna Sowa')).toEqual({ ...przed, sztuk: 1 });
  });

  for (const [napis, usun, zapisz] of [['Spróbowałem', '#usun-zdjecie', '#zapisz'], ['Kupiłem', '#but-usun-zdjecie', '#but-zapisz']]) {
    test(`„${napis}”: po „Anuluj” zdjęcie zostaje na liście, po zapisie pozycja znika razem z nim`, async ({ page }) => {
      const przed = await magazyny(page);
      await page.click('#z-chce');
      for (const koniec of ['anuluj', 'zapisz']) {
        await page.getByRole('button', { name: `${napis}: Błękitna Latarnia` }).click();
        await page.click(usun);
        if (koniec === 'anuluj') {
          await page.click(zapisz.replace('zapisz', 'anuluj'));
          await page.click('#odrzuc-tak');
          await expect(page.locator('#ekran-lista')).toBeVisible();
          expect(await magazyny(page)).toEqual(przed);
          continue;
        }
        if (napis === 'Spróbowałem') await ustawOcene(page, 3);
        await page.click(zapisz);
        await expect(page.locator('#ekran-lista, #ekran-szczegoly').filter({ visible: true })).toHaveCount(1);
        await expect.poll(async () => (await magazyny(page)).chce.map((p) => p.nazwa)).toEqual(['Szary Zając']);
        const nowe = napis === 'Kupiłem' ? await butelka(page, 'Błękitna Latarnia') : await wino(page, 'Błękitna Latarnia');
        expect([nowe.zdjecieId, nowe.miniatura]).toEqual([null, null]);
      }
    });
  }

  test('przerwane „Piję ponownie” i „Mam w domu” po usunięciu zdjęcia wracają bez niego', async ({ page, bledy }) => {
    let strona = page;
    for (const [przycisk, p] of [['#s-ponownie', ''], ['#s-dom', 'but-']]) {
      await otworzWpis(strona, 'Srebrna Sowa');
      await strona.click(przycisk);
      await strona.click(`#${p}usun-zdjecie`);
      await strona.waitForTimeout(600);
      strona = await otworzPonownie(strona, bledy);
      await expect(strona.locator(`#${p}nazwa`)).toHaveValue('Srebrna Sowa');
      await widacBezZdjecia(strona, p);
      await strona.click(`#${p}anuluj`);
      await strona.click('#odrzuc-tak');
      await expect(strona.locator('#ekran-szczegoly')).toBeVisible();
      await widacObraz(strona.locator('#s-foto'));
      await strona.click('#s-do-listy');
    }
    await bezOsieroconychZdjec(strona);
  });

  // Ogólne 58 (58.2). Butelka z v2.1 nie ma swoich danych wina, a zapisana w obecnej wersji ma.
  test('„Otwieram” po usunięciu zdjęcia z butelki: formularz i nowy wpis bez zdjęcia, a wcześniejszy wpis nadal je ma', async ({ page }) => {
    await otworzWpis(page, 'Zielony Lampion');
    await page.click('#s-dom');
    await page.click('#but-zapisz');
    const stary = await wino(page, 'Zielony Lampion');
    const zdjecie = await zdjecieO(page, stary.zdjecieId);
    await otwieram(page, 'Zielony Lampion');
    await widacObraz(page.locator('#foto-podglad'));  // dopóki butelka ma zdjęcie, przechodzi
    await page.click('#anuluj');
    await edytujButelke(page, 'Zielony Lampion');
    await page.click('#but-usun-zdjecie');
    await page.click('#but-zapisz');
    await otwieram(page, 'Zielony Lampion');
    await widacBezZdjecia(page, '');
    await expect(page.locator('#informacja')).toHaveText(/^Dane przeniesione z butelki\./);
    expect(await page.evaluate(() => [wpis.kraj, wpis.region, wpis.szczepy])).toEqual([stary.kraj, stary.region, stary.szczepy]);
    await page.fill('#nazwa', 'Otwarty Lampion');
    await ustawOcene(page, 4);
    await page.click('#zapisz');
    await expect(page.locator('#s-bez-zdjecia')).toBeVisible();
    expect(await wino(page, 'Otwarty Lampion')).toMatchObject({ zdjecieId: null, miniatura: null, kraj: stary.kraj, szczepy: stary.szczepy });
    expect(await wino(page, 'Zielony Lampion')).toEqual(stary);
    expect(await zdjecieO(page, stary.zdjecieId)).toEqual(zdjecie);
  });

  test('„Otwieram” z butelki bez zdjęcia sprzed v2.4: dane z wpisu, ale bez jego zdjęcia', async ({ page }) => {
    const id = (await butelka(page, 'Srebrna Sowa')).id;
    await page.evaluate(async (nr) => {
      const b = await Baza.butelka(nr);
      await Baza.zapiszButelke({ ...b, zdjecieId: null, miniatura: null }, null, null, true);
    }, id);
    await otworz(page);
    const stary = await wino(page, 'Srebrna Sowa');
    const zdjecie = await zdjecieO(page, stary.zdjecieId);
    const przed = await butelka(page, 'Srebrna Sowa');
    expect(przed.producent).toBeUndefined();
    await page.click('#z-dom');
    await otwieram(page, 'Srebrna Sowa');
    await widacBezZdjecia(page, '');
    await expect(page.locator('#informacja')).toContainText('Resztę danych wina uzupełnił wcześniejszy wpis.');
    await page.fill('#nazwa', 'Otwarta Sowa');
    await ustawOcene(page, 4);
    await page.click('#zapisz');
    await expect(page.locator('#s-nazwa')).toHaveText('Otwarta Sowa');
    expect(await wino(page, 'Otwarta Sowa')).toMatchObject({
      zdjecieId: null, miniatura: null, producent: stary.producent, kraj: stary.kraj, region: stary.region, szczepy: stary.szczepy, kolor: stary.kolor, rodzaj: stary.rodzaj,
    });
    expect(await butelka(page, 'Srebrna Sowa')).toEqual({ ...przed, sztuk: przed.sztuk - 1 });
    expect(await wino(page, 'Srebrna Sowa')).toEqual(stary);
    expect(await zdjecieO(page, stary.zdjecieId)).toEqual(zdjecie);
  });
});

test('łączenie butelek po usunięciu zdjęcia: usunięte zdjęcie nie przechodzi do drugiej butelki', async ({ page }) => {
  await page.click('#z-dom');
  await edytujButelke(page, 'Srebrna Sowa');
  await page.click('#but-usun-zdjecie');
  await page.fill('#but-nazwa', 'Wzgórze Lisa');
  await page.fill('#but-rocznik', '2022');
  await page.click('#but-zapisz');
  await page.click('#stoi-zwieksz');
  await expect(kartaButelki(page, 'Srebrna Sowa')).toHaveCount(0);
  const razem = await butelka(page, 'Wzgórze Lisa');
  expect([razem.sztuk, razem.zdjecieId, razem.miniatura]).toEqual([5, null, null]);
});

/* ---------- kopia ---------- */

test('kopia po usunięciu zdjęć wczytuje się w pustej aplikacji, a starsza kopia pyta przy winie i butelce i sama przywraca zdjęcie na liście (48.11)', async ({ page, drugi }) => {
  for (const f of Object.values(FORMULARZE)) {
    await otworz(page);
    await f.edytuj(page);
    await page.click(`#${f.p}usun-zdjecie`);
    await page.click(`#${f.p}zapisz`);
    await expect(page.locator(f.poZapisie)).toBeVisible();
  }
  await otworz(page);
  const kopia = (await zapiszKopie(page)).tresc;
  expect(JSON.parse(kopia.split('\n')[0]).dane.format).toBe(5);  // zapis w v2.4 dodał nowe pola
  await otworz(drugi);
  await wczytajKopie(drugi, kopia);
  await expect(drugi.locator('#komunikat')).toContainText('Dodane: 3.');
  expect((await magazyny(drugi)).zdjecia).toHaveLength(3);  // dwie butelki i zdjęcie Zielonego Lampionu
  await bezOsieroconychZdjec(drugi);

  await wczytajKopie(page, daneTestowe('kopia-v2.1.txt'));
  for (const n of [1, 2]) {
    await expect(page.locator('#licznik')).toContainText(`Powtórka ${n} z 2`);
    await expect(page.locator('#roznice')).toContainText('Różnice: zdjęcie.');
    await page.click('#pomin');
  }
  await expect(page.locator('#komunikat')).toContainText('Dodane zdjęcia na liście „Chcę spróbować”: 1.');
  expect((await wino(page, 'Srebrna Sowa')).zdjecieId).toBeNull();
  expect((await butelka(page, 'Srebrna Sowa')).zdjecieId).toBeNull();
  expect((await pozycja(page, 'Błękitna Latarnia')).zdjecieId).toBeTruthy();
});

/* ---------- wygląd ---------- */

test('układ na 390 i 360 px: „Usuń zdjęcie” na prawo od galerii, 48 px, a pola nie skaczą po usunięciu', async ({ page }) => {
  const DLUGA = 'Winnica Stary Dąb Rezerwa Rodzinna Późny Zbiór Wybór Gospodarza 2019';
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [ktory, f] of Object.entries(FORMULARZE)) {
      await otworz(page);
      await f.edytuj(page);
      const miejsce = async (id) => page.locator(`#${f.p}${id}`).boundingBox();
      const [usun, galeria] = [await miejsce('usun-zdjecie'), await miejsce('foto-galeria')];
      expect(usun.height, ktory).toBe(48);
      expect(usun.x, ktory).toBeGreaterThanOrEqual(galeria.x + galeria.width);
      expect(Math.abs(usun.y - galeria.y), ktory).toBeLessThanOrEqual(12);
      expect(usun.x + usun.width, ktory).toBeLessThanOrEqual(width - 15);
      if (f.p) {
        // Notatka jest pod przyciskami, na całą szerokość, ze zdjęciem i bez.
        const przed = await miejsce('notatka');
        expect(przed.y).toBeGreaterThan(galeria.y + galeria.height);
        expect(przed.x).toBeLessThan(galeria.x + galeria.width);
        const nazwa = await miejsce('p-nazwa');
        await page.click(`#${f.p}usun-zdjecie`);
        const po = await miejsce('p-nazwa');
        expect([po.height, po.width, po.x]).toEqual([nazwa.height, nazwa.width, nazwa.x]);
        await page.fill(`#${f.p}nazwa`, DLUGA);
        expect(await page.locator(`#${f.p}nazwa`).evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
      }
      await page.click(`#${f.p}anuluj`);
      if (f.p) await page.click('#odrzuc-tak');
      await expect(page.locator(f.poZapisie)).toBeVisible();
    }
  }
});
