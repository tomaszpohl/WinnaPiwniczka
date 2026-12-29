// „Własne pozycje”: kraje, regiony i szczepy dodane przez właściciela. Lista, poprawianie nazwy i usuwanie.
// Gotowych pozycji (listy.js) nie ma na tym ekranie, więc nie da się ich poprawić ani usunąć.
'use strict';

let poprawiana = null;       // otwarta pozycja: { id, typ, nazwa, kraj }
let wlasneZajete = false;    // trwa zapis albo usuwanie
let przewiniecieWlasnych = 0;

const GRUPY_WLASNYCH = [['kraj', 'Kraje'], ['region', 'Regiony'], ['szczep', 'Szczepy']];
const LISTA_WLASNYCH = { kraj: 'krajów', region: 'regionów', szczep: 'szczepów' };
const POZIOMY_WLASNYCH = ['ustawienia', 'wlasne', 'popraw', 'usun-wlasna'];  // kolejne kroki w historii przeglądarki

const zwyklaNazwa = (t) => (t || '').trim().replace(/\s+/g, ' ');
const taSama = (a, b) => taSamaNazwa(a || '', b || '');
// 1 zapis, 4 zapisy, 12 zapisów
function ileZapisow(n) {
  const zapisy = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
  return `${n} ${n === 1 ? 'zapis' : zapisy ? 'zapisy' : 'zapisów'}`;
}

/* ---------- które zapisy i pozycje się zmieniają (bez zapisywania) ---------- */

// Ten sam region może być w dwóch krajach, więc nazwa nie wystarcza.
// Wino bez kraju należy do regionu z krajem tylko wtedy, gdy na listach nie ma innego regionu o tej nazwie.
function regionPasuje(pozycja, krajWina, wszystkie) {
  const inne = wszystkie.filter((w) => w.typ === 'region' && w.id !== pozycja.id && taSama(w.nazwa, pozycja.nazwa));
  if (!pozycja.kraj) return !krajWina || !inne.some((w) => taSama(w.kraj, krajWina));
  if (krajWina) return taSama(krajWina, pozycja.kraj);
  const gotowe = Object.entries(REGIONY).filter(([, r]) => r.some((n) => taSama(n, pozycja.nazwa))).map(([k]) => k);
  return [...gotowe, ...inne.map((w) => w.kraj)].every((k) => taSama(k, pozycja.kraj));
}

function wPozycji(pozycja, wino, wszystkie) {
  if (pozycja.typ === 'kraj') return taSama(wino.kraj, pozycja.nazwa);
  if (pozycja.typ === 'szczep') return (wino.szczepy || []).some((s) => taSama(s, pozycja.nazwa));
  return taSama(wino.region, pozycja.nazwa) && regionPasuje(pozycja, wino.kraj, wszystkie);
}

const zapisyPozycji = (pozycja, wszystkie, zapisy) => zapisy.filter((w) => wPozycji(pozycja, w, wszystkie));

// Pozycja z listy, z którą połączy się poprawiana: { nazwa, kraj } albo null. Regiony tylko w tym samym kraju.
// Region bez kraju łączy się, gdy taka nazwa jest na listach w jednym kraju.
function pozycjaDocelowa(pozycja, nazwa, wszystkie) {
  const inne = wszystkie.filter((w) => w.typ === pozycja.typ && w.id !== pozycja.id);
  if (pozycja.typ === 'region') {
    // regiony() porównuje kraj co do znaku, a przy regionie może mieć inną pisownię, więc najpierw ją wyrównujemy.
    const kraj = Object.keys(REGIONY).find((k) => taSama(k, pozycja.kraj)) || pozycja.kraj;
    const takie = regiony(kraj, inne.map((w) => (taSama(w.kraj, kraj) ? { ...w, kraj } : w))).filter((r) => taSama(r.nazwa, nazwa));
    const cel = takie.find((r) => !r.kraj) || (takie.length === 1 || (kraj && takie.length) ? takie[0] : null);
    // Własny region bez kraju regiony() pokazuje z krajem gotowego, więc bez tego powstałby drugi taki sam.
    return cel || (!kraj && inne.find((w) => !w.kraj && taSama(w.nazwa, nazwa))) || null;
  }
  const gotowe = pozycja.typ === 'kraj' ? Object.keys(REGIONY) : SZCZEPY;
  const znaleziona = [...inne.map((w) => w.nazwa), ...gotowe].find((n) => taSama(n, nazwa));
  return znaleziona ? { nazwa: znaleziona, kraj: '' } : null;
}

// Region połączył się z „cel”: z własnych takich samych zostaje jeden, z podaną pisownią kraju.
// Zwraca { zostaje, usun }; zostaje = null, gdy jest tylko na gotowej liście.
function jedenRegion(cel, kraj, inne) {
  const takie = inne.filter((w) => w.typ === 'region' && taSama(w.nazwa, cel.nazwa) && taSama(w.kraj, cel.kraj));
  const zostaje = takie.find((w) => w.nazwa === cel.nazwa) || takie[0];
  return { zostaje: zostaje ? { ...zostaje, kraj: kraj || zostaje.kraj } : null, usun: takie.filter((w) => w !== zostaje).map((w) => w.id) };
}

// Nowa nazwa trafia na miejsce starej. Drugi raz ten sam szczep odpada, reszta zostaje w tej samej kolejności.
function zmienSzczep(szczepy, stary, nowy) {
  const zmienione = szczepy.map((s) => (taSama(s, stary) ? nowy : s));
  return zmienione.filter((s, i) => !taSama(s, nowy) || zmienione.findIndex((x) => taSama(x, nowy)) === i);
}

// Zapisy to wina, pozycje „Chcę spróbować” i butelki razem (61.7). Zapis sprzed v2.4 może nie mieć tych pól.
// Cała poprawka naraz: to samo liczy ekran przed zapisem i baza w trakcie zapisu.
function policzPoprawke(wszystkie, zapisy, id, wpisana, teraz = '') {
  const pozycja = wszystkie.find((w) => w.id === id);
  const nazwa = zwyklaNazwa(wpisana);
  if (!pozycja || !nazwa || nazwa === pozycja.nazwa) return null;
  const { typ } = pozycja;
  let cel = pozycjaDocelowa(pozycja, nazwa, wszystkie);
  // Region, który zostaje, i wina z uzupełnionym krajem dostają tę samą pisownię kraju: z listy krajów.
  const krajZListy = typ === 'region' && cel && cel.kraj && pozycjaDocelowa({ typ: 'kraj' }, cel.kraj, wszystkie);
  if (krajZListy) cel = { ...cel, kraj: krajZListy.nazwa };
  const nowa = cel ? cel.nazwa : nazwa;
  const poprawiony = new Map(zapisy.map((w) => [w.id, w]));
  const zmien = (wino, pola) => poprawiony.set(wino.id, { ...poprawiony.get(wino.id), ...pola });
  const wynik = { cel, nowa, wlasne: [], usunWlasne: [], regiony: 0, polaczone: 0, dostanaKraj: 0, bezZmian: 0 };

  let dotyczy = zapisyPozycji(pozycja, wszystkie, zapisy);
  if (typ === 'region') {
    // Region bez kraju łączony z regionem, który ma kraj: wino z innym krajem do niego nie pasuje, a puste pole „Kraj” się uzupełnia (55.11).
    const krajCelu = !pozycja.kraj && cel ? cel.kraj : '';
    const pasujace = dotyczy.filter((w) => !krajCelu || !w.kraj || taSama(w.kraj, krajCelu));
    wynik.bezZmian = dotyczy.length - pasujace.length
      + (pozycja.kraj ? zapisy.filter((w) => !w.kraj && taSama(w.region, pozycja.nazwa) && !dotyczy.includes(w)).length : 0);
    dotyczy = pasujace;
    for (const w of dotyczy) {
      const uzupelnij = krajCelu && !w.kraj;
      if (uzupelnij) wynik.dostanaKraj++;
      zmien(w, uzupelnij ? { region: nowa, kraj: krajCelu } : { region: nowa });
    }
    if (cel) {
      const { zostaje, usun } = jedenRegion(cel, krajZListy ? cel.kraj : '', wszystkie.filter((w) => w.id !== id));
      wynik.usunWlasne.push(...usun);
      if (zostaje && !wszystkie.some((w) => w.id === zostaje.id && w.kraj === zostaje.kraj)) wynik.wlasne.push(zostaje);
    }
  } else if (typ === 'szczep') {
    for (const w of dotyczy) zmien(w, { szczepy: zmienSzczep(w.szczepy, pozycja.nazwa, nowa) });
  } else {
    for (const w of dotyczy) zmien(w, { kraj: nowa });
    // Własne regiony idą za krajem. Gdy pod nową nazwą jest już taki region, łączą się, także gdy nie ma jej na liście krajów (60.2).
    const jego = wszystkie.filter((x) => x.typ === 'region' && x.kraj && taSama(x.kraj, pozycja.nazwa));
    const razem = new Map(wszystkie.filter((x) => x.typ === 'region' && !jego.includes(x)).map((x) => [x.id, x]));  // już pod właściwym krajem
    const zmienione = new Set();
    wynik.regiony = jego.length;
    for (const r of jego) {
      const celRegionu = pozycjaDocelowa({ ...r, kraj: nowa }, r.nazwa, [...razem.values()]);
      if (!celRegionu) {
        razem.set(r.id, { ...r, kraj: nowa });
        zmienione.add(r.id);
        continue;
      }
      const { zostaje, usun } = jedenRegion(celRegionu, nowa, [...razem.values()]);
      for (const x of [r.id, ...usun]) { razem.delete(x); zmienione.delete(x); wynik.usunWlasne.push(x); }
      if (zostaje && zostaje.kraj !== razem.get(zostaje.id).kraj) { razem.set(zostaje.id, zostaje); zmienione.add(zostaje.id); }
      for (const w of dotyczy) if (taSama(w.region, r.nazwa)) zmien(w, { region: celRegionu.nazwa });
    }
    wynik.polaczone = wynik.usunWlasne.length;
    wynik.wlasne.push(...[...zmienione].map((x) => razem.get(x)));
  }
  if (cel) wynik.usunWlasne.push(id);
  else wynik.wlasne.push({ ...pozycja, nazwa });

  wynik.ile = dotyczy.length;
  // Nową datę zmiany dostaje tylko zapis, w którym coś się naprawdę zmieniło. Inne pola i zdjęcia zostają.
  const inny = (a, b) => a.kraj !== b.kraj || a.region !== b.region || (a.szczepy || []).join('\n') !== (b.szczepy || []).join('\n');
  wynik.zapisy = zapisy.filter((w) => inny(w, poprawiony.get(w.id))).map((w) => ({ ...poprawiony.get(w.id), zmieniono: teraz }));
  return wynik;
}

// Własny kraj znika razem ze swoimi własnymi regionami (55.8). Zapisy się nie zmieniają.
function policzUsuniecie(wszystkie, id) {
  const pozycja = wszystkie.find((w) => w.id === id);
  if (!pozycja) return null;
  const krajZostaje = pozycja.typ !== 'kraj' || pozycjaDocelowa(pozycja, pozycja.nazwa, wszystkie);
  const jegoRegiony = krajZostaje ? [] : wszystkie.filter((w) => w.typ === 'region' && w.kraj && taSama(w.kraj, pozycja.nazwa));
  return { zapisy: [], wlasne: [], usunWlasne: [id, ...jegoRegiony.map((w) => w.id)], regiony: jegoRegiony.length };
}

/* ---------- lista ---------- */

const wszystkieZapisy = () => [...karty.map((k) => k.wino), ...pozycjeChce, ...butelki];

function pokazLiczbeWlasnych() {
  $('ile-wlasnych').textContent = `Kraje, regiony i szczepy dodane przez Ciebie: ${wlasne.length}`;
}

function wierszWlasnej(pozycja) {
  const przycisk = element('button', 'otworz wlasna');
  przycisk.type = 'button';
  const opis = element('span');
  const ile = ileZapisow(zapisyPozycji(pozycja, wlasne, wszystkieZapisy()).length);
  opis.append(
    element('b', '', pozycja.nazwa),
    element('small', '', pozycja.typ === 'region' ? `${pozycja.kraj || 'Bez kraju'} · ${ile}` : ile),
  );
  const znak = element('i', '', '›');
  znak.setAttribute('aria-hidden', 'true');
  przycisk.append(opis, znak);
  przycisk.addEventListener('click', () => otworzPoprawianie(pozycja));
  return przycisk;
}

function rysujWlasne() {
  $('wlasne-grupy').replaceChildren(...GRUPY_WLASNYCH.map(([typ, tytul]) => {
    const pozycje = wlasneTypu(typ).sort(poPolsku);
    if (!pozycje.length) return '';
    const grupa = element('section', 'wlasne-grupa');
    grupa.append(element('h2', '', tytul), ...pozycje.map(wierszWlasnej));
    return grupa;
  }));
  $('wlasne-pusto').hidden = wlasne.length > 0;
  $('wlasne-podpowiedz').hidden = wlasne.length === 0;
  $('wlasne-tresc').classList.toggle('na-dole', wlasne.length > 0);
  pokazLiczbeWlasnych();
}

function otworzWlasne() {
  if (ekran !== 'ustawienia' || kopiaPracuje) return;
  rysujWlasne();
  pokaz('wlasne');
  $('wlasne-tresc').scrollTop = 0;
  history.pushState({ e: 'wlasne' }, '');
}

function wrocDoUstawien() {
  if (ekran !== 'wlasne') return;
  pokaz('ustawienia');
  cofnij();
}

/* ---------- poprawianie ---------- */

const nazwaZmieniona = () => ekran === 'popraw' && zwyklaNazwa($('wl-nazwa').value) !== poprawiana.nazwa;

function otworzPoprawianie(pozycja) {
  if (ekran !== 'wlasne') return;
  przewiniecieWlasnych = $('wlasne-tresc').scrollTop;
  poprawiana = pozycja;
  wlasneZajete = false;
  $('tytul-popraw').textContent = 'Popraw ' + pozycja.typ;
  $('wl-teraz').textContent = `Teraz: „${pozycja.nazwa}”`;
  $('wl-kraj').textContent = pozycja.kraj ? 'Kraj: ' + pozycja.kraj : 'Bez kraju';
  $('wl-kraj').hidden = pozycja.typ !== 'region';
  $('wl-nazwa').value = pozycja.nazwa;
  $('wl-alert').hidden = true;
  zajmijWlasne(false);
  pokaz('popraw');
  $('wl-form').scrollTop = 0;
  wpisanoNazwe();
  history.pushState({ e: 'popraw' }, '');
}

function bladNazwy(jest) {
  $('wl-b-nazwa').hidden = !jest;
  $('wl-p-nazwa').classList.toggle('zle', jest);
  if (jest) $('wl-nazwa').setAttribute('aria-invalid', 'true');
  else $('wl-nazwa').removeAttribute('aria-invalid');
}

function wpisanoNazwe(pisane = null) {
  bladNazwy(false);
  pokazSkutki();
  dopasujPola($('wl-form'), ['wl-nazwa'], pisane);
}

// Co się stanie po „Zapisz”. Zmienia się od razu przy pisaniu.
function pokazSkutki() {
  const zapisy = wszystkieZapisy();
  const { id, typ, nazwa } = poprawiana;
  const p = policzPoprawke(wlasne, zapisy, id, $('wl-nazwa').value);
  const ile = p ? p.ile : zapisyPozycji(poprawiana, wlasne, zapisy).length;
  const jegoRegiony = p ? p.regiony : typ === 'kraj' ? wlasneTypu('region').filter((r) => r.kraj && taSama(r.kraj, nazwa)).length : 0;
  const zdania = p && p.cel ? [
    `Po „Zapisz” obie pozycje się połączą, a „${nazwa}” zniknie. Nową nazwę dostaną wina, butelki i „Chcę spróbować”, razem zapisów: ${ile}.`,
    p.dostanaKraj && `Zapisy bez kraju dostaną też kraj: ${p.cel.kraj}.`,
  ] : [`Po „Zapisz” nazwa zmieni się na liście${ile ? ', w winach, butelkach i „Chcę spróbować”' : ''}.`];
  if (jegoRegiony) zdania.push(`Zmieni się też kraj przy własnych regionach: ${jegoRegiony}.`);
  if (p && p.polaczone) zdania.push(`Takie same regiony się połączą: ${p.polaczone}.`);
  if (p && (p.cel || p.polaczone)) zdania.push('Tego nie da się cofnąć.');
  $('wl-skutki-tytul').textContent = p && p.cel ? `„${p.cel.nazwa}” już jest na liście.` : `Zapisy z tą nazwą: ${ile}.`;
  $('wl-skutki-tekst').textContent = ' ' + zdania.filter(Boolean).join(' ');
  $('wl-bez-zmian').hidden = !(p && p.bezZmian);
  $('wl-bez-zmian').textContent = p && p.bezZmian ? `Bez zmian zostaną zapisy z tym regionem, które nie mają kraju albo mają inny. Razem: ${p.bezZmian}.` : '';
}

function zajmijWlasne(tak) {
  wlasneZajete = tak;
  for (const id of ['wl-zapisz', 'wl-anuluj', 'wl-usun', 'wl-usun-tak', 'wl-usun-nie']) $(id).disabled = tak;
}

// Zapis poprawki albo usunięcia, a potem odświeżenie trzech zakładek i własnych pozycji. Zwraca błąd albo null.
async function zapiszWlasne(licz) {
  zajmijWlasne(true);
  try {
    await Baza.zmienWlasne(licz);
  } catch (blad) {
    console.error(blad);
    zajmijWlasne(false);
    return blad || new Error('Zapis przerwany');
  }
  try {
    wlasne = await Baza.wlasne();
    await pokazListe();
    await pokazChce();
    await pokazDom();
  } catch (blad) { console.error(blad); }
  return null;
}

async function zapiszNazwe(e) {
  e.preventDefault();
  if (wlasneZajete || ekran !== 'popraw' || !$('potwierdz-wlasna').hidden || !$('odrzuc').hidden) return;
  $('wl-alert').hidden = true;
  const nazwa = $('wl-nazwa').value;
  if (!zwyklaNazwa(nazwa)) { bladNazwy(true); return; }
  if (!nazwaZmieniona()) { zamknijPoprawianie(); return; }
  const { id } = poprawiana;
  const teraz = new Date().toISOString();
  const blad = await zapiszWlasne((lista, zapisy) => policzPoprawke(lista, zapisy, id, nazwa, teraz));
  if (blad) {
    $('wl-alert').textContent = blad.name === 'QuotaExceededError' ? 'Nie zapisano. Brakuje miejsca na telefonie.' : 'Nie zapisano. Spróbuj jeszcze raz.';
    $('wl-alert').hidden = false;
    $('wl-form').scrollTop = 0;
    return;
  }
  wlasneZajete = false;
  zamknijPoprawianie();
}

function pokazWlasnePonownie() {
  poprawiana = null;
  $('odrzuc').hidden = true;
  $('potwierdz-wlasna').hidden = true;
  rysujWlasne();
  pokaz('wlasne');
  $('wlasne-tresc').scrollTop = przewiniecieWlasnych;
}

function zamknijPoprawianie() {
  if (ekran !== 'popraw' || wlasneZajete) return;
  pokazWlasnePonownie();
  cofnij();
}

/* ---------- usuwanie ---------- */

function pytajOUsuniecieWlasnej() {
  if (ekran !== 'popraw' || wlasneZajete || !$('potwierdz-wlasna').hidden || !$('odrzuc').hidden) return;
  pominDrugieDotkniecie();  // czerwony przycisk w pytaniu leży prawie w tym samym miejscu
  document.activeElement.blur();
  const { id, typ, nazwa } = poprawiana;
  const razem = zapisyPozycji(poprawiana, wlasne, wszystkieZapisy()).length;
  const { regiony: ile } = policzUsuniecie(wlasne, id);
  $('tytul-usun-wlasna').textContent = `Usunąć „${nazwa}” z listy?`;
  $('opis-usun-wlasna').textContent = ile
    ? `Kraj zniknie z listy, a razem z nim jego własne regiony: ${ile}. Wina, butelki i „Chcę spróbować” zachowają nazwy kraju i regionów (razem zapisów: ${razem}).`
    : `Pozycja zniknie tylko z listy ${LISTA_WLASNYCH[typ]}. Wina, butelki i „Chcę spróbować” zachowają tę nazwę (razem zapisów: ${razem}).`;
  $('blad-usun-wlasna').hidden = true;
  $('potwierdz-wlasna').hidden = false;
  $('wl-usun-nie').focus();
  history.pushState({ e: 'usun-wlasna' }, '');
}

function anulujUsuniecieWlasnej() {
  if ($('potwierdz-wlasna').hidden || wlasneZajete) return;
  $('potwierdz-wlasna').hidden = true;
  cofnij();
}

async function usunWlasna() {
  if (wlasneZajete || $('potwierdz-wlasna').hidden) return;
  const { id } = poprawiana;
  const blad = await zapiszWlasne((lista) => policzUsuniecie(lista, id));
  if (blad) { $('blad-usun-wlasna').hidden = false; return; }
  wlasneZajete = false;
  pokazWlasnePonownie();
  cofnij(2);  // pytanie i poprawianie
}

/* ---------- przycisk „wstecz” ---------- */

// Dopisuje do historii brakujące kroki, gdy „wstecz” cofnęło dalej, niż ma być na ekranie.
function przywrocKroki(cel, ostatni) {
  for (const krok of POZIOMY_WLASNYCH.slice(POZIOMY_WLASNYCH.indexOf(cel) + 1, POZIOMY_WLASNYCH.indexOf(ostatni) + 1)) history.pushState({ e: krok }, '');
}

// Zwraca true, gdy go obsłużył.
function wlasneWstecz(cel) {
  const pytanie = !$('potwierdz-wlasna').hidden;
  const naEkranie = pytanie ? 'usun-wlasna' : ekran;
  const krokCelu = POZIOMY_WLASNYCH.indexOf(cel);
  // „Naprzód” nie otwiera ponownie zamkniętego ekranu ani okna.
  if (krokCelu > 0 && krokCelu > POZIOMY_WLASNYCH.indexOf(naEkranie)) { history.back(); return true; }
  if (ekran !== 'wlasne' && ekran !== 'popraw') return false;
  if (cel === naEkranie) return true;
  // W trakcie zapisu wszystko zostaje do końca.
  if (wlasneZajete) przywrocKroki(cel, naEkranie);
  else if (pytanie) {
    $('potwierdz-wlasna').hidden = true;
    przywrocKroki(cel, 'popraw');
  } else if (ekran === 'popraw' && (!$('odrzuc').hidden || nazwaZmieniona())) {
    przywrocKroki(cel, 'popraw');
    if ($('odrzuc').hidden) pytajOOdrzucenie();
    else $('odrzuc').hidden = true;
  } else if (ekran === 'popraw') {
    przywrocKroki(cel, 'wlasne');
    pokazWlasnePonownie();
  } else {
    przywrocKroki(cel, 'ustawienia');
    pokaz('ustawienia');
  }
  return true;
}

function przygotujWlasne() {
  $('do-wlasnych').addEventListener('click', otworzWlasne);
  $('do-ustawien').addEventListener('click', wrocDoUstawien);
  $('wl-anuluj').addEventListener('click', () => {
    if (ekran !== 'popraw' || wlasneZajete) return;
    if (nazwaZmieniona()) pytajOOdrzucenie();
    else zamknijPoprawianie();
  });
  $('wl-form').addEventListener('submit', zapiszNazwe);
  $('wl-nazwa').addEventListener('input', (e) => { jednaLinia(e.target, e); wpisanoNazwe(e.target); });
  $('wl-usun').addEventListener('click', pytajOUsuniecieWlasnej);
  $('wl-usun-tak').addEventListener('click', usunWlasna);
  $('wl-usun-nie').addEventListener('click', anulujUsuniecieWlasnej);
}
