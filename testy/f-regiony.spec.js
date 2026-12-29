// Takie same własne regiony łączą się przy poprawianiu nazw (Ogólne 60, warianty 60.2, 60.3 i 60.6). Wszystkie nazwy są zmyślone.
'use strict';
const { test, expect, otworz, stanBazy, wstawStareDane, doWlasnych, wlasnaPozycja, otworzWlasna, poprawWlasna, zapiszKopie } = require('./pomoc');

const TERAZ_ISO = '2026-12-26T11:00:00.000Z';
const KIEDYS = '2026-11-01T10:00:00.000Z';
const PELNE = { producent: '', kraj: '', region: '', szczepy: [], kolor: '', rodzaj: '', profil: '' };
const zapis = (id, w) => ({ id, utworzono: KIEDYS, zmieniono: KIEDYS, notatka: '', rocznik: '', cena: '', miejsce: '', ...PELNE, nieznane: { x: [1] }, ...w });

// wina, chce, dom: { nazwa, kraj, region }, własne: [typ, nazwa, kraj]. Kolejność własnych pozycji jest taka jak na liście.
async function wstaw(strona, { wina = [], chce = [], dom = [], wlasne }) {
  await wstawStareDane(strona, {
    bazy: {
      'winna-piwniczka': {
        wersja: 2,
        magazyny: {
          wina: wina.map((w, i) => zapis(`wino-${i}`, { data: '2026-11-01', ocena: 4, kupie: null, zdjecieId: null, miniatura: null, ...w })),
          chce: chce.map((w, i) => zapis(`chce-${i}`, w)),
          zdjecia: dom.map((w, i) => ({ id: `butelka-${i}`, typ: 'image/jpeg', dane: { base64: '' }, butelka: zapis(`butelka-${i}`, { sztuk: 2, wpisId: null, zdjecieId: null, miniatura: null, ...w }) })),
          wlasne: wlasne.map(([typ, nazwa, kraj = ''], i) => ({ id: `wlasna-${i}`, typ, nazwa, kraj })),
        },
      },
    },
    pamiec: {},
  });
  await otworz(strona);
}
const magazyny = async (strona) => (await stanBazy(strona)).magazyny;
const zapisy = (m) => Object.fromEntries([...m.wina, ...m.chce, ...m.zdjecia.map((z) => z.butelka)].map((w) => [w.nazwa, w]));
const regiony = async (strona) => (await magazyny(strona)).wlasne.filter((w) => w.typ === 'region').map((w) => `${w.nazwa}|${w.kraj}`).sort();
const skutki = (strona) => strona.locator('#wl-skutki-tekst');

/* ---------- zmiana nazwy kraju ---------- */

const TRZY = (kraj, region) => ({ wina: [{ nazwa: 'Wino', kraj, region }], chce: [{ nazwa: 'Pozycja', kraj, region }], dom: [{ nazwa: 'Butelka', kraj, region }] });

for (const [opis, wlasne, nowa, kraj, region] of [
  ['nazwy nie ma na liście krajów, ale ma ją już własny region', [['kraj', 'Zielona Wyspaa'], ['region', 'szklany las', 'Zielona Wyspaa'], ['region', 'Szklany Las', 'Zielona Wyspa']], 'Zielona Wyspa', 'Zielona Wyspa', 'Szklany Las'],
  ['kraj przy regionie bez polskich znaków i małą literą', [['kraj', 'Zielona Wyspaa'], ['region', 'szklany las', 'Zielona Wyspaa'], ['region', 'Szklany Las', 'zrodlana kraina']], 'Źródlana Kraina', 'Źródlana Kraina', 'Szklany Las'],
  ['dwa takie same regiony w poprawianym kraju', [['kraj', 'Zielona Wyspaa'], ['region', 'Szklany Las', 'Zielona Wyspaa'], ['region', 'szklany las', 'zielona wyspaa']], 'Zielona Wyspa', 'Zielona Wyspa', 'Szklany Las'],
  ['połączenie z własnym krajem, przy regionie inna pisownia', [['kraj', 'Zielona Wyspaa'], ['kraj', 'Zielona Wyspa'], ['region', 'szklany las', 'Zielona Wyspaa'], ['region', 'Szklany Las', 'ZIELONA WYSPA']], 'zielona wyspa', 'Zielona Wyspa', 'Szklany Las'],
  ['połączenie z gotowym krajem, przy regionie inna pisownia', [['kraj', 'Zielona Wyspaa'], ['region', 'szklany las', 'Zielona Wyspaa'], ['region', 'Szklany Las', 'polska']], 'Polska', 'Polska', 'Szklany Las'],
]) {
  test(`kraj: ${opis}`, async ({ page }) => {
    await wstaw(page, { ...TRZY('Zielona Wyspaa', 'szklany las'), wlasne: [...wlasne, ['region', 'Szklany Las', ''], ['region', 'Szklany Las', 'Czechy'], ['szczep', 'Srebrnik']] });
    const przed = await magazyny(page);
    await otworzWlasna(page, 'Zielona Wyspaa', nowa);
    await expect(skutki(page)).toContainText('Takie same regiony się połączą: 1. Tego nie da się cofnąć.');
    await page.click('#wl-zapisz');
    await expect(page.locator('#ekran-wlasne')).toBeVisible();
    expect(await regiony(page)).toEqual([`${region}|${kraj}`, 'Szklany Las|Czechy', 'Szklany Las|'].sort());
    await expect(page.locator('.wlasna', { hasText: kraj }).filter({ hasText: 'Szklany Las' })).toHaveCount(1);
    await expect(page.locator('.wlasna', { hasText: kraj }).filter({ hasText: 'Szklany Las' })).toContainText('3 zapisy');
    const [stare, nowe] = [zapisy(przed), zapisy(await magazyny(page))];
    for (const n of ['Wino', 'Pozycja', 'Butelka']) expect(nowe[n], n).toEqual({ ...stare[n], kraj, region, zmieniono: TERAZ_ISO });

    // W formularzu region jest na liście tego kraju i jest zaznaczony.
    await page.click('#do-ustawien');
    await page.click('#do-listy');
    await page.locator('#lista li').first().click();
    await page.click('#s-edytuj');
    await page.click('#ekran-form .otworz[data-lista="region"]');
    await page.fill('#szukaj', 'szklany');
    await expect(page.locator('#pozycje .pozycja[aria-pressed="true"]')).toHaveText([/^Szklany Las/]);
    await expect(page.locator('#pozycje .pozycja')).toHaveCount(1);
  });
}

test('zapisy, których poprawka nie dotyczy, zostają bez zmian i bez nowej daty; inne regiony też', async ({ page }) => {
  const inne = { kraj: 'zielona wyspa', region: 'SZKLANY LAS' };
  await wstaw(page, {
    wina: [{ nazwa: 'Zmienione', kraj: 'Zielona Wyspaa', region: 'Szklany Las' }, { nazwa: 'Już było', ...inne }, { nazwa: 'Bez kraju', region: 'Szklany Las' }, { nazwa: 'Czeskie', kraj: 'Czechy', region: 'Szklany Las' }],
    chce: [{ nazwa: 'Na liście', ...inne }], dom: [{ nazwa: 'W domu', ...inne }],
    wlasne: [['kraj', 'Zielona Wyspaa'], ['region', 'Szklany Las', 'Zielona Wyspaa'], ['region', 'Szklany Las', 'zielona wyspa'], ['region', 'Modra Dolina', 'zielona wyspa'], ['region', 'modra dolina', 'zielona wyspa']],
  });
  const przed = zapisy(await magazyny(page));
  await poprawWlasna(page, 'Zielona Wyspaa', 'Zielona Wyspa');
  const po = zapisy(await magazyny(page));
  expect(po).toEqual({ ...przed, Zmienione: { ...przed.Zmienione, kraj: 'Zielona Wyspa', zmieniono: TERAZ_ISO } });
  // Powtórka, z którą nic się nie łączy, zostaje taka, jaka była.
  expect(await regiony(page)).toEqual(['Modra Dolina|zielona wyspa', 'Szklany Las|Zielona Wyspa', 'modra dolina|zielona wyspa']);
});

test('uprzedzenie jest tylko wtedy, gdy regiony się połączą, a przy łączeniu krajów zdanie o cofaniu jest raz (60.3)', async ({ page }) => {
  await wstaw(page, { ...TRZY('Zielona Wyspaa', 'Szklany Las'), wlasne: [['kraj', 'Zielona Wyspaa'], ['region', 'Szklany Las', 'Zielona Wyspaa'], ['region', 'Szklany Las', 'Srebrna Ziemia'], ['region', 'Szklany Las', 'polska']] });
  await otworzWlasna(page, 'Zielona Wyspaa');
  await expect(skutki(page)).not.toContainText('cofnąć');
  await page.fill('#wl-nazwa', 'Zielona Wyspa');
  await expect(skutki(page)).toHaveText('Po „Zapisz” nazwa zmieni się na liście, w winach, butelkach i „Chcę spróbować”. Zmieni się też kraj przy własnych regionach: 1.');
  await page.fill('#wl-nazwa', 'srebrna ziemia');
  await expect(skutki(page)).toHaveText('Po „Zapisz” nazwa zmieni się na liście, w winach, butelkach i „Chcę spróbować”. Zmieni się też kraj przy własnych regionach: 1. Takie same regiony się połączą: 1. Tego nie da się cofnąć.');
  await page.fill('#wl-nazwa', 'Polska');
  await expect(skutki(page)).toHaveText('Po „Zapisz” obie pozycje się połączą, a „Zielona Wyspaa” zniknie. Nową nazwę dostaną wina, butelki i „Chcę spróbować”, razem zapisów: 3. Zmieni się też kraj przy własnych regionach: 1. Takie same regiony się połączą: 1. Tego nie da się cofnąć.');
  // Nic nie wystaje na wąskim ekranie.
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.locator('#wl-skutki').evaluate((e) => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().right <= innerWidth)).toBe(true);
  }
});

test('aktualizacja i samo otwarcie ekranów nie ruszają powtórzonego regionu; kopia ma go nadal dwa razy', async ({ page }) => {
  await wstaw(page, { ...TRZY('Zielona Wyspa', 'Szklany Las'), wlasne: [['kraj', 'Zielona Wyspa'], ['region', 'Szklany Las', 'Zielona Wyspa'], ['region', 'Szklany Las', 'Zielona Wyspa']] });
  const przed = await stanBazy(page);
  await doWlasnych(page);
  await expect(wlasnaPozycja(page, 'Szklany Las')).toHaveCount(2);
  await otworz(page);
  const { tresc } = await zapiszKopie(page);
  expect(tresc.split('Szklany Las|').length + (tresc.match(/"typ":"region"/g) || []).length).toBe(3);
  expect(await stanBazy(page)).toEqual(przed);
});

test('błąd w trakcie łączenia regionów cofa wszystko, a drugi zapis się udaje', async ({ page }) => {
  await wstaw(page, { ...TRZY('Zielona Wyspaa', 'Szklany Las'), wlasne: [['kraj', 'Zielona Wyspaa'], ['region', 'Szklany Las', 'Zielona Wyspaa'], ['region', 'Szklany Las', 'zielona wyspa']] });
  const przed = await stanBazy(page);
  await otworzWlasna(page, 'Zielona Wyspaa', 'Zielona Wyspa');
  // Wina, butelki, pozycje i nowe nazwy już się zapisały, a usunięcie powtórzonego regionu się nie udaje.
  await page.evaluate(() => {
    const usun = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.delete = function () { IDBObjectStore.prototype.delete = usun; this.transaction.abort(); };
  });
  await page.click('#wl-zapisz');
  await expect(page.locator('#wl-alert')).toHaveText('Nie zapisano. Spróbuj jeszcze raz.');
  expect(await stanBazy(page)).toEqual(przed);
  await page.click('#wl-zapisz');
  await expect(page.locator('#ekran-wlasne')).toBeVisible();
  expect(await regiony(page)).toEqual(['Szklany Las|Zielona Wyspa']);
});

/* ---------- zmiana nazwy regionu (60.6) ---------- */

test('region: łączy się także wtedy, gdy kraj ma inną pisownię, z własnym i z gotowym', async ({ page }) => {
  await wstaw(page, { ...TRZY('Srebrna Ziemia', 'Szklny Las'), wlasne: [['region', 'Szklny Las', 'Srebrna Ziemia'], ['region', 'Szklany Las', 'srebrna ziemia'], ['region', 'Lubskie', 'polska']] });
  await otworzWlasna(page, 'Szklny Las', 'szklany las');
  await expect(page.locator('#wl-skutki-tytul')).toHaveText('„Szklany Las” już jest na liście.');
  await expect(skutki(page)).toContainText('Tego nie da się cofnąć.');
  await page.click('#wl-zapisz');
  await expect(page.locator('#ekran-wlasne')).toBeVisible();
  await poprawWlasna(page, 'Lubskie', 'Lubuskie');
  expect(await regiony(page)).toEqual(['Szklany Las|srebrna ziemia']);
  const po = zapisy(await magazyny(page));
  for (const n of ['Wino', 'Pozycja', 'Butelka']) expect([po[n].kraj, po[n].region, po[n].zmieniono], n).toEqual(['Srebrna Ziemia', 'Szklany Las', TERAZ_ISO]);
});

test('region bez kraju: łączy się z takim samym bez kraju, choć ta nazwa jest też w innym kraju', async ({ page }) => {
  await wstaw(page, { wina: [{ nazwa: 'A', region: 'Duoro' }], wlasne: [['region', 'Duoro'], ['region', 'Douro'], ['region', 'Douro', 'Hiszpania']] });
  await poprawWlasna(page, 'Duoro', 'Douro');
  expect(await regiony(page)).toEqual(['Douro|', 'Douro|Hiszpania']);
  expect(zapisy(await magazyny(page)).A).toMatchObject({ kraj: '', region: 'Douro' });
});

test('region bez kraju: uzupełniony kraj w winie i kraj regionu, który zostaje, mają pisownię z listy', async ({ page }) => {
  await wstaw(page, { wina: [{ nazwa: 'A', region: 'Szklny Las' }], wlasne: [['region', 'Szklny Las'], ['region', 'Szklany Las', 'polska']] });
  await otworzWlasna(page, 'Szklny Las', 'Szklany Las');
  await expect(skutki(page)).toContainText('Zapisy bez kraju dostaną też kraj: Polska.');
  await page.click('#wl-zapisz');
  await expect(page.locator('#ekran-wlasne')).toBeVisible();
  expect(await regiony(page)).toEqual(['Szklany Las|Polska']);
  expect(zapisy(await magazyny(page)).A).toMatchObject({ kraj: 'Polska', region: 'Szklany Las' });
});

/* ---------- losowe, zmyślone dane ---------- */

// Sprawdzenie nie korzysta z funkcji aplikacji, które liczą poprawkę. Zwraca opisy błędów i to, ile przypadków naprawdę wystąpiło.
function sprawdzLosowe({ ile, ziarno, zBaza }) {
  let s = ziarno;
  const los = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const z = (a) => a[Math.floor(los() * a.length)];
  const KRAJE = ['Zielona Wyspa', 'zielona wyspa', 'Zielona Wyspą', 'Srebrna Ziemia', 'srebrna ziemia', 'Złota Góra', 'zlota gora', 'Polska', 'polska', 'Portugalia'];
  const REG = ['Szklany Las', 'szklany las', 'Lubuskie', 'lubuskie', 'Douro', 'Modra Dolina', 'MODRA  DOLINA'];
  const SZCZ = ['Srebrnik', 'srebrnik', 'Riesling', 'Bursztynek'];
  const pr = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').trim().replace(/\s+/g, ' ');
  const takie = (a, b) => pr(a) === pr(b);
  const gotowyRegion = (w) => Object.entries(REGIONY).some(([k, r]) => takie(k, w.kraj) && r.some((n) => takie(n, w.nazwa)));
  const pary = (l) => { const r = l.filter((w) => w.typ === 'region'); return r.flatMap((a, i) => r.slice(i + 1).filter((b) => takie(a.nazwa, b.nazwa) && takie(a.kraj, b.kraj)).map((b) => [a, b])); };
  const ten = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const bledy = [];
  const licznik = { poprawki: 0, kraj: 0, region: 0, szczep: 0, polaczoneRegiony: 0, bylyPowtorki: 0, bezZmian: 0 };

  const jeden = () => {
    const wlasne = [];
    for (let i = 0; i < 1 + Math.floor(los() * 2); i++) {
      const n = z(KRAJE);
      if (![...wlasne.map((w) => w.nazwa), ...Object.keys(REGIONY)].some((x) => takie(x, n))) wlasne.push({ id: 'k' + i, typ: 'kraj', nazwa: n, kraj: '' });
    }
    for (let i = 0; i < Math.floor(los() * 6); i++) wlasne.push({ id: 'r' + i, typ: 'region', nazwa: z(REG), kraj: z([...KRAJE, '']) });
    if (los() < 0.4) wlasne.push({ id: 's0', typ: 'szczep', nazwa: 'Srebrnik', kraj: '' });
    const zapisy = Array.from({ length: Math.floor(los() * 7) }, (_, i) => ({
      id: ['wino-', 'chce-', 'butelka-'][i % 3] + i, nazwa: 'N' + i, zmieniono: 'dawno',
      ...(i === 5 ? {} : { kraj: z([...KRAJE, '']), region: z([...REG, '']), szczepy: los() < 0.5 ? [z(SZCZ)] : [] }),  // jeden jak butelka sprzed v2.4
    }));
    if (!wlasne.length) return null;
    const p = z(wlasne);
    return { wlasne, zapisy, p, nowa: z({ kraj: KRAJE, region: REG, szczep: SZCZ }[p.typ]) };
  };

  const sprawdz = ({ wlasne, zapisy, p, nowa }, poWlasne, poZapisy) => {
    const zle = (co) => bledy.push(`${co}: ${JSON.stringify({ wlasne, zapisy, p, nowa, poWlasne, poZapisy })}`);
    const bylo = new Map(wlasne.map((w) => [w.id, w]));
    const nietkniety = (w) => bylo.has(w.id) && ten(bylo.get(w.id), w);
    // Powtórka może zostać tylko tam, gdzie była i gdzie poprawka niczego nie zmieniła.
    for (const [a, b] of pary(poWlasne)) if (!nietkniety(a) || !nietkniety(b)) zle('powtórzony region');
    for (const w of poWlasne) if (w.typ === 'region' && w.kraj && gotowyRegion(w) && w.id === p.id && !takie(w.nazwa, p.nazwa)) zle('powtórzony gotowy region');
    if (new Set(poWlasne.map((w) => w.id)).size !== poWlasne.length || poWlasne.some((w) => !bylo.has(w.id))) zle('numery pozycji');

    const krajPo = (k) => (p.typ === 'kraj' && k && takie(k, p.nazwa) ? nowa : k);
    for (const w of wlasne) {
      const nazwaPo = w.id === p.id ? nowa : w.nazwa;
      const jest = poWlasne.find((x) => x.id === w.id);
      if (jest) {
        if (!takie(jest.nazwa, nazwaPo) || !takie(jest.kraj, krajPo(w.kraj))) zle('pozycja ma inną nazwę lub kraj');
        // Zmienia się tylko poprawiana pozycja, regiony jej kraju i region, z którym coś się połączyło.
        const ruszona = w.id === p.id || (p.typ === 'kraj' && w.kraj && takie(w.kraj, p.nazwa));
        const zostal = wlasne.some((x) => !poWlasne.some((y) => y.id === x.id) && x.typ === 'region' && takie(x.id === p.id ? nowa : x.nazwa, w.nazwa) && (takie(krajPo(x.kraj), w.kraj) || !x.kraj));
        if (!ruszona && !zostal && !ten(jest, w)) zle('zmieniona obca pozycja');
      } else {
        const zastepca = poWlasne.some((x) => x.typ === w.typ && takie(x.nazwa, nazwaPo) && (takie(x.kraj, krajPo(w.kraj)) || !w.kraj));
        const gotowy = w.typ === 'kraj' ? Object.keys(REGIONY).some((k) => takie(k, nazwaPo)) : w.typ === 'szczep' ? SZCZEPY.some((x) => takie(x, nazwaPo))
          : Object.entries(REGIONY).some(([k, r]) => (!w.kraj || takie(k, krajPo(w.kraj))) && r.some((n) => takie(n, nazwaPo)));
        if (!zastepca && !gotowy) zle('pozycja zniknęła bez następcy');
        if (w.typ === 'region') licznik.polaczoneRegiony++;
      }
    }
    if (poZapisy.length !== zapisy.length) zle('liczba zapisów');
    for (const w of zapisy) {
      const po = poZapisy.find((x) => x.id === w.id);
      const dotyczy = p.typ === 'kraj' ? takie(w.kraj, p.nazwa) && w.kraj : p.typ === 'region' ? takie(w.region, p.nazwa) && w.region : (w.szczepy || []).some((x) => takie(x, p.nazwa));
      if (!dotyczy) { licznik.bezZmian++; if (!ten(po, w)) zle('zmieniony obcy zapis'); continue; }
      const { zmieniono: a, ...x } = po;
      const { zmieniono: b, ...y } = w;
      if ((a === 'teraz') === ten(x, y) || (a !== 'teraz' && a !== b)) zle('data zmiany');
      if (p.typ === 'kraj') {
        const naLiscie = [...poWlasne.filter((v) => v.typ === 'kraj').map((v) => v.nazwa), ...Object.keys(REGIONY)];
        if (!takie(po.kraj, nowa) || !naLiscie.includes(po.kraj)) zle('kraj zapisu');
        if (!takie(po.region, w.region)) zle('region zapisu');
        // Region, który był na liście własnych, ma być na niej nadal, z tą samą pisownią co w zapisie.
        const mial = wlasne.some((v) => v.typ === 'region' && v.kraj && takie(v.kraj, w.kraj) && takie(v.nazwa, w.region));
        const wLiscie = [...poWlasne.filter((v) => v.typ === 'region' && v.kraj === po.kraj).map((v) => v.nazwa), ...(REGIONY[po.kraj] || [])];
        if (mial && !wLiscie.some((n) => takie(n, po.region))) zle('zapis bez swojego regionu na liście');
      }
      // Kraj uzupełniony z regionu ma tę samą pisownię co region na liście.
      if (p.typ === 'region' && !w.kraj && po.kraj && ![...poWlasne.filter((v) => v.typ === 'region').map((v) => v.kraj), ...Object.keys(REGIONY)].includes(po.kraj)) zle('pisownia uzupełnionego kraju');
      const reszta = ({ kraj, region, szczepy, zmieniono, ...r }) => r;
      if (!ten(reszta(po), reszta(w))) zle('zmienione inne pole zapisu');
    }
  };

  const zapiszWyniki = (d, zmiana) => {
    licznik.poprawki++;
    licznik[d.p.typ]++;
    if (pary(d.wlasne).length) licznik.bylyPowtorki++;
    return zmiana;
  };
  if (!zBaza) {
    for (let i = 0; i < ile && bledy.length < 3; i++) {
      const d = jeden();
      if (!d) continue;
      const przed = JSON.stringify([d.wlasne, d.zapisy]);
      const x = zapiszWyniki(d, policzPoprawke(d.wlasne, d.zapisy, d.p.id, d.nowa, 'teraz'));
      if (JSON.stringify([d.wlasne, d.zapisy]) !== przed) bledy.push('liczenie zmieniło dane wejściowe');
      if (!x) continue;
      if (x.wlasne.some((w) => x.usunWlasne.includes(w.id))) bledy.push('pozycja naraz zmieniana i usuwana: ' + przed);
      const nowe = new Map([...x.wlasne, ...x.zapisy].map((w) => [w.id, w]));
      const usun = new Set(x.usunWlasne);
      sprawdz(d, d.wlasne.filter((w) => !usun.has(w.id)).map((w) => nowe.get(w.id) || w), d.zapisy.map((w) => nowe.get(w.id) || w));
    }
    return { bledy, licznik };
  }
  // To samo przez prawdziwą bazę: czy wszystko trafia do właściwego magazynu.
  return (async () => {
    const db = await new Promise((ok) => { const o = indexedDB.open('winna-piwniczka'); o.onsuccess = () => ok(o.result); });
    const M = ['wina', 'chce', 'zdjecia', 'wlasne'];
    const doBazy = (w) => (w.id.startsWith('butelka-') ? ['zdjecia', { id: w.id, typ: 'image/jpeg', dane: new ArrayBuffer(0), butelka: w }] : [w.id.startsWith('chce-') ? 'chce' : 'wina', w]);
    for (let i = 0; i < ile && bledy.length < 3; i++) {
      const d = jeden();
      if (!d || d.nowa === d.p.nazwa) continue;
      await new Promise((ok, zle) => {
        const t = db.transaction(M, 'readwrite');
        M.forEach((m) => t.objectStore(m).clear());
        d.wlasne.forEach((w) => t.objectStore('wlasne').add(w));
        d.zapisy.forEach((w) => { const [m, r] = doBazy(w); t.objectStore(m).add(r); });
        t.oncomplete = ok;
        t.onerror = () => zle(t.error);
      });
      await Baza.zmienWlasne((l, w) => zapiszWyniki(d, policzPoprawke(l, w, d.p.id, d.nowa, 'teraz')));
      const [w, c, b] = [await Baza.wina(), await Baza.chce(), await Baza.butelki()];
      if ([[w, 'wino-'], [c, 'chce-'], [b, 'butelka-']].some(([r, poczatek]) => r.some((x) => !x.id.startsWith(poczatek)))) bledy.push('zapis w złym magazynie');
      sprawdz(d, await Baza.wlasne(), [...w, ...c, ...b]);
    }
    db.close();
    return { bledy, licznik };
  })();
}

test('60 000 losowych poprawek: bez nowych powtórzonych regionów i bez zmian w obcych zapisach', async ({ page }) => {
  await otworz(page);
  const { bledy, licznik } = await page.evaluate(sprawdzLosowe, { ile: 60_000, ziarno: 7, zBaza: false });
  expect(bledy).toEqual([]);
  // Losowanie naprawdę trafia w ważne przypadki.
  for (const [co, najmniej] of Object.entries({ kraj: 5000, region: 20000, szczep: 1000, polaczoneRegiony: 5000, bylyPowtorki: 2000, bezZmian: 50000 })) expect(licznik[co], co).toBeGreaterThan(najmniej);
});

test('300 losowych poprawek w prawdziwej bazie: wina, butelki i „Chcę spróbować” trafiają na swoje miejsce', async ({ page }) => {
  await otworz(page);
  const { bledy, licznik } = await page.evaluate(sprawdzLosowe, { ile: 400, ziarno: 11, zBaza: true });
  expect(bledy).toEqual([]);
  expect(licznik.poprawki).toBeGreaterThan(300);
  expect(licznik.polaczoneRegiony).toBeGreaterThan(20);
});
