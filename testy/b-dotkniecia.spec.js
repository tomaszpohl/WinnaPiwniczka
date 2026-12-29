// Szybkie drugie dotknięcie przycisku, który cofa, nic nie robi (Ogólne 54).
// Każdy przycisk: stan po dwóch dotknięciach ma być taki sam jak po jednym.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {
  test, expect, przygotujStrone, otworz, stanBazy, wstawStareDane, etykieta, dodajZdjecie, ustawOcene, rozwin, noweWino, otworzWpis, edytujPozycje, edytujButelke,
  wczytajKopie, daneTestowe,
} = require('./pomoc');

const REPO = path.join(__dirname, '..');
const OPIS = 'To Modra Łódka – portugalskie czerwone wino ze szczepu trincadeira.';

// Kopia, w której trzy wina mają inne notatki: trzy pytania o powtórki.
const roznaKopia = () => daneTestowe('kopia-v2.1.txt').split('\n').map((l) => {
  if (!l.startsWith('{"rekord":"wino"')) return l;
  const r = JSON.parse(l);
  r.dane.notatka = 'inna notatka';
  return JSON.stringify(r);
}).join('\n');

const powtorka = async (s) => { await wczytajKopie(s, roznaKopia()); await expect(s.locator('#licznik')).toHaveText('Powtórka 1 z 3'); };
const ostatniaPowtorka = async (s) => {
  await powtorka(s);
  for (const n of [2, 3]) { await s.click('#pomin'); await expect(s.locator('#licznik')).toHaveText(`Powtórka ${n} z 3`); }
};
const edycjaWina = async (s) => { await otworzWpis(s, 'Srebrna Sowa'); await s.click('#s-edytuj'); };
const lista = (typ) => async (s) => { await noweWino(s); await rozwin(s); await s.click(`.otworz[data-lista="${typ}"]`); };
const opis = async (s) => { await noweWino(s); await dodajZdjecie(s, await etykieta(s)); await s.click('#wklej-opis'); await expect(s.locator('#okno-opisu')).toBeVisible(); };
const opisReczny = (tekst) => async (s) => { await opis(s); await s.fill('#opis-tekst', tekst); await s.click('#opis-rozpoznaj'); };
const chce = async (s) => { await s.click('#z-chce'); };
const edycjaChce = async (s) => { await chce(s); await edytujPozycje(s, 'Szary Zając'); };
const dom = async (s) => { await s.click('#z-dom'); };
const edycjaButelki = async (s) => { await dom(s); await edytujButelke(s, 'Wzgórze Lisa'); };
const juzStoi = async (s) => { await dom(s); await s.click('#dom-dodaj'); await s.fill('#but-nazwa', 'Wzgórze Lisa'); await s.fill('#but-rocznik', '2022'); await s.click('#but-zapisz'); };
const wlasne = async (s) => { await s.click('#ustawienia'); await s.click('#do-wlasnych'); };
// Od v2.4 formularz edycji jest dłuższy niż ekran.
const doPrzycisku = (s, przycisk) => s.locator(przycisk).scrollIntoViewIfNeeded();
const popraw = async (s) => { await wlasne(s); await s.locator('.wlasna', { hasText: 'Rieslng' }).click(); };

// [opis, przycisk, kroki przed dotknięciem]
const PRZYCISKI = [
  ['Ustawienia: „Lista”', '#do-listy', (s) => s.click('#ustawienia')],
  ['Ustawienia: „Anuluj” w pytaniu o wczytanie', '#wczytaj-nie', async (s) => { await s.click('#ustawienia'); await s.click('#wczytaj-kopie'); }],
  ['Własne pozycje: „Ustawienia”', '#do-ustawien', wlasne],
  ['Poprawianie: „Anuluj”', '#wl-anuluj', popraw],
  ['Poprawianie: „Zapisz”', '#wl-zapisz', async (s) => { await popraw(s); await s.fill('#wl-nazwa', 'Srebrnik'); }],
  ['Poprawianie: „Odrzuć zmiany”', '#odrzuc-tak', async (s) => { await popraw(s); await s.fill('#wl-nazwa', 'X'); await s.click('#wl-anuluj'); }],
  // Czerwony przycisk w pytaniu bywa w tym samym miejscu, więc drugie dotknięcie nie może usunąć od razu (Ogólne 57).
  ['Szczegóły: „Usuń wpis” tylko otwiera pytanie', '#s-usun', async (s) => { await otworzWpis(s, 'Srebrna Sowa'); await s.locator('#s-usun').scrollIntoViewIfNeeded(); }],
  ['„Chcę spróbować”: „Usuń z listy” tylko otwiera pytanie', '#chce-usun', async (s) => { await edycjaChce(s); await doPrzycisku(s, '#chce-usun'); }],
  ['Butelka: „Usuń butelkę” tylko otwiera pytanie', '#but-usun', async (s) => { await edycjaButelki(s); await doPrzycisku(s, '#but-usun'); }],
  ['Własna pozycja: „Usuń z listy” tylko otwiera pytanie', '#wl-usun', popraw],
  ['Usuwanie własnej pozycji: „Anuluj”', '#wl-usun-nie', async (s) => { await popraw(s); await s.click('#wl-usun'); }],
  ['Usuwanie własnej pozycji: „Usuń z listy”', '#wl-usun-tak', async (s) => { await popraw(s); await s.click('#wl-usun'); }],
  ['Szczegóły: „Lista”', '#s-do-listy', (s) => otworzWpis(s, 'Srebrna Sowa')],
  ['Szczegóły: „Anuluj” w pytaniu o usunięcie', '#usun-nie', async (s) => { await otworzWpis(s, 'Srebrna Sowa'); await s.click('#s-usun'); }],
  ['Szczegóły: potwierdzone „Usuń wpis”', '#usun-tak', async (s) => { await otworzWpis(s, 'Srebrna Sowa'); await s.click('#s-usun'); }],
  ['Powtórka: „Anuluj”', '#przerwij', powtorka],
  ['Powtórka: „Pomiń” odpowiada tylko na jedno pytanie', '#pomin', powtorka],
  ['Powtórka: „Zastąp” odpowiada tylko na jedno pytanie', '#zastap', powtorka],
  ['Powtórka: ostatnie „Pomiń”', '#pomin', ostatniaPowtorka],
  ['Powtórka: ostatnie „Zastąp”', '#zastap', ostatniaPowtorka],
  ['Filtry: „Zamknij”', '#filtry-zamknij', (s) => s.click('#otworz-filtry')],
  ['Filtry: „Pokaż wina”', '#filtry-pokaz', (s) => s.click('#otworz-filtry')],
  ['Zdjęcie: „Zamknij”', '#zdjecie-zamknij', async (s) => { await otworzWpis(s, 'Srebrna Sowa'); await s.click('#s-powieksz'); }],
  ['Nowe wino: „Anuluj”', '#anuluj', noweWino],
  ['Nowe wino: „Zapisz”', '#zapisz', async (s) => { await noweWino(s); await s.fill('#nazwa', 'Nowe Wino'); await ustawOcene(s, 3); }],
  ['„Spróbowałem”: „Zapisz”', '#zapisz', async (s) => { await chce(s); await s.getByRole('button', { name: 'Spróbowałem: Szary Zając' }).click(); await ustawOcene(s, 3); }],
  ['Edycja wina: „Anuluj”', '#anuluj', edycjaWina],
  ['Edycja wina: „Zapisz”', '#zapisz', edycjaWina],
  ['Edycja wina: „Odrzuć zmiany”', '#odrzuc-tak', async (s) => { await edycjaWina(s); await s.fill('#nazwa', 'X'); await s.click('#anuluj'); }],
  ['Edycja wina: „Wróć do edycji”', '#odrzuc-nie', async (s) => { await edycjaWina(s); await s.fill('#nazwa', 'X'); await s.click('#anuluj'); }],
  ['Edycja wina: „Odrzuć zmiany” po „wstecz”', '#odrzuc-tak', async (s) => { await edycjaWina(s); await s.fill('#nazwa', 'X'); await s.goBack(); }],
  ['„To wino już masz”', '#masz-lista .wiersz-wina', async (s) => { await edycjaWina(s); await s.fill('#nazwa', 'Modra'); await s.evaluate(() => { wpis.stanPoczatkowy = stan(); }); }],
  ['Lista krajów: „Anuluj”', '#zamknij', lista('kraj')],
  ['Lista krajów: wybór', '#pozycje .pozycja >> nth=2', lista('kraj')],
  ['Lista krajów: „Dodaj”', '#dodaj-wlasna', async (s) => { await lista('kraj')(s); await s.fill('#szukaj', 'Nowa Kraina'); }],
  ['Lista szczepów: „Gotowe”', '#gotowe', lista('szczep')],
  ['Opis: „Zamknij”', '#opis-zamknij', opis],
  ['Opis: „Wróć do formularza”', '#opis-wroc', opisReczny('Przepis na ciasto.')],
  ['Opis: „Uzupełnij”', '#opis-uzupelnij', opisReczny(OPIS)],
  ['„Chcę spróbować”: „Anuluj”', '#chce-anuluj', async (s) => { await chce(s); await s.click('#chce-dodaj'); }],
  ['„Chcę spróbować”: „Zapisz”', '#chce-zapisz', async (s) => { await edycjaChce(s); await s.fill('#chce-notatka', 'inna'); }],
  ['„Chcę spróbować”: „Odrzuć zmiany”', '#odrzuc-tak', async (s) => { await edycjaChce(s); await s.fill('#chce-notatka', 'inna'); await s.click('#chce-anuluj'); }],
  ['Usuwanie pozycji: „Anuluj”', '#chce-usun-nie', async (s) => { await edycjaChce(s); await s.click('#chce-usun'); }],
  ['Usuwanie pozycji: „Usuń z listy”', '#chce-usun-tak', async (s) => { await edycjaChce(s); await s.click('#chce-usun'); }],
  ['Butelka: „Anuluj”', '#but-anuluj', edycjaButelki],
  ['Butelka ze Szczegółów: „Anuluj”', '#but-anuluj', async (s) => { await otworzWpis(s, 'Srebrna Sowa'); await s.click('#s-dom'); }],
  ['Butelka: „Zapisz”', '#but-zapisz', async (s) => { await edycjaButelki(s); await s.fill('#but-cena', '9'); }],
  ['Butelka: „Odrzuć zmiany”', '#odrzuc-tak', async (s) => { await edycjaButelki(s); await s.fill('#but-cena', '9'); await s.click('#but-anuluj'); }],
  ['„To wino już stoi w domu”: „Anuluj”', '#stoi-nie', juzStoi],
  ['„To wino już stoi w domu”: „Zwiększ”', '#stoi-zwieksz', juzStoi],
  // Ogólne 59: „Anuluj” w oknie leży w miejscu „Zapisz”, więc okno ma zostać otwarte.
  ['Butelka: „Zapisz” przy takim samym winie w domu tylko otwiera okno', '#but-zapisz', async (s) => { await dom(s); await s.click('#dom-dodaj'); await s.fill('#but-nazwa', 'Wzgórze Lisa'); await s.fill('#but-rocznik', '2022'); }],
  ...[['„Chcę spróbować”', 'chce-', '#ekran-chce-dodaj', edycjaChce], ['Butelka', 'but-', '#ekran-butelka', edycjaButelki]].flatMap(([gdzie, p, ekran, kroki]) => {
    const listaTu = (typ) => async (s) => { await kroki(s); await s.locator(`${ekran} .otworz[data-lista="${typ}"]`).click(); };
    const opisTu = async (s) => { await kroki(s); await s.locator(`#${p}foto`).setInputFiles(await etykieta(s)); await s.click(`#${p}wklej-opis`); await expect(s.locator('#okno-opisu')).toBeVisible(); };
    return [
      [`${gdzie}: lista krajów, „Anuluj”`, '#zamknij', listaTu('kraj')],
      [`${gdzie}: lista krajów, wybór`, '#pozycje .pozycja >> nth=2', listaTu('kraj')],
      [`${gdzie}: lista szczepów, „Gotowe”`, '#gotowe', listaTu('szczep')],
      [`${gdzie}: opis, „Zamknij”`, '#opis-zamknij', opisTu],
      [`${gdzie}: opis, „Uzupełnij”`, '#opis-uzupelnij', async (s) => { await opisTu(s); await s.fill('#opis-tekst', OPIS); await s.click('#opis-rozpoznaj'); }],
    ];
  }),
  ['Usuwanie butelki: „Anuluj”', '#but-usun-nie', async (s) => { await edycjaButelki(s); await s.click('#but-usun'); }],
  ['Usuwanie butelki: „Usuń butelkę”', '#but-usun-tak', async (s) => { await edycjaButelki(s); await s.click('#but-usun'); }],
];

const wSrodek = async (przycisk) => { const r = await przycisk.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
const SPOSOBY = {
  'raz': async (s, przycisk) => s.touchscreen.tap(...await wSrodek(przycisk)),
  // Drugie dotknięcie trafia w ten sam przycisk, zanim przeglądarka zdąży się cofnąć.
  'zanim telefon zareaguje': (s, przycisk) => przycisk.evaluate((p) => { p.click(); p.click(); }),
  'po 60 ms': async (s, przycisk) => { const m = await wSrodek(przycisk); await s.touchscreen.tap(...m); await s.waitForTimeout(60); await s.touchscreen.tap(...m); },
  'po 250 ms': async (s, przycisk) => { const m = await wSrodek(przycisk); await s.touchscreen.tap(...m); await s.waitForTimeout(250); await s.touchscreen.tap(...m); },
  // Telefon zajęty przez 600 ms po cofnięciu: drugie dotknięcie jest później niż zwykle, ale nowy ekran dopiero się pokazał.
  'na wolnym telefonie, po cofnięciu': async (s, przycisk) => {
    await s.evaluate(() => window.addEventListener('popstate', () => {
      window.cofnieto = true;
      const koniec = performance.now() + 600;
      while (performance.now() < koniec);
    }));
    const m = await wSrodek(przycisk);
    await s.touchscreen.tap(...m);
    await s.waitForTimeout(500);
    if (await s.evaluate(() => window.cofnieto)) await s.touchscreen.tap(...m);
  },
  // Telefon zajęty od razu po dotknięciu: drugie czeka w kolejce i trafia dopiero na nowy ekran.
  'na wolnym telefonie, w kolejce': async (s, przycisk) => {
    await s.evaluate(() => window.addEventListener('click', () => { const koniec = performance.now() + 600; while (performance.now() < koniec); }, { once: true }));
    const m = await wSrodek(przycisk);
    const pierwsze = s.touchscreen.tap(...m);
    await s.waitForTimeout(300);
    await Promise.all([pierwsze, s.touchscreen.tap(...m)]);
  },
};

// Co widać, gdzie jest historia i ile jest danych. Poza aplikacją: sam adres.
async function stan(strona) {
  if (!strona.url().startsWith('http')) return strona.url();
  const baza = (await stanBazy(strona)).magazyny;
  return {
    ...await strona.evaluate(() => ({
      ekrany: [...document.querySelectorAll('.ekran:not([hidden]), .zaslona:not([hidden]), .okno-zdjecia:not([hidden])')].map((e) => e.id),
      zakladka, historia: history.state && history.state.e, dlugosc: history.length,
      licznik: ekran === 'powtorka' ? document.getElementById('licznik').textContent : '', kursor: document.activeElement.id,
    })),
    ile: Object.values(baza).map((r) => r.length),
  };
}

for (const [nazwa, przycisk, kroki] of PRZYCISKI) {
  test(`${nazwa}: drugie dotknięcie nic nie robi`, async ({ browser, contextOptions, bledy }) => {
    test.slow();
    let wzor;
    for (const [sposob, dotknij] of Object.entries(SPOSOBY)) {
      const okno = await browser.newContext({ ...contextOptions, viewport: { width: 390, height: 844 } });
      const strona = await okno.newPage();
      await przygotujStrone(strona, bledy);
      await wstawStareDane(strona, 'baza-v2.1.json');
      await strona.goto('about:blank');  // „wstecz” z listy wychodzi z aplikacji
      await otworz(strona);
      await kroki(strona);
      await strona.waitForTimeout(500);  // kroki też cofają, a ich ochrona ma już minąć
      await dotknij(strona, strona.locator(przycisk));
      await strona.waitForTimeout(sposob.startsWith('na wolnym') ? 1200 : 500);
      const wynik = await stan(strona);
      if (sposob === 'raz') wzor = wynik;
      else if (sposob === 'zanim telefon zareaguje') expect({ ...wynik, kursor: '' }, sposob).toEqual({ ...wzor, kursor: '' });
      else expect(wynik, sposob).toEqual(wzor);
      expect(bledy, sposob).toEqual([]);
      await okno.close();
    }
  });
}

for (const [nazwa, przycisk, tak, kroki] of [
  ['„Chcę spróbować”', '#chce-usun', '#chce-usun-tak', edycjaChce], ['butelka', '#but-usun', '#but-usun-tak', edycjaButelki],
]) {
  test(`${nazwa}: po przeczytaniu pytania to samo miejsce na ekranie usuwa jak dotąd`, async ({ page }) => {
    await wstawStareDane(page, 'baza-v2.1.json');
    await otworz(page);
    const ile = async () => { const { chce: c, zdjecia: z } = (await stanBazy(page)).magazyny; return c.length + z.filter((x) => x.butelka).length; };
    await kroki(page);
    await doPrzycisku(page, przycisk);
    await page.waitForTimeout(500);
    const m = await wSrodek(page.locator(przycisk));
    await page.touchscreen.tap(...m);
    await page.waitForTimeout(500);
    expect(await ile()).toBe(4);
    await expect(page.locator(tak)).toBeVisible();
    await page.touchscreen.tap(...m);
    await expect(page.locator('#ekran-lista')).toBeVisible();
    expect(await ile()).toBe(3);
  });
}

test('spokojne drugie dotknięcie i dotknięcie w innym miejscu działają od razu', async ({ page }) => {
  await otworz(page);
  const srodek = async (id) => wSrodek(page.locator(id));
  await page.click('#ustawienia');
  await page.waitForTimeout(500);
  const m = await srodek('#do-listy');
  await page.touchscreen.tap(...m);
  await expect(page.locator('#ekran-lista')).toBeVisible();
  await page.touchscreen.tap(...await srodek('#z-chce'));  // inne miejsce, bez czekania
  await expect(page.locator('#widok-chce')).toBeVisible();
  await page.waitForTimeout(500);
  await page.touchscreen.tap(...await srodek('#z-wina'));
  await page.touchscreen.tap(...m);  // to samo miejsce po pół sekundy
  await expect(page.locator('#ekran-ustawienia')).toBeVisible();
});

// Pilnuje, żeby nowy przycisk nie ominął ochrony ani tej listy.
test('każdy przycisk, który zamyka ekran albo okno albo pyta o usunięcie, jest na liście testów i cofa przez cofnij()', async () => {
  const index = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const sprawdzane = new Set(PRZYCISKI.map(([, p]) => p));
  const zamykajace = [...index.matchAll(/<button[^>]*id="([^"]+)"[^>]*>([^<]+)</g)]
    .filter(([, , napis]) => /^(Anuluj|Zamknij|Lista|Ustawienia|Zapisz|Pokaż wina|Uzupełnij|Wróć .*|Odrzuć zmiany|Usuń (wpis|z listy|butelkę)|Pomiń.*|Zastąp.*)$/.test(napis.trim()))
    .map(([, id]) => id);
  expect(zamykajace.length).toBeGreaterThan(30);
  expect(zamykajace.filter((id) => !sprawdzane.has('#' + id))).toEqual([]);

  // Samo history.back() zostaje tylko w obsłudze „naprzód”, a history.go() tylko w cofnij().
  const wolne = fs.readdirSync(REPO).filter((p) => p.endsWith('.js')).flatMap((p) => fs.readFileSync(path.join(REPO, p), 'utf8').split('\n')
    .filter((l) => /history\.(back|go)\(/.test(l)).map((l) => `${p}: ${l.trim()}`));
  expect(wolne.filter((l) => !/history\.back\(\); return true; \}|cel === 'filtry'|if \(!opisOtwarty\)|if \(ekran !== 'wybor'\)/.test(l))).toEqual(['aplikacja.js: history.go(-ile);']);
});
