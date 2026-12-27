// Lista „Chcę spróbować” (D1–D4).
'use strict';

let zakladka = 'wina';   // 'wina' albo 'chce'; nie trafia do historii przeglądarki
let usuwana = null;      // pozycja, o której usunięcie pytamy
let chceZajete = false;  // trwa zapis albo usuwanie
let nowaChce = null;     // otwarty formularz dodawania
let adresyChce = [];     // miniatury na liście
let zegarSzkicuChce = 0;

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
  adresyChce.forEach((a) => URL.revokeObjectURL(a));
  adresyChce = [];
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
    ['Spróbowałem', 'Spróbowałem', () => sprobowalem(pozycja)],
    ['Usuń', 'Usuń z listy', () => pytajOUsuniecieChce(pozycja)],
  ]) {
    const p = element('button', '', napis);
    p.type = 'button';
    p.setAttribute('aria-label', `${etykieta}: ${pozycja.nazwa}`);
    p.addEventListener('click', akcja);
    przyciski.append(p);
  }
  if (!pozycja.miniatura) { li.append(opis, przyciski); return li; }

  li.classList.add('ze-zdjeciem');
  const img = element('img');
  const adres = URL.createObjectURL(new Blob([pozycja.miniatura.dane], { type: pozycja.miniatura.typ }));
  adresyChce.push(adres);
  img.src = adres;
  img.alt = 'Etykieta ' + pozycja.nazwa;
  const prawa = element('div', 'chce-prawa');
  prawa.append(opis, przyciski);
  li.append(img, prawa);
  return li;
}

// Zdjęcie przechodzi do formularza jako kopia. Z listy znika dopiero przy zapisie wpisu.
async function sprobowalem(pozycja) {
  if (otwiera || ekran !== 'lista' || usuwana) return;
  otwiera = true;
  try {
    const zdjecie = (pozycja.zdjecieId && await Baza.zdjecie(pozycja.zdjecieId)) || null;
    const miniatura = (zdjecie && await miniaturaZeZdjecia(zdjecie, MINIATURA)) || pozycja.miniatura || null;
    if (ekran === 'lista' && !usuwana) otworzFormularz({ zListy: { pozycja, zdjecie, miniatura } });
  } catch (blad) {
    console.error(blad);
    alert('Nie udało się otworzyć formularza.');
  } finally {
    otwiera = false;
  }
}

/* ---------- dodawanie (D2) ---------- */

const chceWypelnione = () => ekran === 'chce-dodaj'
  && Boolean($('chce-nazwa').value.trim() || $('chce-notatka').value.trim() || nowaChce.zdjecie || nowaChce.czytaZdjecie);

function czyscBladChce() {
  $('chce-alert').hidden = true;
  $('chce-b-nazwa').hidden = true;
  $('chce-p-nazwa').classList.remove('zle');
  $('chce-nazwa').removeAttribute('aria-invalid');
}

// szkic: formularz przywrócony po zamknięciu aplikacji.
function otworzDodawanieChce(szkic = null) {
  if (ekran !== 'lista' || otwiera) return;
  const obrazy = (szkic && szkic.obrazy) || {};
  nowaChce = {
    id: szkic ? szkic.id : nowyNumer(),
    zdjecie: obrazy.zdjecie || null, miniatura: obrazy.miniatura || null,
    numerZdjecia: 0, czytaZdjecie: false,
    szkicJest: Boolean(szkic), szkicZawsze: Boolean(szkic), szkicZdjecie: obrazy.zdjecie || null,
  };
  $('chce-form').reset();
  if (szkic) {
    $('chce-nazwa').value = szkic.nazwa;
    $('chce-notatka').value = szkic.notatka;
  }
  $('chce-informacja').hidden = !szkic;
  $('chce-blad-foto').hidden = true;
  pokazPodglad('chce-', nowaChce.zdjecie);
  czyscBladChce();
  $('chce-zapisz').disabled = false;
  $('chce-anuluj').disabled = false;
  pokaz('chce-dodaj');
  history.pushState({ e: 'chce-dodaj' }, '');
}

function zamknijDodawanieChce() {
  if (ekran !== 'chce-dodaj') return;
  $('odrzuc').hidden = true;
  porzucNowaChce();
  pokaz('lista');
  if (history.state && history.state.e === 'chce-dodaj') history.back();
}

// Po zapisie i po odrzuceniu: szkic i podgląd nie są już potrzebne.
function porzucNowaChce() {
  clearTimeout(zegarSzkicuChce);
  nowaChce = null;
  pokazPodglad('chce-', null);
  Szkic.chce.usun().catch((blad) => console.error(blad));
}

/* ---------- zdjęcie nowej pozycji ---------- */

async function wybranoZdjecieChce(e) {
  const plik = e.target.files[0];
  e.target.value = '';  // ten sam plik można wybrać jeszcze raz
  if (!plik || !nowaChce || chceZajete) return;

  const ta = nowaChce;
  const numer = ++ta.numerZdjecia;
  const aktualne = () => nowaChce === ta && numer === ta.numerZdjecia;
  ta.czytaZdjecie = true;
  $('chce-zapisz').disabled = true;
  $('chce-blad-foto').hidden = true;
  $('chce-foto-opis').textContent = 'Wczytuję…';
  try {
    const { duze, male } = await obrazyZPliku(plik, miniaturaListy);
    if (!aktualne()) return;
    ta.zdjecie = duze;
    ta.miniatura = male;
  } catch (blad) {
    console.error(blad);
    if (aktualne()) $('chce-blad-foto').hidden = false;
  } finally {
    if (aktualne()) {
      ta.czytaZdjecie = false;
      $('chce-zapisz').disabled = false;
      pokazPodglad('chce-', ta.zdjecie);
      zapiszSzkicChce();
    }
  }
}

/* ---------- szkic nowej pozycji ---------- */

function planujSzkicChce() {
  clearTimeout(zegarSzkicuChce);
  zegarSzkicuChce = setTimeout(() => zapiszSzkicChce(), 400);
}

// zawsze = true: zapisz także pusty formularz (przed aparatem i galerią).
function zapiszSzkicChce(zawsze) {
  clearTimeout(zegarSzkicuChce);
  if (!nowaChce || chceZajete) return;
  const ta = nowaChce;
  if (zawsze) ta.szkicZawsze = true;
  if (!ta.szkicZawsze && !chceWypelnione()) {
    if (ta.szkicJest) { ta.szkicJest = false; Szkic.chce.usun().catch((blad) => console.error(blad)); }
    return;
  }
  // Zdjęcie jest duże, więc zapisujemy je tylko po zmianie.
  const obrazy = !ta.szkicJest || ta.szkicZdjecie !== ta.zdjecie ? { zdjecie: ta.zdjecie, miniatura: ta.miniatura } : undefined;
  ta.szkicJest = true;
  ta.szkicZdjecie = ta.zdjecie;
  Szkic.chce.zapisz({ id: ta.id, nazwa: $('chce-nazwa').value, notatka: $('chce-notatka').value }, obrazy)
    .catch((blad) => { ta.szkicJest = false; console.error(blad); });
}

// Po uruchomieniu, gdy nie wrócił formularz wina.
async function przywrocSzkicChce() {
  if (ekran !== 'lista') return;
  const szkic = await Szkic.chce.wczytaj();
  if (!szkic) return;
  // Pozycja zdążyła się zapisać przed zamknięciem aplikacji.
  if (await Baza.chcePozycja(szkic.id)) { await Szkic.chce.usun(); return; }
  if (ekran !== 'lista') return;
  ustawZakladke('chce');
  otworzDodawanieChce(szkic);
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') zapiszSzkicChce(); });
window.addEventListener('pagehide', () => zapiszSzkicChce());

/* ---------- zapis ---------- */

async function zapiszChce(e) {
  e.preventDefault();
  if (chceZajete || ekran !== 'chce-dodaj' || nowaChce.czytaZdjecie) return;
  czyscBladChce();
  const nazwa = $('chce-nazwa').value.trim();
  if (!nazwa) {
    $('chce-b-nazwa').hidden = false;
    $('chce-p-nazwa').classList.add('zle');
    $('chce-nazwa').setAttribute('aria-invalid', 'true');
    return;
  }
  chceZajete = true;
  clearTimeout(zegarSzkicuChce);
  $('chce-zapisz').disabled = true;
  $('chce-anuluj').disabled = true;
  const { id, zdjecie, miniatura } = nowaChce;
  const pozycja = { id, nazwa, notatka: $('chce-notatka').value.trim(), utworzono: new Date().toISOString() };
  // Bez zdjęcia pozycja ma taki sam układ jak w v1.8.
  if (zdjecie) Object.assign(pozycja, { zdjecieId: id, miniatura });
  try {
    await Baza.dodajChce(pozycja, zdjecie && { ...zdjecie, id });
  } catch (blad) {
    console.error(blad);
    $('chce-alert').textContent = blad && blad.name === 'QuotaExceededError'
      ? 'Nie zapisano. Brakuje miejsca na telefonie.'
      : 'Nie zapisano. Spróbuj jeszcze raz.';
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
  $('opis-usun-chce').textContent = (pozycja.zdjecieId ? 'Pozycja, notatka i zdjęcie' : 'Pozycja i notatka') + ' znikną. Tego nie da się cofnąć.';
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
    porzucNowaChce();
    pokaz('lista');
  }
  return true;
}

function przygotujChce() {
  $('z-wina').addEventListener('click', () => ustawZakladke('wina'));
  $('z-chce').addEventListener('click', () => ustawZakladke('chce'));
  $('chce-dodaj').addEventListener('click', () => otworzDodawanieChce());
  $('chce-anuluj').addEventListener('click', () => {
    if (chceWypelnione()) pytajOOdrzucenie();
    else zamknijDodawanieChce();
  });
  $('chce-form').addEventListener('submit', zapiszChce);
  $('chce-form').addEventListener('input', planujSzkicChce);
  for (const [przycisk, pole] of [['chce-foto-przycisk', 'chce-aparat'], ['chce-foto-galeria', 'chce-foto']]) {
    // Telefon może zamknąć aplikację, gdy otwarty jest aparat albo galeria.
    $(przycisk).addEventListener('click', () => { zapiszSzkicChce(true); $(pole).click(); });
    $(pole).addEventListener('change', wybranoZdjecieChce);
  }
  $('chce-nazwa').addEventListener('input', czyscBladChce);
  $('chce-usun-tak').addEventListener('click', usunZListy);
  $('chce-usun-nie').addEventListener('click', schowajUsuwanieChce);
}
