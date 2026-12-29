// Zdjęcie na cały ekran (Ogólne 50).
'use strict';
const {
  test, expect, otworz, etykieta, widacObraz, dodajWino, dodajDoSprobowania, otworzWpis, stanBazy,
} = require('./pomoc');

const okno = (page) => page.locator('#okno-zdjecia');
const duze = (page) => page.locator('#zdjecie-duze');
const powieksz = (page, nazwa) => page.getByRole('button', { name: 'Pokaż zdjęcie na cały ekran: ' + nazwa, exact: true });
const skala = (page) => duze(page).evaluate((i) => new DOMMatrix(getComputedStyle(i).transform).a);
const skalaStrony = (page) => page.evaluate(() => visualViewport.scale);

// Prawdziwe dotknięcia dwoma palcami, więc przeglądarka może też powiększyć stronę.
async function rozsun(page, od, doIlu, [x, y] = [195, 400]) {
  const cdp = await page.context().newCDPSession(page);
  const punkty = (d) => [{ x: x - d, y, id: 0 }, { x: x + d, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: punkty(od) });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: punkty(od + (doIlu - od) * i / 8) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(100);
}

test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => { await otworz(page); });

test('ze Szczegółów: duże zdjęcie, nazwa, „Zamknij” i „wstecz” wracają do Szczegółów', async ({ page }) => {
  await dodajWino(page, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(page, '#7a2036', 1500, 2000) });
  await otworzWpis(page, 'Srebrna Sowa');
  for (const zamknij of [() => page.click('#zdjecie-zamknij'), () => page.goBack()]) {
    await page.click('#s-powieksz');
    await widacObraz(duze(page));
    await expect(page.locator('#zdjecie-nazwa')).toHaveText('Srebrna Sowa');
    expect(await duze(page).evaluate((i) => [i.naturalWidth, i.naturalHeight])).toEqual([1200, 1600]);
    await zamknij();
    await expect(okno(page)).toBeHidden();
    await expect(page.locator('#ekran-szczegoly')).toBeVisible();
    await expect.poll(() => page.evaluate(() => history.state.e)).toBe('szczegoly');
  }
  await page.goForward();  // „naprzód” nie otwiera zdjęcia
  await expect(okno(page)).toBeHidden();
  await page.click('#s-do-listy');
  await expect(page.locator('#ekran-lista')).toBeVisible();
});

test('z listy „Chcę spróbować”: duże zdjęcie, a lista zostaje w tym samym miejscu', async ({ page }) => {
  for (let i = 1; i <= 8; i++) {
    await page.clock.setFixedTime(new Date(Date.UTC(2026, 11, 26, i)));
    await dodajDoSprobowania(page, `Pozycja ${i}`, '', await etykieta(page, '#23395b', 900, 1200));
  }
  const miejsce = () => page.locator('#widok-chce').evaluate((e) => e.scrollTop);
  await powieksz(page, 'Pozycja 2').scrollIntoViewIfNeeded();
  const przed = await miejsce();
  expect(przed).toBeGreaterThan(300);
  for (const zamknij of [() => page.click('#zdjecie-zamknij'), () => page.goBack()]) {
    await powieksz(page, 'Pozycja 2').click();
    await widacObraz(duze(page));
    expect(await duze(page).evaluate((i) => i.naturalWidth)).toBe(900);
    await zamknij();
    await expect(okno(page)).toBeHidden();
    await expect(page.locator('#widok-chce')).toBeVisible();
    expect(await miejsce()).toBe(przed);
    await expect.poll(() => page.evaluate(() => history.state.e)).toBe('lista');
  }
});

test('bez dużego zdjęcia widać miniaturę, a bez żadnego nie ma czego otwierać', async ({ page }) => {
  await dodajWino(page, { nazwa: 'Srebrna Sowa', zdjecie: await etykieta(page, '#7a2036', 1500, 2000) });
  await dodajWino(page, { nazwa: 'Zielony Lampion' });
  await dodajDoSprobowania(page, 'Szary Zając', '', await etykieta(page, '#7a2036', 1500, 2000));
  await dodajDoSprobowania(page, 'Modra Łódka');
  await page.evaluate(() => new Promise((dobrze) => {
    const p = indexedDB.open('winna-piwniczka');
    p.onsuccess = () => { const t = p.result.transaction('zdjecia', 'readwrite'); t.objectStore('zdjecia').clear(); t.oncomplete = () => { p.result.close(); dobrze(); }; };
  }));
  expect((await stanBazy(page)).magazyny.zdjecia).toEqual([]);
  await expect(powieksz(page, 'Modra Łódka')).toHaveCount(0);
  await powieksz(page, 'Szary Zając').click();
  await widacObraz(duze(page));
  expect(await duze(page).evaluate((i) => i.naturalWidth)).toBe(312);
  await page.goBack();
  await page.click('#z-wina');
  await otworzWpis(page, 'Srebrna Sowa');
  await page.click('#s-powieksz');
  await widacObraz(duze(page));
  expect(await duze(page).evaluate((i) => i.naturalWidth)).toBe(180);
  await page.goBack();
  await page.click('#s-do-listy');
  await otworzWpis(page, 'Zielony Lampion');
  await expect(page.locator('#s-powieksz')).toBeHidden();
});

test('dwa palce powiększają zdjęcie, a nie aplikację; następne otwarcie zaczyna od całego zdjęcia', async ({ page }) => {
  await dodajDoSprobowania(page, 'Szary Zając', '', await etykieta(page, '#7a2036', 1500, 2000));
  await powieksz(page, 'Szary Zając').click();
  await widacObraz(duze(page));
  expect(await skala(page)).toBe(1);
  await rozsun(page, 30, 90);
  expect(await skala(page)).toBeCloseTo(3, 1);
  expect(await skalaStrony(page)).toBe(1);
  // Najwięcej 6 razy, najmniej całe zdjęcie.
  await rozsun(page, 10, 180);
  expect(await skala(page)).toBe(6);
  await rozsun(page, 180, 10);
  expect(await skala(page)).toBe(1);
  await rozsun(page, 30, 90);
  // Dwa palce poza zdjęciem, na dole ekranu, też nie powiększają strony.
  await rozsun(page, 30, 90, [195, 740]);
  expect(await skalaStrony(page)).toBe(1);
  await page.goBack();
  await expect(okno(page)).toBeHidden();
  expect(await skalaStrony(page)).toBe(1);
  await powieksz(page, 'Szary Zając').click();
  expect(await skala(page)).toBe(1);
});

test('powiększone zdjęcie przesuwa się jednym palcem, ale nie ucieka z ekranu', async ({ page }) => {
  await dodajDoSprobowania(page, 'Szary Zając', '', await etykieta(page, '#7a2036', 1500, 2000));
  await powieksz(page, 'Szary Zając').click();
  await widacObraz(duze(page));
  await rozsun(page, 30, 90);
  const cdp = await page.context().newCDPSession(page);
  const przesun = async (dx) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 400 }] });
    for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195 + dx * i / 5, y: 400 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const brzegi = () => duze(page).evaluate((i) => { const r = i.getBoundingClientRect(); return [r.left, r.right]; });
  const [lewy] = await brzegi();
  await przesun(100);
  expect((await brzegi())[0]).toBeCloseTo(lewy + 100, 0);
  for (let i = 0; i < 6; i++) await przesun(180);
  expect((await brzegi())[0]).toBeCloseTo(0, 0);
  for (let i = 0; i < 8; i++) await przesun(-180);
  expect((await brzegi())[1]).toBeCloseTo(390, 0);
});

test('całe zdjęcie, długa nazwa i „Zamknij” mieszczą się na 390 i 360 px', async ({ page }) => {
  const nazwa = 'Winnica Stary Dąb Rezerwa Rodzinna Wybór Gospodarza 2019';
  await dodajDoSprobowania(page, nazwa, '', await etykieta(page, '#7a2036', 1500, 2000));
  await powieksz(page, nazwa).click();
  await widacObraz(duze(page));
  for (const [width, height] of [[390, 844], [360, 640]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('#zdjecie-nazwa')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#zdjecie-zamknij')).toBeInViewport({ ratio: 1 });
    await expect(duze(page)).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});
