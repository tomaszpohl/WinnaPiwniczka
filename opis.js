// „Wklej opis”: rozpoznaje dane wina w tekście skopiowanym z Google.
// Działa na telefonie, bez internetu. Tekst jest tylko czytany, nigdy nie trafia na stronę jako HTML.
'use strict';

const Opis = (() => {
  // Końcówki przymiotników: polski, polska, polskie, polskiego…
  const PRZYM = '(?:i|a|e|ie|iego|iej|im|imi|ich|iemu)';
  // Końcówki rzeczowników, także obcych: bronnera, rieslingiem, merlota…
  const RZECZ = '(?:a|u|y|e|i|o|em|iem|om|ow|owi|ie|ami|ach|ej|iej|ego|iego|ym|im)';

  // Wzory: słowa bez polskich znaków, małymi literami. Spacja oddziela kolejne słowa.
  // „sk~” na końcu oznacza przymiotnik z dowolną końcówką.
  const KRAJE = {
    'Polska': ['polsk~', 'polsce'],
    'Francja': ['francj[aieo]', 'francusk~'],
    'Włochy': ['wloch(?:y|ow|om|ami)?', 'wloszech', 'wlosk~', 'itali[aie]'],
    'Hiszpania': ['hiszpani[aieo]', 'hiszpansk~'],
    'Portugalia': ['portugali[aieo]', 'portugalsk~'],
    'Niemcy': ['niemc(?:y|om|ami)', 'niemiec', 'niemczech', 'niemieck~'],
    'Austria': ['austri[aieo]', 'austriack~'],
    'Węgry': ['wegr(?:y|om|ami)', 'wegier', 'wegrzech', 'wegiersk~'],
    'Gruzja': ['gruzj[aieo]', 'gruzinsk~'],
    'Chile': ['chile', 'chilijsk~'],
    'Argentyna': ['argentyn(?:a|y|e|ie|o)', 'argentynsk~'],
    'USA': ['usa', 'stan(?:y|ow|ach) zjednoczon(?:e|ych)', 'amerykansk~'],
    'Australia': ['australi[aieo]', 'australijsk~'],
    'Nowa Zelandia': ['now(?:a|ej|e) zelandi[aieo]', 'nowozelandzk~'],
    'RPA': ['rpa', 'poludniow(?:a|ej) afry(?:ka|ki|ce)', 'afry(?:ka|ki|ce) poludniow(?:a|ej)', 'poludniowoafrykansk~'],
    'Mołdawia': ['moldawi[aieo]', 'moldawsk~'],
    'Rumunia': ['rumuni[aieo]', 'rumunsk~'],
    'Bułgaria': ['bulgari[aieo]', 'bulgarsk~'],
    'Czechy': ['czech(?:y|om|ami|ach)?', 'czesk~'],
    'Słowacja': ['slowacj[aieo]', 'slowack~'],
    'Słowenia': ['sloweni[aieo]', 'slowensk~'],
    'Chorwacja': ['chorwacj[aieo]', 'chorwack~'],
    'Grecja': ['grecj[aieo]', 'greck~'],
    'Izrael': ['izrael(?:a|u|em)?', 'izraelsk~'],
  };

  // Tylko nazwy, których nie obejmie zwykła odmiana, i nazwy obce.
  const REGIONY_WZORY = {
    'Lubuskie': ['lubusk~'],
    'Dolny Śląsk': ['doln(?:y|ego|ym|emu) slask(?:u|a|iem|owi)?', 'dolnoslask~'],
    'Małopolska': ['malopolsk~', 'malopolsce'],
    'Podkarpacie': ['podkarpaci(?:e|a|u|em)', 'podkarpack~'],
    'Lubelszczyzna': ['lubelszczyz(?:na|ny|ne|nie|na)', 'lubelszczyznie', 'lubelsk~'],
    'Zachodniopomorskie': ['zachodniopomorsk~'],
    'Alzacja': ['alzacj[aieo]', 'alzack~', 'alsace'],
    'Bordeaux': ['bordeaux'],
    'Burgundia': ['burgundi[aieo]', 'burgundzk~', 'bourgogne'],
    'Szampania': ['szampani[aieo]', 'champagne'],
    'Dolina Loary': ['dolin(?:a|y|ie|e) loary', 'loar[aye]', 'loire'],
    'Dolina Rodanu': ['dolin(?:a|y|ie|e) rodanu', 'cotes du rhone', 'rhone'],
    'Langwedocja': ['langwedocj[aieo]', 'languedoc'],
    'Prowansja': ['prowansj[aieo]', 'prowansalsk~', 'provence'],
    'Toskania': ['toskani[aieo]', 'toskansk~', 'toscana'],
    'Piemont': ['piemon(?:t|tu|cie|tem)', 'piemonck~', 'piemonte'],
    'Wenecja Euganejska': ['wenecj[aieo] euganejsk~', 'veneto'],
    'Sycylia': ['sycyli[aieo]', 'sycylijsk~', 'sicilia'],
    'Apulia': ['apuli[aieo]', 'apulijsk~', 'puglia'],
    'Abruzja': ['abruzj[aieo]', 'abruzzo'],
    'La Mancha': ['la manch[aye]'],
    'Dão': ['dao'],
    'Mozela': ['mozel[aieo]', 'mozelsk~', 'mosel'],
    'Palatynat': ['palatynat(?:u|em)?', 'palatynacie', 'palatynack~', 'pfalz'],
    'Rheinhessen': ['rheinhessen', 'hesj[aieo] nadrensk~', 'hesj[aieo] rensk~'],
    'Badenia': ['badeni[aieo]', 'badensk~', 'baden'],
    'Frankonia': ['frankoni[aieo]', 'frankonsk~', 'franken'],
    'Dolna Austria': ['doln(?:a|ej|e) austri[aieo]', 'dolnoaustriack~', 'niederosterreich'],
    'Styria': ['styri[aieo]', 'styryjsk~', 'steiermark'],
    'Tokaj': ['tokaj(?:u|em|a)?', 'tokajsk~'],
    'Eger': ['eger(?:u|em|ze)?', 'egersk~'],
    'Kachetia': ['kacheti[aieo]', 'kachetyjsk~', 'kachecj[aieo]', 'kakheti'],
    'Imeretia': ['imereti[aieo]?', 'imeretyjsk~', 'imeretynsk~'],
    'Dolina Maipo': ['dolin(?:a|y|ie|e) maipo', 'maipo valley', 'maipo'],
    'Dolina Colchagua': ['dolin(?:a|y|ie|e) colchagua', 'colchagua valley', 'colchagua'],
    'Dolina Casablanca': ['dolin(?:a|y|ie|e) casablanca', 'casablanca valley', 'casablanca'],
    'Patagonia': ['patagoni[aieo]', 'patagonsk~'],
    'Kalifornia': ['kaliforni[aieo]', 'kalifornijsk~', 'california'],
    'Waszyngton': ['waszyngton(?:u|ie|em)?', 'washington'],
    'Barossa Valley': ['barossa valley', 'dolin(?:a|y|ie|e) barossa', 'baross[ay]'],
    'Central Otago': ['central otago', 'otago'],
    'Mołdawia Rumuńska': ['moldawi[aieo] rumunsk~', 'rumunsk~ moldawi[aieo]'],
    'Transylwania': ['transylwani[aieo]', 'transylwansk~', 'siedmiogrod(?:u|zie|em)?'],
    'Nizina Tracka': ['nizin(?:a|y|ie|e) track~', 'tracj[aieo]'],
    'Dolina Strumy': ['dolin(?:a|y|ie|e) strumy'],
    'Nizina Naddunajska': ['nizin(?:a|y|ie|e) naddunajsk~'],
    'Morawy': ['moraw(?:y|ach|om)?', 'morawsk~'],
    'Bohemia': ['bohemi[aieo]'],
    'Małokarpacki': ['malokarpack~', 'mal(?:e|ych) karpat(?:y|ach)?'],
    'Nitrzański': ['nitrzansk~'],
    'Tokaj Słowacki': ['tokaj(?:u|em|a)? slowack~', 'slowack~ tokaj(?:u|em|a)?'],
    'Primorska': ['primorsk~'],
    'Istria': ['istri[aieo]', 'istryjsk~'],
    'Dalmacja': ['dalmacj[aieo]', 'dalmatynsk~'],
    'Slawonia': ['slawoni[aieo]', 'slawonsk~'],
    'Kreta': ['kret[aye]', 'krecie', 'kretensk~'],
    'Wzgórza Judzkie': ['wzgorz(?:a|ach)? judzk~'],
  };

  const SZCZEPY_WZORY = {
    'Albariño': ['albarino', 'alvarinho'],
    'Blaufränkisch': ['blaufrankisch(?:a|em)?', 'frankovk[aiey]', 'lemberger(?:a|em)?', 'kekfrankos(?:a|em)?'],
    'Castelão': ['castelao(?:a|u|em)?'],
    'Gewürztraminer': ['gewurztraminer(?:a|em)?', 'traminer(?:a|em)?'],
    'Grenache': ['grenache', 'garnach[aiey]', 'cannonau'],
    'Grüner Veltliner': ['gruner(?:a)? veltliner(?:a|em)?', 'veltliner(?:a|em)?'],
    'Malbec': ['malbec(?:a|iem)?', 'malbek(?:a|iem)?'],
    'Muscaris': ['mus[ck]aris(?:a|u|em|ie|owi)?'],
    'Muscat': ['muscat(?:a|em)?', 'muskat(?:a|em|u)?', 'moscato', 'moscatel'],
    "Nero d'Avola": ['nero d avola'],
    'Pinot Blanc': ['pinot(?:a)? blanc', 'pinot bianco', 'weissburgunder(?:a|em)?'],
    'Pinot Gris': ['pinot(?:a)? gris', 'pinot(?:a)? grigio', 'grauburgunder(?:a|em)?', 'rulander(?:a|em)?'],
    'Pinot Noir': ['pinot(?:a)? noir', 'pinot nero', 'spatburgunder(?:a|em)?', 'blauburgunder(?:a|em)?'],
    'Rkaciteli': ['rkaciteli', 'rkatsiteli'],
    'Sauvignon Blanc': ['sauvignon(?:a)? blanc'],
    'Syrah': ['syrah', 'shiraz(?:a|em)?'],
    'Tempranillo': ['tempranillo', 'tinta roriz', 'aragonez', 'cencibel'],
    'Trincadeira': ['trincadeir(?:a|y|e|ze|o)', 'tint(?:a|y|e|o) amarel(?:a|i|e|o)'],
    'Zinfandel': ['zinfandel(?:a|em)?'],
  };

  // Znane zwroty, które nie są ani krajem, ani regionem.
  const POMIJANE = ['metod(?:a|y|e) szampansk~', 'riesling(?:a|iem)? wlosk~', 'riesling(?:a|iem)? rensk~'];

  // Bez wielkości liter, polskich znaków i akcentów, jak w całej aplikacji.
  const prosto = (t) => uprosc(t).replace(/ß/g, 'ss');

  function wzor(tekst) {
    return tekst.split(' ').map((s) => new RegExp('^(?:' + (s.endsWith('~') ? s.slice(0, -1) + PRZYM : s) + ')$'));
  }

  // Wzór dla nazwy, której nie ma wyżej, także dla własnych pozycji.
  function zNazwy(nazwa) {
    return slowa(nazwa).map(({ p }) => {
      if (p.length < 5) return new RegExp('^' + p + '$');
      const samogloska = /[aeiouy]$/.test(p);
      const rdzen = samogloska ? p.slice(0, -1) : p;
      return new RegExp(`^(?:${p}|${rdzen}${RZECZ})$`);
    });
  }

  // Słowa tekstu z miejscem, w którym stoją.
  function slowa(tekst) {
    const wynik = [];
    for (const m of tekst.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
      const p = prosto(m[0]);
      const poprzednie = wynik[wynik.length - 1];
      // „pół-wytrawne” i „pół wytrawne” to jedno słowo.
      if (poprzednie && poprzednie.p === 'pol' && /^(wytrawn|slodk)/.test(p)) {
        poprzednie.p += p;
        poprzednie.koniec = m.index + m[0].length;
      } else wynik.push({ p, od: m.index, koniec: m.index + m[0].length });
    }
    return wynik;
  }

  function slownik(wlasne) {
    const pozycje = [];
    const dodaj = (typ, nazwa, wzory, kraj) => wzory.forEach((w) => pozycje.push({ typ, nazwa, kraj, wzor: w }));
    const moje = (typ) => wlasne.filter((w) => w.typ === typ);
    // Własna pozycja o tym samym znaczeniu ma pierwszeństwo przed gotową.
    const pasujeCala = (nazwa, w) => { const s = slowa(nazwa); return s.length === w.length && s.every((x, i) => w[i].test(x.p)); };
    const gotowa = (typ, nazwa, teksty, kraj) => {
      const wzory = teksty ? teksty.map(wzor) : [zNazwy(nazwa)];
      const wlasna = moje(typ).find((m) => (!m.kraj || !kraj || m.kraj === kraj) && wzory.some((w) => pasujeCala(m.nazwa, w)));
      dodaj(typ, wlasna ? wlasna.nazwa : nazwa, wzory, wlasna ? wlasna.kraj || kraj : kraj);
    };
    // Własny region bez kraju bierze kraj z gotowej pozycji o tej samej nazwie.
    const krajGotowej = (nazwa) => (Object.entries(REGIONY).find(([, r]) => r.some((x) => prosto(x) === prosto(nazwa))) || [''])[0];
    for (const typ of ['region', 'szczep', 'kraj']) {
      moje(typ).forEach((m) => {
        const w = zNazwy(m.nazwa);
        if (w.length) dodaj(typ, m.nazwa, [w], m.kraj || (typ === 'region' ? krajGotowej(m.nazwa) : ''));
      });
    }
    for (const [kraj, regiony] of Object.entries(REGIONY)) regiony.forEach((r) => gotowa('region', r, REGIONY_WZORY[r], kraj));
    SZCZEPY.forEach((s) => gotowa('szczep', s, SZCZEPY_WZORY[s]));
    Object.keys(REGIONY).forEach((k) => gotowa('kraj', k, KRAJE[k]));
    POMIJANE.forEach((t) => dodaj('nic', '', [wzor(t)]));
    return pozycje;
  }

  /* ---------- linki ---------- */

  // Google dokleja do opisu źródła „[[1](adres), [2](adres)]” i linki „[tekst](adres)”.
  const ADRES = '\\((?:https?:|www\\.)(?:[^()\\s]|\\([^()\\s]*\\))*\\)';
  const ZRODLA = new RegExp(`[ \\t]*\\[(?:\\[\\d+\\]${ADRES}[, \\t]*)+\\]`, 'g');
  const LINK = new RegExp(`\\[([^\\[\\]\\n]+)\\]${ADRES}`, 'g');
  const SAM_LINK = new RegExp(`^[\\s*•·\\-–—#>]*\\[[^\\[\\]]+\\]${ADRES}\\s*$`);

  // Linia, która jest samym linkiem, to zwykle tytuł oferty, więc zostaje z adresem.
  const bezLinkow = (tekst) => tekst.split(/\r?\n/)
    .map((l) => l.replace(ZRODLA, '')).map((l) => (SAM_LINK.test(l) ? l : l.replace(LINK, '$1'))).join('\n');

  /* ---------- podział na zdania ---------- */

  const SKROTY = /(?:^|[\s(])(?:m\.\s?in|np|ok|tzw|tj|św|im|ul|nr|r|w|prof|dr|min|maks|proc|st)\.$/i;

  function zdania(tekst) {
    const wynik = [];
    for (const linia of tekst.split(/\r?\n/)) {
      const czysta = linia.replace(/^[\s*•·\-–—#>]+/, '').replace(/\*\*|__/g, '').trim();
      if (!czysta) continue;
      let od = 0;
      for (const m of czysta.matchAll(/[.!?]+["”»)\]]*\s+(?=["„«(]?[\p{Lu}\p{N}])/gu)) {
        const doKropki = czysta.slice(od, m.index + 1);
        if (SKROTY.test(doKropki)) continue;
        wynik.push(czysta.slice(od, m.index + m[0].length).trim());
        od = m.index + m[0].length;
      }
      if (od < czysta.length) wynik.push(czysta.slice(od).trim());
    }
    return wynik;
  }

  const WINO = /^(?:win(?:o|a|em|u|ie|om|ami|ach|nego)?|winn(?:y|a|ej|ego)|winnic\p{L}*|winiar\p{L}*|winogron\p{L}*|szczep(?:y|u|ow|em|ami)?|odmian\p{L}*|(?:pol)?wytrawn\p{L}*|polslodk\p{L}*)$/u;
  // Tytuł oferty: cena, sklep, adres albo kreska pionowa.
  const OFERTA = /(?:\d\s*(?:zł|pln|eur|€)|\bsklep\b|https?:|www\.|\.pl\b|\||\bkup\b|w koszyku)/i;
  // Pełne zdanie o winie może podawać cenę i nie jest przez to ofertą.
  const ofertaPozaCena = (t) => OFERTA.test(t.replace(/\d\s*(?:zł|pln|eur|€)/gi, ' '));
  const NIEPEWNE = /^(?:zazwyczaj|czesto|najczesciej|zwykle|przewaznie|czasem|czasami|prawdopodobnie|moze|np)$/;

  // Od słowa „często” do końca zdania i wstecz do przecinka dane są niepewne.
  function niepewneMiejsca(zdanie, s) {
    let najwczesniej = Infinity;
    s.forEach((x, i) => {
      const mIn = x.p === 'm' && s[i + 1] && s[i + 1].p === 'in';
      if (!NIEPEWNE.test(x.p) && !mIn) return;
      const przecinek = Math.max(...[',', ';', '(', ':'].map((z) => zdanie.lastIndexOf(z, x.od)));
      najwczesniej = Math.min(najwczesniej, przecinek + 1);
    });
    return (od) => od >= najwczesniej;
  }

  /* ---------- szukanie w jednym zdaniu ---------- */

  // „w polskich ofertach”, „do kuchni włoskiej”, „z francuskiego dębu” nie mówią, skąd jest wino.
  const NIE_POCHODZENIE = /^(?:ofer(?:t|c)\p{L}*|sklep\p{L}*|ryn(?:ek|k)\p{L}*|cen(?:a|y|ie|ach)?|stron\p{L}*|klien\p{L}*|dystryb\p{L}*|import\p{L}*|internet\p{L}*|sprzedaz\p{L}*|sprzedaw\p{L}*|deb(?:u|ie|em|owych|owe|owej)?|dab|dab\p{L}*|beczk\p{L}*|beczek|kuchn\p{L}*|potraw\p{L}*|da(?:n|nia|niami|niach)|ser(?:y|ow|ami|ach|em)?|przystawk\p{L}*|jezyk\p{L}*|zlot\p{L}*|zl)$/u;
  const NIE_STAD = /^(?:dostepn\p{L}*|popularn\p{L}*|sprzedawan\p{L}*|kup\p{L}*|importowan\p{L}*|ceni\p{L}*|kosztuj\p{L}*|kuchni|kuchnia|znan\p{L}*|lubian\p{L}*)$/u;
  const NIE_WINO = /^(?:owoc\p{L}*|mies\p{L}*|kwiat\p{L}*|jabl\p{L}*|porzecz\p{L}*|brzoskwi\p{L}*|pieprz\p{L}*|nut\p{L}*|aromat\p{L}*|deser\p{L}*|smak\p{L}*|potraw\p{L}*|sos\p{L}*|winogron\p{L}*|przypraw\p{L}*|wisn\p{L}*|czeresn\p{L}*|malin\p{L}*|akcent\p{L}*|finisz\p{L}*|ryb\p{L}*|grejpfrut\p{L}*)$/u;

  const KOLORY = [
    ['czerwone', /^czerwon(?:e|ego|ym|y|a|ej|ych|ymi)$/], ['białe', /^bial(?:e|ego|ym|y|a|ej|ych|ymi)$/],
    ['różowe', /^(?:rozow(?:e|ego|ym|y|a|ej|ych|ymi)|rose|rosado|rosato)$/], ['inne', /^pomaranczow(?:e|ego|ym|y|a|ej|ych)$/],
  ];
  const RODZAJE = [
    ['półwytrawne', /^polwytrawn(?:e|ego|ym|y|a|ej|ych|ymi)$/], ['półsłodkie', /^polslodk(?:ie|iego|im|i|a|iej|ich|imi)$/],
    ['wytrawne', /^wytrawn(?:e|ego|ym|y|a|ej|ych|ymi)$/], ['słodkie', /^slodk(?:ie|iego|im|i|a|iej|ich|imi)$/],
  ];

  // „Trincadeira (w Douro i Dão znana też jako Tinta Amarela)”: to miejsce, gdzie szczep ma drugą nazwę, a nie region wina.
  // Zwraca numery słów, od których zaczynają się takie regiony.
  function miejscaDrugiejNazwy(s, trafienia) {
    const wynik = new Set();
    s.forEach((x, w) => {
      if (!/^we?$/.test(x.p)) return;
      const regiony = [];
      let i = w + 1;
      for (; s[i]; i++) {
        const t = trafienia.find((y) => y.i === i && (y.typ === 'region' || y.typ === 'kraj'));
        if (t) { regiony.push(i); i = t.dalej - 1; } else if (!/^(?:i|oraz|a|w|we|lub|czesto|czasem|bywa|jest)$/.test(s[i].p)) break;
      }
      if (!regiony.length || !s[i] || !/^(?:znan|nazywan|zwan|okreslan)[ay]$/.test(s[i].p)) return;
      const szczepObok = trafienia.some((y) => y.typ === 'szczep' && (y.dalej === w || (y.i > i && y.i <= i + 5)));
      if (szczepObok) regiony.forEach((r) => { if (trafienia.some((y) => y.i === r && y.typ === 'region')) wynik.add(r); });
    });
    return wynik;
  }

  function przeszukaj(zdanie, pozycje, glowne) {
    const s = slowa(zdanie);
    const niepewne = niepewneMiejsca(zdanie, s);
    const z = { kraj: [], region: [], szczep: [], kolor: [], rodzaj: [], rocznik: [] };
    const dodaj = (typ, dane, od) => {
      if (!z[typ].some((x) => x.wartosc === dane.wartosc)) z[typ].push({ ...dane, pewne: glowne && !niepewne(od) });
    };

    const trafienia = [];
    for (let i = 0; i < s.length;) {
      let traf = null;
      for (const p of pozycje) {
        if (traf && p.wzor.length <= traf.wzor.length) continue;
        if (p.wzor.every((w, k) => s[i + k] && w.test(s[i + k].p))) traf = p;
      }
      if (!traf) { i++; continue; }
      trafienia.push({ typ: traf.typ, traf, i, dalej: i + traf.wzor.length });
      i += traf.wzor.length;
    }
    const drugaNazwa = miejscaDrugiejNazwy(s, trafienia);
    for (const { traf, i, dalej } of trafienia) {
      if (drugaNazwa.has(i)) continue;
      const nastepne = s[dalej] ? s[dalej].p : '';
      const przed = s.slice(Math.max(0, i - 3), i).map((x) => x.p);
      const obce = (traf.typ === 'kraj' || traf.typ === 'region')
        && (NIE_POCHODZENIE.test(nastepne) || przed.some((x) => NIE_STAD.test(x)) || (przed.length && NIE_POCHODZENIE.test(przed[przed.length - 1])));
      if (traf.typ !== 'nic' && !obce) dodaj(traf.typ, { wartosc: traf.nazwa, kraj: traf.kraj || '' }, s[i].od);
    }

    // Kolor i rodzaj: w dalszej części tylko tuż przy słowie „wino”, bo „białe kwiaty” to nie kolor wina.
    s.forEach((x, i) => {
      const blisko = s.slice(Math.max(0, i - 3), i + 4).some((y) => /^win(?:o|a|em|u|ie)$/.test(y.p))
        || (i > 0 && /^(?:kolor|barwa|rodzaj|typ|styl|smak)$/.test(s[i - 1].p));
      const nastepne = s[i + 1] ? s[i + 1].p : '';
      if (NIE_WINO.test(nastepne) || (!glowne && !blisko)) return;
      for (const [wartosc, w] of KOLORY) if (w.test(x.p)) dodaj('kolor', { wartosc }, x.od);
      for (const [wartosc, w] of RODZAJE) if (w.test(x.p)) dodaj('rodzaj', { wartosc }, x.od);
    });

    const wTymRoku = new Date().getFullYear();
    s.forEach((x, i) => {
      if (!/^(?:19[5-9]\d|20\d\d)$/.test(x.p) || Number(x.p) > wTymRoku) return;
      // Część daty, ceny albo dłuższego numeru, np. 12.05.2021, 2021-778, 2021,50.
      if (/[\p{N}\p{L}][.,\/\-–]$/u.test(zdanie.slice(0, x.od)) || /^[.,\/\-–][\p{N}\p{L}]/u.test(zdanie.slice(x.koniec))) return;
      const przed = s.slice(Math.max(0, i - 3), i).map((y) => y.p);
      const nastepne = s[i + 1] ? s[i + 1].p : '';
      if (/^(?:zl|pln|eur|ml|butel\p{L}*|hektar\p{L}*|ha|m|metr\p{L}*|szt\p{L}*|opini\p{L}*)$/u.test(nastepne)) return;
      if (przed.some((y) => /^(?:od|zaloz\p{L}*|powsta\p{L}*|histori\p{L}*|nr|numer\p{L}*|kod|id|ofert\p{L}*|konkurs\p{L}*|medal\p{L}*)$/u.test(y)) || przed[przed.length - 1] === 'w') return;
      const nazwany = przed.some((y) => /^roczni(?:k|ka|ku|kiem)$/.test(y)) || /^roczni(?:k|ka|ku)$/.test(nastepne);
      dodaj('rocznik', { wartosc: x.p }, nazwany ? x.od : Infinity);
    });
    return z;
  }

  /* ---------- nazwa i profil ---------- */

  // „To…”, „To jest…”, „Na zdjęciu widać…”: nazwa stoi dopiero dalej.
  const NA_ZDJECIU = /^na\s+(?:tym\s+)?(?:zdjęciu|fotografii|etykiecie)\s+(?:widać|widoczn\p{L}+(?:\s+jest)?|jest(?:\s+widoczn\p{L}+)?|znajduje\s+się)\s+/iu;
  const TO_WINO = /^to\s+(?:jest\s+)?/iu;
  // Słowa, które mogą stać przed nazwą: „butelkę niemieckiego wina”, „czerwone wino półsłodkie”.
  const PRZED_NAZWA = /^(?:butelk\p{L}*|etykiet\p{L}*|win(?:o|a)|marki|o|nazwie|i|\p{L}+(?:n|k|w|l|t|sz|z)(?:e|ie|y|a|i|ego|iego|ej|iej))$/u;
  const LACZNIK = /^(?:de|di|da|do|del|della|dei|dos|das|du|des|la|le|les|los|el|al|von|vom|van|der|und|et|y|e|of|the|and)$/;
  // Same takie słowa to opis, a nie nazwa.
  const OGOLNE = /^(?:qualitatswein|kabinett|spatlese|vinho|regional|doc|docg|dop|igt|igp|aoc|pdo|pgi|wine|white|red|rose|semi|medium|dry|sweet|trocken|halbtrocken|google|ai|\d+)$/;

  const samOpis = (nazwa) => slowa(nazwa).every(({ p }) => WINO.test(p) || KOLORY.some(([, w]) => w.test(p)) || RODZAJE.some(([, w]) => w.test(p)));

  // Czy w nazwie zostaje coś poza krajem, regionem, szczepem i słowami ogólnymi.
  function maNazwe(nazwa, pozycje) {
    const s = slowa(nazwa);
    if (!s.length || /^(?:winnic|winiar|producen)/.test(s[0].p)) return false;
    for (let i = 0; i < s.length;) {
      const dlugosc = Math.max(0, ...pozycje.filter((p) => p.wzor.every((w, k) => s[i + k] && w.test(s[i + k].p))).map((p) => p.wzor.length));
      if (dlugosc) { i += dlugosc; continue; }
      if (!OGOLNE.test(s[i].p) && !LACZNIK.test(s[i].p) && !samOpis(s[i].p)) return true;
      i++;
    }
    return false;
  }

  // „X to czerwona odmiana winorośli”, „X to jeden z najważniejszych szczepów”: opis szczepu, a nie wina.
  // „X to wino ze szczepu…”, „X to kupaż szczepów…” i „X to riesling, szczep…” to nadal opis wina.
  function opisSzczepu(zdanie, pozycje) {
    const m = zdanie.replace(/\([^)]*\)/g, ' ').match(/(?:^|\s)(?:to(?:\s+jest)?|jest)\s+(.*?)(?<!\p{L})(?:szczep(?:em|y|ów|ami)?|odmian(?:a|ą|y|ami)?)(?!\p{L})/iu);
    if (!m) return false;
    // „jeden z…” i „pochodzący z…” nie mówią, z czego jest wino.
    const s = slowa(m[1].replace(/(?<!\p{L})(?:jed(?:en|na|ną|nym)|pochodząc\p{L}*|wywodząc\p{L}*\s+się)\s+ze?\s/giu, ' '));
    const szczepy = pozycje.filter((p) => p.typ === 'szczep');
    return !s.some(({ p }, i) => /^(?:win(?:o|a|em|u|ie|om|ami|ach)?|kupaz\p{L}*|cuvee|butelk\p{L}*|z|ze|o|od)$/u.test(p)
      || szczepy.some((x) => x.wzor.every((w, k) => s[i + k] && w.test(s[i + k].p))));
  }

  // Nazwa po „To…” albo „Na zdjęciu widać…”: pierwsze słowa pisane wielką literą.
  function nazwaPoWstepie(zdanie, pozycje) {
    const poczatek = zdanie.match(NA_ZDJECIU) || zdanie.match(TO_WINO);
    if (!poczatek) return '';
    // Nazwa kończy się przed nawiasem, myślnikiem albo przecinkiem.
    const czesci = zdanie.slice(poczatek[0].length).split(/\s+/);
    const nazwa = [];
    for (let i = 0; i < czesci.length; i++) {
      const slowo = czesci[i].match(/^([„"«(]*)([^\s,;:()–—„”"«»]*)(.*)$/u);
      const [, przed, tresc, po] = slowo;
      if (nazwa.length && przed) break;
      if (!tresc || tresc === '-') { if (nazwa.length || !przed) break; return ''; }
      if (przed) return '';  // cudzysłów albo nawias przed nazwą: osobna reguła
      const wielka = /^[\p{Lu}\p{N}]/u.test(tresc);
      const laczy = nazwa.length && LACZNIK.test(prosto(tresc)) && /^\p{Lu}/u.test(czesci[i + 1] || '') && prosto(tresc) !== 'do';
      if (wielka || laczy) nazwa.push(tresc);
      else if (nazwa.length || !PRZED_NAZWA.test(prosto(tresc))) break;
      if (po && !(!nazwa.length && po === ',')) break;
    }
    const wynik = nazwa.join(' ').replace(/^wino\s+/i, '').replace(/(?:\s+rocznik)?(?:\s+(?:19|20)\d\d)?[.!?]*$/i, '').trim();
    return maNazwe(wynik, pozycje) ? wynik : '';
  }

  function nazwaZeZdania(zdanie, pozycje) {
    const poWstepie = nazwaPoWstepie(zdanie, pozycje);
    if (poWstepie) return poWstepie;
    const m = zdanie.match(/^(.{2,90}?)(?:\s+(?:to|jest)\s|\s+[–—-]\s|,)/u);
    let nazwa = m ? m[1] : '';
    const cytat = zdanie.match(/[„"«]([^„”"«»]{2,80})[”"»]/);
    // „z winnicy „Pod Lasem””: to producent, nie nazwa wina.
    const wCudzyslowie = cytat && !/(?:winnic|winiarni|producen)\p{L}*\s*$/iu.test(zdanie.slice(0, cytat.index)) ? cytat : null;
    if (/^(?:to|ten|ta|na|w|jest|widoczn\p{L}*|podan\p{L}*|przedstawion\p{L}*)\b/iu.test(zdanie) || (nazwa && /^(?:to|jest)$/i.test(nazwa))) nazwa = wCudzyslowie ? wCudzyslowie[1] : '';
    return nazwa.replace(/^wino\s+(?=[„"\p{Lu}])/iu, '').replace(/\([^)]*\)/g, ' ').replace(/[„”"«»*]/g, '')
      .replace(/(?:\s+rocznik)?(?:\s+(?:19|20)\d\d)?\s*$/i, '').replace(/\s+/g, ' ').trim();
  }

  const JEDZENIE_I_AROMATY = /^(?:owoc(?:e|u|ow|ami|ach|om)?|ser(?:y|ow|ami|ach|em|om)?|da(?:nie|nia|n|niami|niach|niom)|potraw\p{L}*|przekas\p{L}*|przystawk\p{L}*|deser(?:y|u|ow|em|ami|ach|om)?|mies\p{L}*|wedlin\p{L}*|ryb(?:y|a|ami|ach|om)?|sos(?:y|u|ow|em|ami|ach)?|przypraw\p{L}*|ciast\p{L}*|czekolad\p{L}*|aromat(?:y|u|ow|em|ami|ach)?|nut(?:y|a|e|ami|ach)?|posmak\p{L}*|finisz\p{L}*|koncowk\p{L}*|zakonczeni\p{L}*|akcent(?:y|u|ow|em|ami|ach)?|kwiat(?:y|ow|ami|ach)?|jabl\p{L}*|grusz\p{L}*|brzoskwi\p{L}*|morel\p{L}*|sliw\p{L}*|wisn\p{L}*|czeresn\p{L}*|malin\p{L}*|truskaw\p{L}*|jagod\p{L}*|jezyn\p{L}*|porzecz\p{L}*|cytrus\p{L}*|mel?on\p{L}*|winogron\p{L}*|miod\p{L}*|wanili\p{L}*|orzech\p{L}*|migdal\p{L}*)$/u;

  // Rodzaj z linijki „Profil:”. „Wytrawne sery” i „słodkie owoce” to nie rodzaj wina.
  function rodzajZProfilu(profil) {
    for (const zdanie of profil.split(/[.;]/)) {
      const s = slowa(zdanie);
      for (let i = 0; i < s.length; i++) {
        const rodzaj = RODZAJE.find(([, w]) => w.test(s[i].p));
        if (!rodzaj) continue;
        const przed = i ? s[i - 1].p : '';
        if (/^(?:do|z|ze|dla|nie|bez|lekko|delikatnie|subtelnie)$/.test(przed) || JEDZENIE_I_AROMATY.test(przed)) continue;
        let obce = false;
        for (const { p } of s.slice(i + 1, i + 4)) {
          if (/^(?:do|z|ze|o|w|dla|win(?:o|a|em|ie))$/.test(p)) break;
          if (JEDZENIE_I_AROMATY.test(p) || (rodzaj[0] === 'słodkie' && /^smak/.test(p))) { obce = true; break; }
        }
        if (!obce) return rodzaj[0];
      }
    }
    return '';
  }

  function profilZTekstu(tekst) {
    const linie = tekst.split(/\r?\n/).map((l) => l.replace(/\*\*|__/g, '').replace(/^[\s*•·\-–—#>]+/, '').trim());
    for (let i = 0; i < linie.length; i++) {
      const m = linie[i].match(/(?:^|[.;•*]\s*)Profil(?:\s+\p{L}+){0,3}\s*:\s*(.*)$/iu);
      if (!m) continue;
      let t = m[1] || linie.slice(i + 1).find(Boolean) || '';
      // Gdy cały opis jest w jednej linii, kończymy przed następną etykietą, np. „Region:”.
      const dalej = t.search(/\s[•*\-–]?\s*\p{Lu}[\p{L} /]{2,25}:\s/u);
      if (dalej > 0) t = t.slice(0, dalej);
      return t.trim().slice(0, 300);
    }
    return '';
  }

  /* ---------- całość ---------- */

  // Zwraca { nazwa, kraj, region, szczepy, rocznik, kolor, rodzaj, profil }; brak danych to null albo pusta lista.
  function rozpoznaj(surowy, wlasne = []) {
    const tekst = bezLinkow(String(surowy).slice(0, 200000)).slice(0, 20000).normalize('NFC').replace(/\u00a0/g, ' ');
    const wynik = { nazwa: null, kraj: null, region: null, szczepy: [], rocznik: null, kolor: null, rodzaj: null, profil: null };
    const wszystkie = zdania(tekst);
    if (!wszystkie.length) return wynik;

    // Pierwsze zdanie o winie; nagłówki i tytuły ofert nad nim pomijamy.
    const oWinie = (t) => slowa(t).some((x) => WINO.test(x.p));
    let nr = wszystkie.findIndex((t) => oWinie(t) && /(?:^|\s)(?:to|jest)\s/i.test(t) && !ofertaPozaCena(t));
    const pelneZdanie = nr >= 0;
    if (nr < 0) nr = Math.max(0, wszystkie.findIndex(oWinie));
    const glowne = wszystkie[nr];

    const pozycje = slownik(wlasne);
    const reszta = wszystkie.filter((_, i) => i !== nr);
    // Tytuły ofert na końcu: mogą dotyczyć innego regionu albo innej wersji wina.
    const kolejne = [...reszta.filter((t) => !OFERTA.test(t)), ...reszta.filter((t) => OFERTA.test(t))]
      .map((t) => przeszukaj(t, pozycje, false));
    const g = przeszukaj(glowne, pozycje, pelneZdanie || !OFERTA.test(glowne));

    const mocne = slowa(tekst).some((x) => WINO.test(x.p) && !/^win(?:a|om|ie)?$/.test(x.p));
    if (!mocne && !g.szczep.length && !kolejne.some((z) => z.szczep.length)) return wynik;

    const znajdz = (typ, warunek = () => true) => {
      const wGlownym = g[typ].filter(warunek);
      if (wGlownym.length) return { ...wGlownym[0], pewne: wGlownym[0].pewne && wGlownym.length === 1 };
      for (const z of kolejne) { const t = z[typ].find(warunek); if (t) return { ...t, pewne: false }; }
      return null;
    };

    const kraje = g.kraj;
    const regionGlowny = g.region[0];
    if (regionGlowny) {
      // Region z pierwszego zdania wskazuje kraj, gdy krajów jest kilka albo żaden.
      wynik.region = znajdz('region');
      wynik.kraj = kraje.find((k) => k.wartosc === regionGlowny.kraj) || (regionGlowny.kraj && (!kraje.length || kraje.length > 1)
        ? { wartosc: regionGlowny.kraj, pewne: wynik.region.pewne } : znajdz('kraj'));
      if (wynik.kraj && wynik.region.kraj && wynik.kraj.wartosc !== wynik.region.kraj) wynik.region.pewne = wynik.kraj.pewne = false;
    } else {
      wynik.kraj = znajdz('kraj');
      wynik.region = znajdz('region', (r) => !wynik.kraj || !r.kraj || r.kraj === wynik.kraj.wartosc);
      if (!wynik.kraj && wynik.region && wynik.region.kraj) wynik.kraj = { wartosc: wynik.region.kraj, pewne: false };
    }
    if (wynik.kraj) wynik.kraj = { wartosc: wynik.kraj.wartosc, pewne: wynik.kraj.pewne };

    wynik.szczepy = g.szczep.length ? g.szczep : (kolejne.find((z) => z.szczep.length) || { szczep: [] }).szczep;
    wynik.szczepy = wynik.szczepy.map(({ wartosc, pewne }) => ({ wartosc, pewne }));
    for (const typ of ['kolor', 'rodzaj', 'rocznik']) wynik[typ] = znajdz(typ);

    // „Na zdjęciu widać…” ma pierwszeństwo, gdy stoi przed głównym zdaniem.
    const zeZdjecia = wszystkie.slice(0, nr).filter((t) => NA_ZDJECIU.test(t) && !OFERTA.test(t) && (oWinie(t) || /butelk/i.test(t)));
    const nazwa = zeZdjecia.map((t) => nazwaPoWstepie(t, pozycje)).find(Boolean)
      || (!opisSzczepu(glowne, pozycje) && (pelneZdanie || !OFERTA.test(glowne)) ? nazwaZeZdania(glowne, pozycje) : '');
    if (nazwa.length >= 2 && nazwa.length <= 80 && !samOpis(nazwa)) wynik.nazwa = { wartosc: nazwa, pewne: false };
    const profil = profilZTekstu(tekst);
    if (profil) wynik.profil = { wartosc: profil, pewne: false };
    const zProfilu = wynik.rodzaj ? '' : rodzajZProfilu(profil);
    if (zProfilu) wynik.rodzaj = { wartosc: zProfilu, pewne: false };
    return wynik;
  }

  return { rozpoznaj };
})();

/* ---------- okno „Wklej opis” (F2–F4) ---------- */

const NAZWY_OPISU = { nazwa: 'Nazwa', kraj: 'Kraj', region: 'Region', szczep: 'Szczep', rocznik: 'Rocznik', kolor: 'Kolor', rodzaj: 'Rodzaj', profil: 'Profil' };
const WARTOSCI_OPISU = { kolor: ['czerwone', 'białe', 'różowe', 'inne'], rodzaj: ['wytrawne', 'półwytrawne', 'półsłodkie', 'słodkie'] };

let opisOtwarty = false;
let czytaSchowek = false;
let propozycje = [];      // wiersze okna: { typ, wartosc, kraj, pewne, zaznaczone }
let pominietyRegion = null;  // region z innego kraju niż wybrany: { wiersz, kraj }

async function wklejOpis() {
  const f = otwartyFormularz();
  if (opisOtwarty || czytaSchowek || !f || !mozna(f)) return;
  const ten = f.stan();
  czytaSchowek = true;
  let tekst = null;
  try {
    tekst = await navigator.clipboard.readText();
  } catch (blad) {
    // Brak zgody albo przeglądarka bez schowka: zostaje pole do ręcznego wklejenia.
    console.warn('Schowek niedostępny', blad && blad.name);
  } finally {
    czytaSchowek = false;
  }
  if (f.stan() !== ten || opisOtwarty || !mozna(f)) return;
  document.activeElement.blur();
  opisOtwarty = true;
  history.pushState({ e: 'opis' }, '');
  $('okno-opisu').hidden = false;
  if (tekst === null) pokazReczny();
  else rozpoznajOpis(tekst);
}

function panelOpisu(nazwa) {
  for (const p of ['dane', 'reczny', 'nic']) $('opis-' + p).hidden = p !== nazwa;
  $('tytul-opisu').textContent = { dane: 'Rozpoznane dane', reczny: 'Wklej opis', nic: 'Nie rozpoznano danych' }[nazwa];
}

function pokazReczny() {
  $('opis-tekst').value = '';
  panelOpisu('reczny');
}

// Okno działa nad każdym z trzech formularzy: „typ” to nazwa pola bez przedrostka.
const poleOpisu = (typ) => $(otwartyFormularz().przed + typ);
function poleWypelnione(typ) {
  const s = otwartyFormularz().stan();
  if (typ === 'szczep') return s.szczepy.length > 0;
  return ['nazwa', 'rocznik', 'profil'].includes(typ) ? Boolean(poleOpisu(typ).value.trim()) : Boolean(s[typ]);
}

function rozpoznajOpis(tekst) {
  const r = Opis.rozpoznaj(tekst, wlasne);
  const wszystkie = [
    ['nazwa', r.nazwa], ['kraj', r.kraj], ['region', r.region], ...r.szczepy.map((s) => ['szczep', s]),
    ['rocznik', r.rocznik], ['kolor', r.kolor], ['rodzaj', r.rodzaj], ['profil', r.profil],
  ].filter(([, d]) => d).map(([typ, d]) => ({ typ, ...d, zaznaczone: d.pewne }));

  const zajete = [...new Set(wszystkie.filter((p) => poleWypelnione(p.typ)).map((p) => p.typ))];
  propozycje = wszystkie.filter((p) => !zajete.includes(p.typ));
  // Region z innego kraju niż wpisany nie pasuje do formularza.
  pominietyRegion = null;
  const { kraj: wybranyKraj } = otwartyFormularz().stan();
  if (wybranyKraj) pominObcyRegion(wybranyKraj);
  const braki = ['kraj', 'region', 'szczep', 'kolor', 'rodzaj'].filter((t) => !poleWypelnione(t) && !wszystkie.some((p) => p.typ === t));
  const tekstBrakow = 'Nie rozpoznano: ' + braki.map((t) => NAZWY_OPISU[t].toLowerCase()).join(', ') + '. Sprawdź na etykiecie i wpisz ręcznie.';

  if (!propozycje.length) {
    $('opis-nic-tekst').textContent = pominietyRegion ? 'Nie ma danych do wpisania. Formularz się nie zmienił.'
      : zajete.length ? 'Rozpoznane dane masz już wpisane. Formularz się nie zmienił.'
        : 'W tekście nie ma danych wina. Formularz się nie zmienił. Skopiuj opis z Google jeszcze raz albo wpisz dane ręcznie.';
    $('opis-nic-braki').textContent = tekstBrakow;
    $('opis-nic-braki').hidden = !wszystkie.length || !braki.length;
    pokazPominiety('opis-nic-pominiety');
    panelOpisu('nic');
    if (wszystkie.length) $('tytul-opisu').textContent = 'Nic do uzupełnienia';
    return;
  }
  $('opis-zajete').textContent = 'Bez zmian, bo już wpisane: ' + zajete.map((t) => NAZWY_OPISU[t].toLowerCase()).join(', ') + '.';
  $('opis-zajete').hidden = !zajete.length;
  $('opis-braki').textContent = tekstBrakow;
  $('opis-braki').hidden = !braki.length;
  panelOpisu('dane');
  rysujPropozycje();
  $('opis-lista').scrollTop = 0;
}

function pominObcyRegion(kraj) {
  // Po powrocie do pasującego kraju pominięty region wraca na listę.
  if (pominietyRegion && pominietyRegion.wiersz.kraj === kraj) {
    propozycje.splice(propozycje.findIndex((p) => p.typ === 'kraj') + 1, 0, pominietyRegion.wiersz);
    pominietyRegion = null;
  }
  const obcy = propozycje.find((p) => p.typ === 'region' && p.kraj && p.kraj !== kraj);
  if (obcy) {
    propozycje = propozycje.filter((p) => p !== obcy);
    pominietyRegion = { wiersz: obcy, kraj };
  } else if (pominietyRegion) pominietyRegion.kraj = kraj;
}

function pokazPominiety(id) {
  $(id).hidden = !pominietyRegion;
  $(id).textContent = pominietyRegion
    ? `Pominięto region: ${pominietyRegion.wiersz.wartosc} (${pominietyRegion.wiersz.kraj}). Wybrany kraj to ${pominietyRegion.kraj}.` : '';
}

function odswiezUzupelnij() {
  $('opis-uzupelnij').disabled = !propozycje.some((p) => p.zaznaczone && p.wartosc.trim());
}

function rysujPropozycje() {
  $('opis-lista').replaceChildren(...propozycje.map((p, i) => {
    const etykieta = NAZWY_OPISU[p.typ];
    const wiersz = element('div', 'propozycja');
    const znak = element('input');
    znak.type = 'checkbox';
    znak.id = 'opis-' + i;
    znak.checked = p.zaznaczone;
    znak.addEventListener('change', () => { p.zaznaczone = znak.checked; odswiezUzupelnij(); });

    const srodek = element('div', 'propozycja-srodek');
    const gora = element('label', 'propozycja-gora', etykieta);
    gora.htmlFor = znak.id;
    if (!p.pewne) gora.append(element('span', 'plakietka', 'niepewne'));
    srodek.append(gora);
    wiersz.append(znak, srodek);

    if (['nazwa', 'rocznik', 'profil'].includes(p.typ)) {
      const pole = element(p.typ === 'profil' ? 'textarea' : 'input', 'propozycja-pole');
      if (p.typ === 'profil') pole.rows = 2;
      else pole.type = 'text';
      if (p.typ === 'rocznik') pole.inputMode = 'numeric';
      pole.value = p.wartosc;
      pole.setAttribute('aria-label', etykieta);
      pole.addEventListener('input', () => { p.wartosc = pole.value; odswiezUzupelnij(); });
      srodek.append(pole);
      return wiersz;
    }

    srodek.append(element('span', 'propozycja-wartosc', p.wartosc));
    const zmien = element('button', 'tekstowy', 'Zmień');
    zmien.type = 'button';
    zmien.setAttribute('aria-label', `Zmień: ${etykieta} ${p.wartosc}`);
    zmien.addEventListener('click', () => zmienPropozycje(p, srodek, zmien));
    wiersz.append(zmien);
    return wiersz;
  }));
  pokazPominiety('opis-pominiety');
  odswiezUzupelnij();
}

function zmienPropozycje(p, srodek, zmien) {
  if (p.typ === 'kolor' || p.typ === 'rodzaj') {
    const pary = element('div', 'pary');
    pary.append(...WARTOSCI_OPISU[p.typ].map((w) => {
      const b = element('button', 'wybor', w);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(w === p.wartosc));
      b.addEventListener('click', () => { p.wartosc = w; p.zaznaczone = true; rysujPropozycje(); });
      return b;
    }));
    srodek.append(pary);
    zmien.hidden = true;
    return;
  }
  const kraj = propozycje.find((x) => x.typ === 'kraj');
  otworzListe(p.typ, {
    kraj: p.typ === 'region' ? otwartyFormularz().stan().kraj || (kraj ? kraj.wartosc : '') : p.typ === 'kraj' ? p.wartosc : '',
    region: p.typ === 'region' ? p.wartosc : '',
    szczepy: p.typ === 'szczep' ? [p.wartosc] : [],
    gotowe(nazwa, krajPozycji) {
      if (p.typ === 'szczep' && propozycje.some((x) => x !== p && x.typ === 'szczep' && x.wartosc === nazwa)) {
        propozycje = propozycje.filter((x) => x !== p);  // ten szczep jest już na liście
        return;
      }
      p.wartosc = nazwa;
      p.zaznaczone = true;
      if (p.typ === 'region') p.kraj = krajPozycji || '';
      // Po zmianie kraju region z innego kraju odpada, tak jak w formularzu.
      if (p.typ === 'kraj') pominObcyRegion(nazwa);
    },
  });
}

function schowajOpis() {
  opisOtwarty = false;
  propozycje = [];
  pominietyRegion = null;
  $('opis-tekst').value = '';
  $('okno-opisu').hidden = true;
}

function zamknijOpis() {
  if (!opisOtwarty) return;  // drugie dotknięcie nie może cofnąć dalej
  schowajOpis();
  cofnij();
}

function uzupelnijZOpisu() {
  if (!opisOtwarty) return;
  const wybrane = propozycje.filter((p) => p.zaznaczone && p.wartosc.trim() && !poleWypelnione(p.typ));
  if (!wybrane.length) return;
  const f = otwartyFormularz();
  const s = f.stan();
  const szczepy = [];
  for (const p of wybrane) {
    const wartosc = p.wartosc.trim();
    if (p.typ === 'szczep') szczepy.push(wartosc);
    else if (['nazwa', 'rocznik', 'profil'].includes(p.typ)) poleOpisu(p.typ).value = wartosc;
    else s[p.typ] = wartosc;
  }
  if (szczepy.length) s.szczepy = szczepy;
  // Ta sama reguła co w formularzu: region wskazuje kraj.
  const region = wybrane.find((p) => p.typ === 'region');
  if (region && region.kraj) s.kraj = region.kraj;

  if (wybrane.some((p) => p.typ === 'nazwa')) f.czyscBladNazwy();
  s.sprawdzRocznik = true;
  zamknijOpis();
  rozwin(true, f);
  pokazWybory(f);
  f.dopasuj();
  f.planujSzkic();
}

function przygotujOpis() {
  $('opis-zamknij').addEventListener('click', zamknijOpis);
  $('opis-wroc').addEventListener('click', zamknijOpis);
  $('opis-recznie').addEventListener('click', pokazReczny);
  $('opis-rozpoznaj').addEventListener('click', () => { document.activeElement.blur(); rozpoznajOpis($('opis-tekst').value); });
  $('opis-uzupelnij').addEventListener('click', uzupelnijZOpisu);
}
