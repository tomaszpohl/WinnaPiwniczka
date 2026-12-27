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

// Google dokleja do kopiowanego tekstu źródła i linki. Adresy są zmyślone.
const ZRODLA = ' [[1](https://www.sklep-przyklad.pl/srebrna-sowa), [2](https://przyklad.org/wiki/Wino_(napoj)), [3](https://przyklad.pl/oferta,id77.html)]';
const ZLINKIEM = 'Srebrna Sowa z [Winnicy Pod Lasem](https://www.google.com/url?sa=i&url=https://www.przyklad.pl/en/&ved=2ab_c&opi=1) to polskie, białe wino półwytrawne z Dolnego Śląska (Wzgórza Zmyślone), które zazwyczaj kosztuje około 41–58 zł za butelkę 0,75 l (12% alk.).';
const SZCZEPY_SOWY = '* Szczepy: kupaż chardonnay, bronner i muscaris';
const WYNIK_SOWY = {
  pewne: { Kraj: 'Polska', Region: 'Dolny Śląsk', Kolor: 'białe', Rodzaj: 'półwytrawne' },
  niepewne: { Nazwa: 'Srebrna Sowa z Winnicy Pod Lasem', Szczep: ['Chardonnay', 'Bronner', 'Muscaris'], Profil: 'lekkie, kwiatowe nuty.' },
};

test.describe('linki i cena w opisie', () => {
  test('opis z linkami i ceną daje pewne dane, a w nazwie i profilu nie ma adresów', async ({ page }) => {
    await wklej(page, `${ZLINKIEM}${ZRODLA}\nPodstawowe informacje\n\n${SZCZEPY_SOWY}\n* Profil: lekkie, kwiatowe nuty.${ZRODLA}`);
    expect(await rozpoznane(page)).toEqual(WYNIK_SOWY);
  });

  test('bez linków wynik jest ten sam', async ({ page }) => {
    const zdanie = ZLINKIEM.replace(/\[(.+?)\]\(\S+\)/, '$1');
    expect(zdanie).not.toContain('http');
    await wklej(page, `${zdanie}\nPodstawowe informacje\n\n${SZCZEPY_SOWY}\n* Profil: lekkie, kwiatowe nuty.`);
    expect(await rozpoznane(page)).toEqual(WYNIK_SOWY);
  });

  for (const [nazwa, oferta] of [
    ['z ceną', 'Srebrna Sowa białe wino półwytrawne Polska 49,99 zł'],
    ['będący linkiem', '[Srebrna Sowa białe wino półwytrawne Polska](https://przyklad.pl/oferta)'],
    ['ze sklepem w pełnym zdaniu', 'Srebrna Sowa to polskie białe wino półwytrawne za 49 zł, sklep Pod Zegarem'],
  ]) {
    test(`tytuł oferty ${nazwa} jest nadal niepewny`, async ({ page }) => {
      await wklej(page, oferta);
      const { pewne, niepewne } = await rozpoznane(page);
      expect(pewne).toEqual({});
      expect(niepewne).toMatchObject({ Kraj: 'Polska', Kolor: 'białe', Rodzaj: 'półwytrawne' });
    });
  }
});

test.describe('„Tinta Amarela” to Trincadeira', () => {
  const OBIE = 'Trincadeira (w Douro, Dão i Alentejo znana też jako Tinta Amarela) to ciemny szczep z Portugalii, z którego powstaje czerwone wino.';

  const dodajWlasna = async (page) => {
    await rozwin(page);
    await page.click('.otworz[data-lista="szczep"]');
    await page.fill('#szukaj', 'Tinta Amarela');
    await page.click('#dodaj-wlasna');
    await page.locator('#pozycje .pozycja').filter({ hasText: 'Tinta Amarela' }).click();  // odznacza, pozycja zostaje na liście
    await page.click('#gotowe');
  };

  test('sama druga nazwa', async ({ page }) => {
    await wklej(page, 'To Modra Łódka – portugalskie czerwone wino wytrawne ze szczepu tinta amarela.');
    expect((await rozpoznane(page)).pewne.Szczep).toEqual(['Trincadeira']);
  });

  test('obie nazwy: szczep raz, a miejsce drugiej nazwy nie jest regionem wina', async ({ page }) => {
    await wklej(page, OBIE);
    const { pewne, niepewne } = await rozpoznane(page);
    expect(pewne).toEqual({ Kraj: 'Portugalia', Szczep: ['Trincadeira'], Kolor: 'czerwone' });
    expect(niepewne).not.toHaveProperty('Region');
    await expect(braki(page)).toContainText('Nie rozpoznano: region');
  });

  test('region wina z dalszej części opisu jest nadal podany', async ({ page }) => {
    await wklej(page, `${OBIE}\n* Pochodzenie: region Tejo.`);
    expect((await rozpoznane(page)).niepewne.Region).toBe('Tejo');
  });

  for (const zdanie of [
    'To Modra Łódka – czerwone wino z Douro, ze szczepu trincadeira znanego też jako tinta amarela.',
    'Modra Łódka to czerwone wino ze szczepu trincadeira, powstaje w Douro.',
  ]) {
    test(`prawdziwy region zostaje: ${zdanie.slice(-30)}`, async ({ page }) => {
      await wklej(page, zdanie);
      expect((await rozpoznane(page)).pewne).toMatchObject({ Region: 'Douro', Szczep: ['Trincadeira'] });
    });
  }

  for (const [nazwa, opis] of [
    ['obie nazwy', OBIE], ['tylko „Trincadeira”', 'To Modra Łódka – portugalskie czerwone wino ze szczepu trincadeira.'],
    ['tylko „Tinta Amarela”', 'To Modra Łódka – portugalskie czerwone wino ze szczepu tinta amarela.'],
  ]) {
    test(`własna pozycja „Tinta Amarela” ma pierwszeństwo: ${nazwa}`, async ({ page }) => {
      await dodajWlasna(page);
      await wklej(page, opis);
      expect((await rozpoznane(page)).pewne.Szczep).toEqual(['Tinta Amarela']);
    });
  }

  test('na gotowej liście szczepów jej nie ma', async ({ page }) => {
    await rozwin(page);
    await page.click('.otworz[data-lista="szczep"]');
    await page.fill('#szukaj', 'Tinta');
    await expect(page.locator('#pozycje .pozycja')).toHaveCount(0);
  });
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

test.describe('nazwa z opisu szczepu i ze skrótem „St.” (Ogólne 44)', () => {
  const nazwa = (strona, opis) => strona.evaluate((t) => { const { nazwa: n } = Opis.rozpoznaj(t); return n && n.wartosc; }, opis);

  // Układ zdań jak w prawdziwych opisach, treść zmyślona.
  const SZCZEPY_BEZ_NAZWY = {
    'spoza listy, „to rzadka, czerwona odmiana”': 'Zmyślak Karmazynowy to rzadka, czerwona odmiana winorośli typu testowego (z barwnym miąższem, a nie tylko skórką), wyhodowana w 1901 roku we Włoszech przez Jana Zmyślonego ze skrzyżowania Zmyślak Mały i Merlot. Daje wina o ciemnej barwie. [[1](https://przyklad.pl/a)]\nStyl wina i smak\n\n* Aromaty: czarna wiśnia, jeżyna.',
    '„to jeden z najważniejszych … szczepów”': 'Trincadeira (w dolinie Douro znana też jako tinta amarela) to jeden z najbardziej zmyślonych czerwonych szczepów winorośli testowej (Vitis testowa) pochodzących z Portugalii. [[1](https://przyklad.pl/b)]\n* Zastosowanie: przede wszystkim wina czerwone wytrawne.',
    'przecinek w nawiasie': 'Trincadeira (w Douro, Dão znana jako Tinta Amarela) to czerwona odmiana winorośli z Portugalii.',
    '„jest białą odmianą”': 'Riesling jest białą odmianą winorośli, z której powstają wina wytrawne.',
    '„pochodzący z …”': 'Merlot (dawniej Merlau, Bigney) to popularny, pochodzący z Francji szczep winorośli na wina czerwone.',
    'druga nazwa po przecinku': 'Tinta Amarela, znana też jako Trincadeira, to szczep dający czerwone wino.',
  };
  for (const [uklad, opis] of Object.entries(SZCZEPY_BEZ_NAZWY)) {
    test(`opis szczepu bez nazwy: ${uklad}`, async ({ page }) => { expect(await nazwa(page, opis)).toBeNull(); });
  }

  const WINA_Z_NAZWA = {
    'Riesling Srebrna Sowa': 'Riesling Srebrna Sowa to białe wino ze szczepu Riesling.',
    'Srebrna Sowa Trincadeira': 'Srebrna Sowa Trincadeira to portugalskie czerwone wino z odmiany Trincadeira.',
    'Modra Łódka': 'Modra Łódka to kupaż szczepów Merlot i Syrah, czerwone wino z Francji.',
    'Szary Zając': 'Szary Zając to półwytrawny riesling, szczep popularny w Niemczech. To białe wino.',
    'Srebrna Sowa': 'To Srebrna Sowa, czerwone wino ze szczepu Merlot.',
    'Srebrna Sowa Muscaris': 'Na zdjęciu znajduje się polskie białe wino [Srebrna Sowa Muscaris](https://przyklad.pl/c) z rocznika 2019, wyprodukowane przez Winnicę Zmyśloną.\n* Szczep i styl. Jednoszczepowe wino ze szczepu Muscaris (krzyżówka odmian Solaris i Muskat).',
    'Riesling Feinherb Zmyślater St. Marcin Mosel': 'Na zdjęciu widać Riesling Feinherb Zmyślater St. Marcin Mosel – białe, półwytrawne wino z niemieckiego regionu Mozeli, znane w Polsce m.in. z oferty sklepu (Winnica Testowa).\nWinnica Testowa +2',
  };
  for (const [oczekiwana, opis] of Object.entries(WINA_Z_NAZWA)) {
    test(`opis wina z nazwą: ${oczekiwana}`, async ({ page }) => { expect(await nazwa(page, opis)).toBe(oczekiwana); });
  }

  test('„Wklej opis” ze szczepem: w oknie nie ma nazwy, a reszta danych jest', async ({ page }) => {
    await wklej(page, SZCZEPY_BEZ_NAZWY['przecinek w nawiasie']);
    const dane = await rozpoznane(page);
    expect({ ...dane.pewne, ...dane.niepewne }).toMatchObject({ Kraj: 'Portugalia', Szczep: ['Trincadeira'], Kolor: 'czerwone' });
    expect({ ...dane.pewne, ...dane.niepewne }).not.toHaveProperty('Nazwa');
  });

  test('szczep w nazwie ze „St.” jest nadal pewny', async ({ page }) => {
    await wklej(page, WINA_Z_NAZWA['Riesling Feinherb Zmyślater St. Marcin Mosel']);
    expect((await rozpoznane(page)).pewne).toMatchObject({ Kraj: 'Niemcy', Region: 'Mozela', Szczep: ['Riesling'], Kolor: 'białe', Rodzaj: 'półwytrawne' });
  });
});
