// „Wklej opis” (specyfikacja, punkt 4). Opisy są zmyślone, ale mają układ prawdziwych.
// Schowek jest podstawiony: prawdziwy schowek telefonu sprawdza właściciel.
'use strict';
const { test, expect, otworz, wina, wino, etykieta, dodajZdjecie, wybierzZListy, wypelnij, noweWino, rozwin } = require('./pomoc');

// null oznacza brak zgody na schowek.
async function schowek(strona, tekst) {
  await strona.evaluate((t) => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { readText: async () => { if (t === null) throw new DOMException('brak zgody', 'NotAllowedError'); return t; } },
    });
  }, tekst);
}

async function wklej(strona, tekst) {
  await schowek(strona, tekst);
  await strona.click('#wklej-opis');
  await expect(strona.locator('#okno-opisu')).toBeVisible();
}

// Zawartość okna: pewne = zaznaczone, niepewne = odznaczone z plakietką. Szczepów może być kilka.
async function rozpoznane(strona) {
  const wiersze = await strona.locator('#opis-lista .propozycja').evaluateAll((lista) => lista.map((w) => ({
    pole: w.querySelector('.propozycja-gora').firstChild.textContent,
    wartosc: w.querySelector('.propozycja-pole') ? w.querySelector('.propozycja-pole').value : w.querySelector('.propozycja-wartosc').textContent,
    zaznaczone: w.querySelector('input[type="checkbox"]').checked,
    niepewne: Boolean(w.querySelector('.plakietka')),
  })));
  const wynik = { pewne: {}, niepewne: {} };
  for (const w of wiersze) {
    expect(w.zaznaczone, `${w.pole}: niepewne dane mają być odznaczone`).toBe(!w.niepewne);
    const cel = wynik[w.niepewne ? 'niepewne' : 'pewne'];
    if (w.pole === 'Szczep') (cel.Szczep ||= []).push(w.wartosc);
    else cel[w.pole] = w.wartosc;
  }
  return wynik;
}

const wiersz = (strona, pole) => strona.locator('#opis-lista .propozycja').filter({ has: strona.locator('.propozycja-gora', { hasText: pole }) });
const braki = (strona) => strona.locator('#opis-braki');

const SOWA = 'To Srebrna Sowa (Nokturn) z Winnicy Pod Lasem – polskie, białe wino półwytrawne z Dolnego Śląska.';
const LODKA = 'To portugalskie czerwone wino półsłodkie Modra Łódka (Vinho Regional Tejo – Red Medium Sweet).';
const LAMPION = 'Na zdjęciu widać Zielony Lampion White Semi Dry – gruzińskie białe wino półwytrawne, zazwyczaj kojarzone z regionem Kachetii.';
const ZAJAC = 'Na zdjęciu widać butelkę niemieckiego wina Szary Zając Riesling (Qualitätswein) z regionu Palatynatu (Pfalz).';

test.beforeEach(async ({ page }) => {
  await otworz(page);
  await noweWino(page);
  await dodajZdjecie(page, await etykieta(page));
});

test.describe('układy opisów', () => {
  const przypadki = [
    ['„To [nazwa] z…”', SOWA, {
      pewne: { Kraj: 'Polska', Region: 'Dolny Śląsk', Kolor: 'białe', Rodzaj: 'półwytrawne' }, niepewne: { Nazwa: 'Srebrna Sowa' },
    }, 'Nie rozpoznano: szczep. Sprawdź na etykiecie i wpisz ręcznie.'],
    ['„To … wino [nazwa] (…)”', LODKA, {
      pewne: { Kraj: 'Portugalia', Region: 'Tejo', Kolor: 'czerwone', Rodzaj: 'półsłodkie' }, niepewne: { Nazwa: 'Modra Łódka' },
    }, 'Nie rozpoznano: szczep. Sprawdź na etykiecie i wpisz ręcznie.'],
    ['„Na zdjęciu widać [nazwa] – …”', LAMPION, {
      pewne: { Kraj: 'Gruzja', Kolor: 'białe', Rodzaj: 'półwytrawne' }, niepewne: { Nazwa: 'Zielony Lampion White Semi Dry', Region: 'Kachetia' },
    }, 'Nie rozpoznano: szczep. Sprawdź na etykiecie i wpisz ręcznie.'],
    ['„Na zdjęciu widać butelkę … wina [nazwa] …”', ZAJAC, {
      pewne: { Kraj: 'Niemcy', Region: 'Palatynat', Szczep: ['Riesling'] }, niepewne: { Nazwa: 'Szary Zając Riesling' },
    }, 'Nie rozpoznano: kolor, rodzaj. Sprawdź na etykiecie i wpisz ręcznie.'],
  ];
  for (const [nazwa, opis, wynik, brak] of przypadki) {
    test(nazwa, async ({ page }) => {
      await wklej(page, opis);
      await expect(page.locator('#tytul-opisu')).toHaveText('Rozpoznane dane');
      expect(await rozpoznane(page)).toEqual(wynik);
      await expect(braki(page)).toHaveText(brak);
    });
  }

  test('cały opis z ofertami i listą szczegółów', async ({ page }) => {
    await wklej(page, [
      LAMPION, 'Sklep Internetowy', 'Wino białe Półwytrawne Gruzja, 5903000000019 • Cena • Opinie ...', '', 'Co warto o nim wiedzieć', '',
      '• Styl: białe, półwytrawne (w polskich ofertach najczęściej około 11% alkoholu, 0,75 l).',
      '• Szczepy: kupaż m.in. chardonnay, bronnera i muscaris (w zależności od partii).',
      '• Profil: jasna barwa oraz lekkie, owocowe nuty.',
      '• Podanie: najlepiej schłodzone do ok. 10–12°C.',
    ].join('\n'));
    expect(await rozpoznane(page)).toEqual({
      pewne: { Kraj: 'Gruzja', Kolor: 'białe', Rodzaj: 'półwytrawne' },
      niepewne: { Nazwa: 'Zielony Lampion White Semi Dry', Region: 'Kachetia', Szczep: ['Chardonnay', 'Bronner', 'Muscaris'], Profil: 'jasna barwa oraz lekkie, owocowe nuty.' },
    });
    await expect(braki(page)).toBeHidden();
  });
});

test.describe('pułapki', () => {
  test('„w polskich ofertach” nie oznacza kraju Polska', async ({ page }) => {
    await wklej(page, 'To czerwone wino Modra Łódka. W polskich ofertach zwykle po 40 zł.');
    const { pewne, niepewne } = await rozpoznane(page);
    expect({ ...pewne, ...niepewne }).not.toHaveProperty('Kraj');
    await expect(braki(page)).toContainText('Nie rozpoznano: kraj, region');
  });

  test('długi numer oferty nie jest rocznikiem', async ({ page }) => {
    await wklej(page, SOWA + '\nWino białe, 5902021471133 • Cena • Opinie\nOferta nr 2021 778');
    const { pewne, niepewne } = await rozpoznane(page);
    expect({ ...pewne, ...niepewne }).not.toHaveProperty('Rocznik');
  });

  test('prawdziwy rocznik jest rozpoznany', async ({ page }) => {
    await wklej(page, 'To Srebrna Sowa – polskie białe wino wytrawne, rocznik 2021.');
    expect((await rozpoznane(page)).pewne).toMatchObject({ Rocznik: '2021', Rodzaj: 'wytrawne' });
  });

  for (const zapis of ['pół-wytrawne', 'pół wytrawne', 'półwytrawne']) {
    test(`„${zapis}” to półwytrawne, nie wytrawne`, async ({ page }) => {
      await wklej(page, `To Srebrna Sowa – polskie białe wino ${zapis} z Dolnego Śląska.`);
      expect((await rozpoznane(page)).pewne.Rodzaj).toBe('półwytrawne');
    });
  }

  test('„wytrawne sery” w linijce „Profil:” to nie rodzaj wina', async ({ page }) => {
    await wklej(page, `${ZAJAC}\n• Profil: rześkie, pasują do niego wytrawne sery i słodkie owoce.`);
    const { pewne, niepewne } = await rozpoznane(page);
    expect({ ...pewne, ...niepewne }).not.toHaveProperty('Rodzaj');
    expect(niepewne.Profil).toBe('rześkie, pasują do niego wytrawne sery i słodkie owoce.');
    await expect(braki(page)).toContainText('rodzaj');
  });

  test('rodzaj z linijki „Profil:” jest niepewny', async ({ page }) => {
    await wklej(page, `${ZAJAC}\n• Profil: nuty jabłka i cytrusów, zwykle w półwytrawnym, rześkim wydaniu.`);
    expect((await rozpoznane(page)).niepewne.Rodzaj).toBe('półwytrawne');
  });

  test('inny region w tytule oferty nie zmienia regionu z opisu', async ({ page }) => {
    await wklej(page, `${ZAJAC}\nSzary Zając Riesling Rheinhessen Białe Półwytrawne | Sklep internetowy`);
    expect((await rozpoznane(page)).pewne).toMatchObject({ Region: 'Palatynat', Kraj: 'Niemcy' });
  });

  test('odmiana i inne nazwy prowadzą do pozycji z listy', async ({ page }) => {
    await wklej(page, 'To wino Modra Łódka z Hiszpanii, ze szczepów tinta roriz i shiraz.');
    expect((await rozpoznane(page)).pewne).toEqual({ Kraj: 'Hiszpania', Szczep: ['Tempranillo', 'Syrah'] });
  });

  test('kod HTML w opisie zostaje zwykłym tekstem', async ({ page }) => {
    await wklej(page, `${SOWA}\n• Profil: <img src=x onerror="document.title='atak'"> kwiatowe`);
    await expect(page.locator('#okno-opisu img')).toHaveCount(0);
    await expect(page).toHaveTitle('Winna piwniczka');
  });

  for (const [nazwa, tekst] of [['przepis', 'Lista zakupów: chleb, masło i dwa jabłka z Polski.'], ['pusty schowek', '']]) {
    test(`tekst nie o winie (${nazwa}) nic nie zmienia`, async ({ page }) => {
      await page.fill('#nazwa', 'Moja nazwa');
      await wklej(page, tekst);
      await expect(page.locator('#tytul-opisu')).toHaveText('Nie rozpoznano danych');
      await expect(page.locator('#opis-nic-tekst')).toContainText('W tekście nie ma danych wina. Formularz się nie zmienił.');
      await page.click('#opis-wroc');
      await expect(page.locator('#okno-opisu')).toBeHidden();
      await expect(page.locator('#nazwa')).toHaveValue('Moja nazwa');
      await rozwin(page);
      await expect(page.locator('#t-kraj')).toHaveText('Wybierz');
    });
  }
});

test.describe('okno i formularz', () => {
  test('przyciski pojawiają się dopiero po dodaniu zdjęcia', async ({ page }) => {
    await expect(page.locator('#z-opisu')).toBeVisible();
    await page.click('#anuluj');
    await page.click('#odrzuc-tak');
    await noweWino(page);
    await expect(page.locator('#z-opisu')).toBeHidden();
  });

  test('„Uzupełnij” wpisuje tylko zaznaczone dane i przypomina o roczniku', async ({ page }) => {
    await wklej(page, LAMPION);
    await page.click('#opis-uzupelnij');
    await expect(page.locator('#okno-opisu')).toBeHidden();
    await expect(page.locator('#t-kraj')).toHaveText('Gruzja');
    await expect(page.locator('#nazwa')).toHaveValue('');
    await expect(page.locator('#t-region')).toHaveText('Wybierz');
    await expect(page.locator('#rocznik-sprawdz')).toBeVisible();
    await page.fill('#rocznik', '2022');
    await expect(page.locator('#rocznik-sprawdz')).toBeHidden();
  });

  test('niepewne dane można zaznaczyć i poprawić, a potem zapisać wpis', async ({ page }) => {
    await wklej(page, LAMPION);
    await wiersz(page, 'Nazwa').locator('.propozycja-pole').fill('Zielony Lampion');
    await wiersz(page, 'Nazwa').locator('input[type="checkbox"]').check();
    await wiersz(page, 'Region').locator('input[type="checkbox"]').check();
    await wiersz(page, 'Kolor').locator('input[type="checkbox"]').uncheck();
    await wiersz(page, 'Rodzaj').getByRole('button', { name: /^Zmień/ }).click();
    await wiersz(page, 'Rodzaj').locator('.wybor', { hasText: /^wytrawne$/ }).click();
    await page.click('#opis-uzupelnij');
    await wypelnij(page, { ocena: 4 });
    await page.click('#zapisz');
    await expect(page.locator('#ekran-lista')).toBeVisible();
    expect(await wino(page, 'Zielony Lampion')).toMatchObject({ kraj: 'Gruzja', region: 'Kachetia', rodzaj: 'wytrawne', kolor: '', rocznik: '' });
  });

  test('wypełnione pola zostają bez zmian', async ({ page }) => {
    await wypelnij(page, { nazwa: 'Moja nazwa', kolor: 'różowe', szczepy: ['Merlot'] });
    await wklej(page, SOWA + ' Szczep: riesling.');
    await expect(page.locator('#opis-zajete')).toHaveText('Bez zmian, bo już wpisane: nazwa, szczep, kolor.');
    expect(await rozpoznane(page)).toEqual({ pewne: { Kraj: 'Polska', Region: 'Dolny Śląsk', Rodzaj: 'półwytrawne' }, niepewne: {} });
    await page.click('#opis-uzupelnij');
    await expect(page.locator('#nazwa')).toHaveValue('Moja nazwa');
    await expect(page.locator('#t-szczep')).toHaveText('Merlot');
    await expect(page.locator('#kolor .wybor[aria-pressed="true"]')).toHaveText('różowe');
  });

  test('region z innego kraju niż wybrany jest pominięty', async ({ page }) => {
    await wybierzZListy(page, 'kraj', 'Niemcy');
    await wklej(page, LODKA);
    await expect(page.locator('#opis-pominiety')).toHaveText('Pominięto region: Tejo (Portugalia). Wybrany kraj to Niemcy.');
    await page.click('#opis-uzupelnij');
    await expect(page.locator('#t-kraj')).toHaveText('Niemcy');
    await expect(page.locator('#t-region')).toHaveText('Wybierz');
  });

  test('po zmianie kraju w oknie region znika, a po powrocie wraca', async ({ page }) => {
    await wklej(page, LODKA);
    const zmienKraj = async (kraj) => {
      await wiersz(page, 'Kraj').getByRole('button', { name: /^Zmień/ }).click();
      await page.fill('#szukaj', kraj);
      await page.locator('#pozycje .pozycja').click();
      await expect(page.locator('#okno-opisu')).toBeVisible();
    };
    await zmienKraj('Hiszpania');
    await expect(page.locator('#opis-pominiety')).toHaveText('Pominięto region: Tejo (Portugalia). Wybrany kraj to Hiszpania.');
    await expect(wiersz(page, 'Region')).toHaveCount(0);
    await zmienKraj('Portugalia');
    await expect(page.locator('#opis-pominiety')).toBeHidden();
    await expect(wiersz(page, 'Region')).toContainText('Tejo');
  });

  test('bez dostępu do schowka można wkleić ręcznie', async ({ page }) => {
    await wklej(page, null);
    await expect(page.locator('#tytul-opisu')).toHaveText('Wklej opis');
    await page.fill('#opis-tekst', SOWA);
    await page.click('#opis-rozpoznaj');
    expect((await rozpoznane(page)).pewne.Kraj).toBe('Polska');
  });

  test('„Zamknij” i „wstecz” zamykają okno bez zmian w formularzu', async ({ page }) => {
    for (const zamknij of [() => page.click('#opis-zamknij'), () => page.goBack()]) {
      await wklej(page, SOWA);
      await zamknij();
      await expect(page.locator('#okno-opisu')).toBeHidden();
      await expect(page.locator('#ekran-form')).toBeVisible();
      await expect(page.locator('#nazwa')).toHaveValue('');
      await expect(page.locator('#t-kraj')).toHaveText('Wybierz');
    }
    expect(await wina(page)).toEqual([]);
  });

  test('własna pozycja właściciela jest rozpoznawana i się nie dubluje', async ({ page }) => {
    await rozwin(page);
    await page.click('.otworz[data-lista="szczep"]');
    await page.fill('#szukaj', 'Zmyślak');
    await page.click('#dodaj-wlasna');
    await page.locator('#pozycje .pozycja').filter({ hasText: 'Zmyślak' }).click();  // odznacza, pozycja zostaje na liście
    await page.click('#gotowe');
    await wklej(page, 'To Srebrna Sowa – polskie białe wino ze szczepu zmyślak.');
    expect((await rozpoznane(page)).pewne.Szczep).toEqual(['Zmyślak']);
  });
});
