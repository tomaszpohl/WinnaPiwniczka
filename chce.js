// Lista „Chcę spróbować”: karty, dodawanie, edycja i usuwanie.
'use strict';

let zakladka = 'wina';   // 'wina', 'chce' albo 'dom'; nie trafia do historii przeglądarki
let usuwana = null;      // pozycja, o której usunięcie pytamy
let chceZajete = false;  // trwa zapis albo usuwanie
let nowaChce = null;     // otwarty formularz: dodawanie albo edycja (wtedy ma „oryginal”)
let pozycjeChce = [];    // pozycje na liście, od najnowszej
let przewiniecieChce = 0;
let doOtwarciaChce = null;  // wpis albo pozycja z podpowiedzi, czeka na „Odrzuć zmiany”
let adresyChce = [];     // miniatury na liście
let zegarSzkicuChce = 0;

function ustawZakladke(nazwa) {
  zakladka = nazwa;
  for (const [ta, dodaj] of [['wina', 'dodaj'], ['chce', 'chce-dodaj'], ['dom', 'dom-dodaj']]) {
    $('widok-' + ta).hidden = nazwa !== ta;
    $(dodaj).hidden = nazwa !== ta;
    if (nazwa === ta) $('z-' + ta).setAttribute('aria-current', 'page');
    else $('z-' + ta).removeAttribute('aria-current');
  }
  $('szukanie').hidden = nazwa !== 'wina' || karty.length === 0;
  $('ustawienia').hidden = nazwa !== 'wina';
}

async function pokazChce() {
  const pozycje = await Baza.chce();
  pozycje.sort((a, b) => b.utworzono.localeCompare(a.utworzono));
  adresyChce.forEach((a) => URL.revokeObjectURL(a));
  adresyChce = [];
  $('chce-lista').replaceChildren(...pozycje.map(kartaChce));
  $('chce-pusto').hidden = pozycje.length > 0;
  pozycjeChce = pozycje;
  pokazPasekKopii();
}

function kartaChce(pozycja) {
  const li = element('li', 'chce');
  const opis = element('div');
  opis.append(element('b', '', pozycja.nazwa));
  if (pozycja.notatka) opis.append(element('span', '', pozycja.notatka));

  const przyciski = element('div', 'chce-przyciski');
  for (const [napis, akcja] of [
    ['Spróbowałem', () => sprobowalem(pozycja)],
    ['Kupiłem', () => { if (!usuwana) kupilem(pozycja); }],
    ['Edytuj', () => edytujChce(pozycja)],
  ]) {
    const p = element('button', '', napis);
    p.type = 'button';
    p.setAttribute('aria-label', `${napis}: ${pozycja.nazwa}`);
    p.addEventListener('click', akcja);
    przyciski.append(p);
  }
  if (!pozycja.miniatura) { li.append(opis, przyciski); return li; }

  // Dotknięcie zdjęcia otwiera je na cały ekran.
  const powieksz = element('button', 'powieksz');
  powieksz.type = 'button';
  powieksz.setAttribute('aria-label', 'Pokaż zdjęcie na cały ekran: ' + pozycja.nazwa);
  powieksz.addEventListener('click', () => otworzZdjecieZListy(pozycja, powieksz));
  const img = element('img');
  const adres = URL.createObjectURL(new Blob([pozycja.miniatura.dane], { type: pozycja.miniatura.typ }));
  adresyChce.push(adres);
  img.src = adres;
  img.alt = 'Etykieta ' + pozycja.nazwa;
  powieksz.append(img);
  const tresc = element('div', 'chce-tresc');
  tresc.append(powieksz, opis);
  li.append(tresc, przyciski);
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

/* ---------- formularz: dodawanie (D2) i edycja (D6) ---------- */

const TEKSTY_CHCE = ['nazwa', 'notatka', 'producent', 'rocznik', 'cena', 'miejsce', 'profil'];
const wartosciChce = () => czytajPola(FORMULARZE.chce, TEKSTY_CHCE);

// Czy jest co odrzucić. Przy edycji liczy się tylko to, co różni się od zapisanej pozycji.
// Liczy się otwarty formularz, także gdy na ekranie jest jego lista: inaczej szkic by wtedy zniknął.
function chceWypelnione() {
  if (!nowaChce) return false;
  const { poczatek, noweZdjecie, usunieteZdjecie, czytaZdjecie } = nowaChce;
  return noweZdjecie || usunieteZdjecie || czytaZdjecie || rozniaSie(wartosciChce(), poczatek);
}

function czyscBladChce() {
  $('chce-alert').hidden = true;
  $('chce-b-nazwa').hidden = true;
  $('chce-p-nazwa').classList.remove('zle');
  $('chce-nazwa').removeAttribute('aria-invalid');
}

function otworzDodawanieChce(szkic = null, oryginal = null, obecneZdjecie = null) {
  if (ekran !== 'lista' || otwiera) return;
  przewiniecieChce = $('widok-chce').scrollTop;
  wypelnijChce(szkic, oryginal, obecneZdjecie);
  history.pushState({ e: 'chce-dodaj' }, '');
}

async function edytujChce(pozycja) {
  if (otwiera || ekran !== 'lista') return;
  otwiera = true;
  let zdjecie;
  try {
    zdjecie = pozycja.zdjecieId ? await Baza.zdjecie(pozycja.zdjecieId) : null;
  } catch (blad) {
    console.error(blad);
    alert('Nie udało się otworzyć pozycji.');
    return;
  } finally {
    otwiera = false;
  }
  if (ekran === 'lista' && zakladka === 'chce') otworzDodawanieChce(null, pozycja, zdjecie);
}

// szkic: formularz przywrócony po zamknięciu aplikacji. oryginal: edytowana pozycja, obecneZdjecie: jej duże zdjęcie.
function wypelnijChce(szkic, oryginal, obecneZdjecie) {
  const obrazy = (szkic && szkic.obrazy) || {};
  const zapisane = oryginal || {};
  const poczatek = { nazwa: zapisane.nazwa || '', notatka: zapisane.notatka || '', ...wezPola(zapisane, POLA_POZYCJI) };
  nowaChce = {
    id: oryginal ? oryginal.id : szkic ? szkic.id : nowyNumer(), oryginal, poczatek, sprawdzRocznik: Boolean(szkic && szkic.sprawdzRocznik),
    // noweZdjecie: wybrane w tym formularzu, więc jeszcze niezapisane. usunieteZdjecie: zapisane ma zniknąć po „Zapisz”.
    usunieteZdjecie: Boolean(szkic && szkic.usunieteZdjecie),
    noweZdjecie: Boolean(obrazy.zdjecie), zdjecie: obrazy.zdjecie || null, miniatura: obrazy.miniatura || null,
    numerZdjecia: 0, czytaZdjecie: false,
    szkicJest: Boolean(szkic), szkicZawsze: Boolean(szkic), szkicZdjecie: obrazy.zdjecie || null,
  };
  // Szkic sprzed v2.4 ma tylko nazwę i notatkę. Resztę bierzemy wtedy z zapisanej pozycji.
  const wpisane = Object.fromEntries(Object.keys(poczatek).map((p) => [p, (szkic && szkic[p]) ?? poczatek[p]]));
  wpiszPola(FORMULARZE.chce, TEKSTY_CHCE, wpisane);
  pokazWybory(FORMULARZE.chce);
  $('tytul-chce').textContent = oryginal ? 'Edycja' : 'Chcę spróbować';
  $('chce-usun').hidden = !oryginal;
  $('chce-masz').hidden = true;
  $('chce-informacja').hidden = !szkic;
  $('chce-informacja').textContent = oryginal ? 'Przywrócono niezapisane zmiany.' : 'Przywrócono niezapisaną pozycję.';
  $('chce-blad-foto').hidden = true;
  // Zapisane zdjęcie. Gdy brakuje dużego, pokazujemy miniaturę.
  nowaChce.podglad = (!nowaChce.usunieteZdjecie && (obecneZdjecie || (oryginal && oryginal.miniatura))) || null;
  pokazZdjecieChce();
  czyscBladChce();
  for (const p of ['chce-zapisz', 'chce-anuluj', 'chce-usun']) $(p).disabled = false;
  pokaz('chce-dodaj');
  // Przy edycji wszystkie pola są od razu widoczne, tak jak w „Moich winach”.
  rozwin(szkic && typeof szkic.rozwiniete === 'boolean' ? szkic.rozwiniete : Boolean(oryginal), FORMULARZE.chce);
  dopasujPolaChce();
  $('chce-form').scrollTop = 0;
}

// Pole nazwy i notatki rośnie razem z tekstem, więc nic nie jest ucięte.
const dopasujPolaChce = (pisane = null) => dopasujPola($('chce-form'), ['chce-nazwa', 'chce-notatka', 'chce-profil'], pisane);

// Wspólne z formularzem butelki. pisane: pole, w którym właściciel właśnie pisze.
function dopasujPola(form, pola, pisane) {
  const przewiniecie = form.scrollTop;
  for (const id of pola) {
    $(id).style.minHeight = '0';
    $(id).style.minHeight = $(id).scrollHeight + 'px';
  }
  form.scrollTop = przewiniecie;
  // Przy pisaniu na końcu długiej notatki ostatnia linia ma być widoczna.
  if (!pisane || pisane.selectionEnd !== pisane.value.length) return;
  const pod = pisane.getBoundingClientRect().bottom - form.getBoundingClientRect().bottom;
  if (pod > 0) form.scrollTop += pod + 8;
}

// Nazwa ma kilka linii na ekranie, ale jest jednym wierszem tekstu.
function jednaLinia(pole, e) {
  const enter = e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph';
  if (/[\r\n]/.test(pole.value)) {
    const bezLinii = (t) => t.replace(/[\r\n]+/g, enter ? '' : ' ');
    const kursor = bezLinii(pole.value.slice(0, pole.selectionEnd)).length;
    pole.value = bezLinii(pole.value);
    pole.setSelectionRange(kursor, kursor);
  }
  if (enter) pole.blur();
}

function wpisanoNazweChce(e) {
  jednaLinia($('chce-nazwa'), e);
  czyscBladChce();
  pokazMaszChce();
}

/* ---------- podpowiedź przy nazwie (D7) ---------- */

// Zasady jak w „To wino już masz”, w dwóch grupach. Edytowanej pozycji nie pokazujemy.
function pokazMaszChce() {
  const nazwa = $('chce-nazwa').value;
  const wypite = podobne(nazwa, karty.map((k) => k.wino));
  const naLiscie = podobne(nazwa, pozycjeChce, nowaChce.id);
  $('chce-masz').hidden = !wypite.length && !naLiscie.length;
  $('chce-wypite').hidden = !wypite.length;
  $('chce-wypite-lista').replaceChildren(...wypite.map((w) => wierszPodpowiedzi(w, () => otworzZPodpowiedziChce({ wino: w.id }))));
  $('chce-juz').hidden = !naLiscie.length;
  $('chce-juz-lista').replaceChildren(...naLiscie.map((p) => wierszWina(p, p.nazwa, p.notatka, '›', () => otworzZPodpowiedziChce({ pozycja: p }))));
}

function otworzZPodpowiedziChce(cel) {
  if (chceZajete || otwiera || usuwana || !$('odrzuc').hidden) return;
  doOtwarciaChce = cel;
  if (chceWypelnione()) pytajOOdrzucenie();
  else przejdzZChce();
}

// Zamyka formularz bez zapisu i w jego miejscu pokazuje Szczegóły wina albo edycję innej pozycji.
async function przejdzZChce() {
  const cel = doOtwarciaChce;
  if (otwiera || !cel) return;
  otwiera = true;
  try {
    const wpisZListy = cel.wino ? await wczytajWpis(cel.wino) : null;
    const zdjecie = cel.pozycja && cel.pozycja.zdjecieId ? await Baza.zdjecie(cel.pozycja.zdjecieId) : null;
    // W trakcie odczytu można było wrócić do edycji.
    if (ekran !== 'chce-dodaj' || doOtwarciaChce !== cel) return;
    doOtwarciaChce = null;
    $('odrzuc').hidden = true;
    pominDrugieDotkniecie();
    porzucNowaChce();
    if (cel.pozycja) { wypelnijChce(null, cel.pozycja, zdjecie); return; }
    ogladany = wpisZListy;
    przewiniecieListy = 0;
    pokazSzczegoly();
    pokaz('szczegoly');
    $('s-tresc').scrollTop = 0;
    history.replaceState({ e: 'szczegoly' }, '');
  } catch (blad) {
    console.error(blad);
    alert('Nie udało się otworzyć wpisu.');
  } finally {
    otwiera = false;
  }
}

function zamknijDodawanieChce() {
  if (ekran !== 'chce-dodaj') return;
  $('odrzuc').hidden = true;
  porzucNowaChce();
  pokazListeChce();
  if (history.state && history.state.e === 'chce-dodaj') cofnij();
  else pominDrugieDotkniecie();
}

// Lista wraca tam, gdzie była.
function pokazListeChce() {
  pokaz('lista');
  $('widok-chce').scrollTop = przewiniecieChce;
}

// Po zapisie i po odrzuceniu: szkic i podgląd nie są już potrzebne.
function porzucNowaChce() {
  clearTimeout(zegarSzkicuChce);
  nowaChce = null;
  pokazPodglad('chce-', null);
  Szkic.chce.usun().catch((blad) => console.error(blad));
}

/* ---------- zdjęcie nowej pozycji ---------- */

function pokazZdjecieChce() {
  pokazPodglad('chce-', nowaChce.zdjecie || nowaChce.podglad, nowaChce.usunieteZdjecie);
}

// Znika z formularza od razu, a z bazy dopiero po „Zapisz”.
function usunZdjecieChce() {
  if (!nowaChce || chceZajete || usuwana) return;
  const { oryginal } = nowaChce;
  Object.assign(nowaChce, {
    numerZdjecia: nowaChce.numerZdjecia + 1,  // przerywa trwające wczytywanie
    czytaZdjecie: false, noweZdjecie: false, zdjecie: null, miniatura: null, podglad: null,
    usunieteZdjecie: Boolean(oryginal && (oryginal.zdjecieId || oryginal.miniatura)),
  });
  $('chce-zapisz').disabled = false;
  $('chce-blad-foto').hidden = true;
  pokazZdjecieChce();
  zapiszSzkicChce();
}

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
    ta.noweZdjecie = true;
    ta.usunieteZdjecie = false;
  } catch (blad) {
    console.error(blad);
    if (aktualne()) $('chce-blad-foto').hidden = false;
  } finally {
    if (aktualne()) {
      ta.czytaZdjecie = false;
      $('chce-zapisz').disabled = false;
      pokazZdjecieChce();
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
  const dane = { id: ta.id, ...wartosciChce(), rozwiniete: !$('chce-szczegoly').hidden, sprawdzRocznik: ta.sprawdzRocznik };
  if (ta.usunieteZdjecie) dane.usunieteZdjecie = true;
  // Szkic edycji: po „zmieniono” poznajemy później, czy pozycja nie została już zapisana.
  if (ta.oryginal) Object.assign(dane, { edycja: true, zmieniono: ta.oryginal.zmieniono || '' });
  Szkic.chce.zapisz(dane, obrazy)
    .catch((blad) => { ta.szkicJest = false; console.error(blad); });
}

// Po uruchomieniu, gdy nie wrócił formularz wina.
async function przywrocSzkicChce() {
  if (ekran !== 'lista') return;
  const szkic = await Szkic.chce.wczytaj();
  if (!szkic) return;
  const zapisana = await Baza.chcePozycja(szkic.id);
  // Pozycja zdążyła się zapisać przed zamknięciem aplikacji albo, przy edycji, już jej nie ma.
  const nieaktualny = szkic.edycja ? !zapisana || (zapisana.zmieniono || '') !== szkic.zmieniono : Boolean(zapisana);
  if (nieaktualny) { await Szkic.chce.usun(); return; }
  const zdjecie = zapisana && zapisana.zdjecieId ? await Baza.zdjecie(zapisana.zdjecieId) : null;
  if (ekran !== 'lista') return;
  ustawZakladke('chce');
  otworzDodawanieChce(szkic, zapisana || null, zdjecie);
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') zapiszSzkicChce(); });
window.addEventListener('pagehide', () => zapiszSzkicChce());

/* ---------- zapis ---------- */

async function zapiszChce(e) {
  e.preventDefault();
  if (chceZajete || ekran !== 'chce-dodaj' || nowaChce.czytaZdjecie) return;
  czyscBladChce();
  const wartosci = przytnijPola(wartosciChce());
  if (!wartosci.nazwa) {
    $('chce-b-nazwa').hidden = false;
    $('chce-p-nazwa').classList.add('zle');
    $('chce-nazwa').setAttribute('aria-invalid', 'true');
    return;
  }
  // Edycja bez zmian nie zmienia daty, więc nie liczy się do przypomnienia o kopii.
  if (nowaChce.oryginal && !chceWypelnione()) { zamknijDodawanieChce(); return; }
  chceZajete = true;
  clearTimeout(zegarSzkicuChce);
  for (const p of ['chce-zapisz', 'chce-anuluj', 'chce-usun']) $(p).disabled = true;
  const { id, oryginal, noweZdjecie, usunieteZdjecie, miniatura } = nowaChce;
  const zdjecie = noweZdjecie ? { ...nowaChce.zdjecie, id } : null;
  const teraz = new Date().toISOString();
  // Data dodania ustala kolejność na liście, więc edycja jej nie zmienia.
  const pozycja = oryginal ? { ...oryginal, ...wartosci, zmieniono: teraz } : { id, ...wartosci, utworzono: teraz };
  if (zdjecie) Object.assign(pozycja, { zdjecieId: id, miniatura });
  else if (usunieteZdjecie) { delete pozycja.zdjecieId; delete pozycja.miniatura; }
  try {
    if (oryginal) await Baza.zmienChce(pozycja, zdjecie, usunieteZdjecie);
    else await Baza.dodajChce(pozycja, zdjecie);
  } catch (blad) {
    console.error(blad);
    $('chce-alert').textContent = blad && blad.name === 'QuotaExceededError'
      ? 'Nie zapisano. Brakuje miejsca na telefonie.'
      : 'Nie zapisano. Spróbuj jeszcze raz.';
    $('chce-alert').hidden = false;
    $('chce-form').scrollTop = 0;
    for (const p of ['chce-zapisz', 'chce-anuluj', 'chce-usun']) $(p).disabled = false;
    chceZajete = false;
    return;
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  try { await pokazChce(); } catch (blad) { console.error(blad); }
  chceZajete = false;
  zamknijDodawanieChce();
  if (!oryginal) $('widok-chce').scrollTop = 0;
}

/* ---------- usuwanie z formularza edycji (D4) ---------- */

function pytajOUsuniecieChce() {
  if (ekran !== 'chce-dodaj' || !nowaChce.oryginal || usuwana || chceZajete || !$('odrzuc').hidden) return;
  pominDrugieDotkniecie();  // czerwony przycisk w pytaniu leży prawie w tym samym miejscu
  const pozycja = nowaChce.oryginal;
  document.activeElement.blur();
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
  if (history.state && history.state.e === 'usun-chce') cofnij();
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
  usuwana = null;
  $('potwierdz-chce').hidden = true;
  porzucNowaChce();
  pokazListeChce();
  cofnij(2);  // pytanie i formularz
}

/* ---------- przycisk „wstecz” ---------- */

// Zwraca true, gdy go obsłużył.
function chceWstecz(cel) {
  // „Naprzód” nie otwiera ponownie zamkniętego okna ani formularza.
  if ((cel === 'usun-chce' && !usuwana) || (cel === 'chce-dodaj' && ekran !== 'chce-dodaj')) { history.back(); return true; }
  if (usuwana) {
    if (cel === 'usun-chce') return true;
    // „Wstecz” zamyka tylko pytanie, a formularz zostaje. Dwa razy „wstecz” cofa aż do listy.
    if (cel !== 'chce-dodaj') history.pushState({ e: 'chce-dodaj' }, '');
    // W trakcie usuwania pytanie zostaje do końca.
    if (chceZajete) history.pushState({ e: 'usun-chce' }, '');
    else { usuwana = null; $('potwierdz-chce').hidden = true; }
    return true;
  }
  if (ekran !== 'chce-dodaj') return false;
  if (cel === 'chce-dodaj') return true;  // zamknięto pytanie o usunięcie
  doOtwarciaChce = null;
  if (!$('odrzuc').hidden) {
    $('odrzuc').hidden = true;
    history.pushState({ e: 'chce-dodaj' }, '');
  } else if (chceZajete || chceWypelnione()) {
    history.pushState({ e: 'chce-dodaj' }, '');
    if (!chceZajete) pytajOOdrzucenie();
  } else {
    porzucNowaChce();
    pokazListeChce();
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
  $('chce-form').addEventListener('input', (e) => {
    planujSzkicChce();
    if (e.target.matches('textarea')) dopasujPolaChce(e.target);
  });
  for (const [przycisk, pole] of [['chce-foto-przycisk', 'chce-aparat'], ['chce-foto-galeria', 'chce-foto']]) {
    // Telefon może zamknąć aplikację, gdy otwarty jest aparat albo galeria.
    $(przycisk).addEventListener('click', () => { zapiszSzkicChce(true); $(pole).click(); });
    $(pole).addEventListener('change', wybranoZdjecieChce);
  }
  $('chce-usun-zdjecie').addEventListener('click', usunZdjecieChce);
  $('chce-nazwa').addEventListener('input', wpisanoNazweChce);
  $('chce-usun').addEventListener('click', pytajOUsuniecieChce);
  $('chce-usun-tak').addEventListener('click', usunZListy);
  $('chce-usun-nie').addEventListener('click', schowajUsuwanieChce);
}
