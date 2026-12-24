// Lista „Chcę spróbować” (D1–D4).
'use strict';

let zakladka = 'wina';   // 'wina' albo 'chce'; nie trafia do historii przeglądarki
let usuwana = null;      // pozycja, o której usunięcie pytamy
let chceZajete = false;  // trwa zapis albo usuwanie

function ustawZakladke(nazwa) {
  zakladka = nazwa;
  const chce = nazwa === 'chce';
  $('widok-wina').hidden = chce;
  $('widok-chce').hidden = !chce;
  $('dodaj').hidden = chce;
  $('chce-dodaj').hidden = !chce;
  $('szukanie').hidden = chce || karty.length === 0;
  $('ustawienia').hidden = chce;
  for (const [id, wybrana] of [['z-wina', !chce], ['z-chce', chce]]) {
    if (wybrana) $(id).setAttribute('aria-current', 'page');
    else $(id).removeAttribute('aria-current');
  }
}

async function pokazChce() {
  const pozycje = await Baza.chce();
  pozycje.sort((a, b) => b.utworzono.localeCompare(a.utworzono));
  $('chce-lista').replaceChildren(...pozycje.map(kartaChce));
  $('chce-pusto').hidden = pozycje.length > 0;
}

function kartaChce(pozycja) {
  const li = element('li', 'chce');
  const opis = element('div');
  opis.append(element('b', '', pozycja.nazwa));
  if (pozycja.notatka) opis.append(element('span', '', pozycja.notatka));

  const przyciski = element('div', 'chce-przyciski');
  for (const [napis, etykieta, akcja] of [
    ['Spróbowałem', 'Spróbowałem', () => { if (ekran === 'lista' && !usuwana) otworzFormularz({ zListy: pozycja }); }],
    ['Usuń', 'Usuń z listy', () => pytajOUsuniecieChce(pozycja)],
  ]) {
    const p = element('button', '', napis);
    p.type = 'button';
    p.setAttribute('aria-label', `${etykieta}: ${pozycja.nazwa}`);
    p.addEventListener('click', akcja);
    przyciski.append(p);
  }
  li.append(opis, przyciski);
  return li;
}

/* ---------- dodawanie (D2) ---------- */

const chceWypelnione = () => ekran === 'chce-dodaj'
  && Boolean($('chce-nazwa').value.trim() || $('chce-notatka').value.trim());

function czyscBladChce() {
  $('chce-alert').hidden = true;
  $('chce-b-nazwa').hidden = true;
  $('chce-p-nazwa').classList.remove('zle');
  $('chce-nazwa').removeAttribute('aria-invalid');
}

function otworzDodawanieChce() {
  if (ekran !== 'lista') return;
  $('chce-form').reset();
  czyscBladChce();
  $('chce-zapisz').disabled = false;
  $('chce-anuluj').disabled = false;
  pokaz('chce-dodaj');
  history.pushState({ e: 'chce-dodaj' }, '');
}

function zamknijDodawanieChce() {
  if (ekran !== 'chce-dodaj') return;
  $('odrzuc').hidden = true;
  pokaz('lista');
  if (history.state && history.state.e === 'chce-dodaj') history.back();
}

async function zapiszChce(e) {
  e.preventDefault();
  if (chceZajete || ekran !== 'chce-dodaj') return;
  czyscBladChce();
  const nazwa = $('chce-nazwa').value.trim();
  if (!nazwa) {
    $('chce-b-nazwa').hidden = false;
    $('chce-p-nazwa').classList.add('zle');
    $('chce-nazwa').setAttribute('aria-invalid', 'true');
    return;
  }
  chceZajete = true;
  $('chce-zapisz').disabled = true;
  $('chce-anuluj').disabled = true;
  try {
    await Baza.dodajChce({
      id: nowyNumer(), nazwa, notatka: $('chce-notatka').value.trim(), utworzono: new Date().toISOString(),
    });
  } catch (blad) {
    console.error(blad);
    $('chce-alert').textContent = 'Nie zapisano. Spróbuj jeszcze raz.';
    $('chce-alert').hidden = false;
    $('chce-zapisz').disabled = false;
    $('chce-anuluj').disabled = false;
    chceZajete = false;
    return;
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  try { await pokazChce(); } catch (blad) { console.error(blad); }
  chceZajete = false;
  zamknijDodawanieChce();
  $('widok-chce').scrollTop = 0;
}

/* ---------- usuwanie (D4) ---------- */

function pytajOUsuniecieChce(pozycja) {
  if (ekran !== 'lista' || usuwana) return;
  usuwana = pozycja;
  $('tytul-usun-chce').textContent = `Usunąć „${pozycja.nazwa}” z listy?`;
  $('blad-usun-chce').hidden = true;
  $('chce-usun-tak').disabled = false;
  $('chce-usun-nie').disabled = false;
  $('potwierdz-chce').hidden = false;
  $('chce-usun-nie').focus();
  history.pushState({ e: 'usun-chce' }, '');
}

function schowajUsuwanieChce() {
  if (!usuwana) return;  // drugie dotknięcie nie może cofnąć dalej
  usuwana = null;
  $('potwierdz-chce').hidden = true;
  if (history.state && history.state.e === 'usun-chce') history.back();
}

async function usunZListy() {
  if (chceZajete || !usuwana) return;
  chceZajete = true;
  $('chce-usun-tak').disabled = true;
  $('chce-usun-nie').disabled = true;
  try {
    await Baza.usunChce(usuwana.id);
  } catch (blad) {
    console.error(blad);
    chceZajete = false;
    $('chce-usun-tak').disabled = false;
    $('chce-usun-nie').disabled = false;
    $('blad-usun-chce').hidden = false;
    return;
  }
  try { await pokazChce(); } catch (blad) { console.error(blad); }
  chceZajete = false;
  schowajUsuwanieChce();
}

/* ---------- przycisk „wstecz” ---------- */

// Zwraca true, gdy go obsłużył.
function chceWstecz(cel) {
  // „Naprzód” nie otwiera ponownie zamkniętego okna.
  if (cel === 'usun-chce' || cel === 'chce-dodaj') {
    if (ekran === 'lista' && !usuwana) { history.back(); return true; }
  }
  if (usuwana && cel !== 'usun-chce') {
    // W trakcie usuwania okno zostaje do końca.
    if (!chceZajete) { usuwana = null; $('potwierdz-chce').hidden = true; }
    return true;
  }
  if (ekran !== 'chce-dodaj') return false;
  if (!$('odrzuc').hidden) {
    $('odrzuc').hidden = true;
    history.pushState({ e: 'chce-dodaj' }, '');
  } else if (chceZajete || chceWypelnione()) {
    history.pushState({ e: 'chce-dodaj' }, '');
    if (!chceZajete) pytajOOdrzucenie();
  } else {
    pokaz('lista');
  }
  return true;
}

function przygotujChce() {
  $('z-wina').addEventListener('click', () => ustawZakladke('wina'));
  $('z-chce').addEventListener('click', () => ustawZakladke('chce'));
  $('chce-dodaj').addEventListener('click', otworzDodawanieChce);
  $('chce-anuluj').addEventListener('click', () => {
    if (chceWypelnione()) pytajOOdrzucenie();
    else zamknijDodawanieChce();
  });
  $('chce-form').addEventListener('submit', zapiszChce);
  $('chce-nazwa').addEventListener('input', czyscBladChce);
  $('chce-usun-tak').addEventListener('click', usunZListy);
  $('chce-usun-nie').addEventListener('click', schowajUsuwanieChce);
}
