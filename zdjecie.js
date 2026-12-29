// Zdjęcie na cały ekran (J3): ze Szczegółów i z listy „Chcę spróbować”.
// Ekran pod spodem zostaje na miejscu, więc po zamknięciu lista jest tam, gdzie była.
// Powiększa się samo zdjęcie, a nie strona: w CSS okno ma „touch-action: none”.
'use strict';

const NAJWIEKSZE_POWIEKSZENIE = 6;
let zdjecieOtwarte = null;  // { adres, powrot, skala, x, y, palce }

function otworzZdjecie(nazwa, obraz, powrot) {
  if (zdjecieOtwarte || !obraz) return;
  const adres = URL.createObjectURL(new Blob([obraz.dane], { type: obraz.typ }));
  zdjecieOtwarte = { adres, powrot, skala: 1, x: 0, y: 0, palce: new Map() };
  $('zdjecie-nazwa').textContent = nazwa;
  $('zdjecie-duze').src = adres;
  $('zdjecie-duze').alt = 'Etykieta ' + nazwa;
  ulozZdjecie();
  $('okno-zdjecia').hidden = false;
  $('zdjecie-zamknij').focus();
  history.pushState({ e: 'zdjecie' }, '');
}

// Z listy: duże zdjęcie trzeba dopiero odczytać. Gdy go brakuje, wystarczy miniatura.
async function otworzZdjecieZListy(pozycja, powrot) {
  if (otwiera || ekran !== 'lista' || zdjecieOtwarte) return;
  otwiera = true;
  let duze = null;
  try {
    duze = pozycja.zdjecieId && await Baza.zdjecie(pozycja.zdjecieId);
  } catch (blad) {
    console.error(blad);
  } finally {
    otwiera = false;
  }
  if (ekran === 'lista' && zakladka === 'chce') otworzZdjecie(pozycja.nazwa, duze || pozycja.miniatura, powrot);
}

function schowajZdjecie() {
  const { adres, powrot } = zdjecieOtwarte;
  zdjecieOtwarte = null;
  $('okno-zdjecia').hidden = true;
  $('zdjecie-duze').removeAttribute('src');
  URL.revokeObjectURL(adres);
  if (powrot && powrot.isConnected) powrot.focus({ preventScroll: true });
}

function zamknijZdjecie() {
  if (!zdjecieOtwarte) return;  // drugie dotknięcie nie może cofnąć dalej
  schowajZdjecie();
  history.back();
}

// Przycisk „wstecz”. Zwraca true, gdy go obsłużył.
function zdjecieWstecz(cel) {
  if (zdjecieOtwarte && cel !== 'zdjecie') { schowajZdjecie(); return true; }
  // „Naprzód” nie otwiera ponownie zamkniętego zdjęcia.
  if (cel === 'zdjecie') { if (!zdjecieOtwarte) history.back(); return true; }
  return false;
}

/* ---------- powiększanie dwoma palcami ---------- */

// Zdjęcie nie może uciec poza ekran: przesuwa się tylko o tyle, o ile wystaje.
function ulozZdjecie() {
  const z = zdjecieOtwarte;
  if (!z) return;
  const img = $('zdjecie-duze');
  const { clientWidth: szer, clientHeight: wys } = $('zdjecie-pole');
  const dopasowanie = img.naturalWidth ? Math.min(szer / img.naturalWidth, wys / img.naturalHeight) : 0;
  const wystaje = (bok, ekranu) => Math.max(0, (bok * dopasowanie * z.skala - ekranu) / 2);
  const wGranicach = (v, granica) => Math.max(-granica, Math.min(granica, v));
  z.x = wGranicach(z.x, wystaje(img.naturalWidth, szer));
  z.y = wGranicach(z.y, wystaje(img.naturalHeight, wys));
  img.style.transform = z.skala === 1 ? '' : `translate(${z.x}px, ${z.y}px) scale(${z.skala})`;
}

// Środek między palcami (liczony od środka pola) i odległość między nimi.
function chwyt() {
  const r = $('zdjecie-pole').getBoundingClientRect();
  const [a, b = a] = [...zdjecieOtwarte.palce.values()];
  return {
    x: (a.x + b.x) / 2 - r.left - r.width / 2,
    y: (a.y + b.y) / 2 - r.top - r.height / 2,
    odstep: Math.hypot(a.x - b.x, a.y - b.y),
  };
}

function ruchPalca(e) {
  const z = zdjecieOtwarte;
  if (!z || !z.palce.has(e.pointerId)) return;
  const przed = chwyt();
  z.palce.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const po = chwyt();
  const nowa = przed.odstep && po.odstep ? z.skala * po.odstep / przed.odstep : z.skala;
  const skala = Math.max(1, Math.min(NAJWIEKSZE_POWIEKSZENIE, nowa));
  // Miejsce na zdjęciu, które było między palcami, zostaje między palcami.
  z.x = po.x - (przed.x - z.x) * skala / z.skala;
  z.y = po.y - (przed.y - z.y) * skala / z.skala;
  z.skala = skala;
  ulozZdjecie();
}

function przygotujZdjecie() {
  const pole = $('zdjecie-pole');
  pole.addEventListener('pointerdown', (e) => {
    if (!zdjecieOtwarte || zdjecieOtwarte.palce.size === 2) return;
    zdjecieOtwarte.palce.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { pole.setPointerCapture(e.pointerId); } catch (blad) { console.error(blad); }
  });
  pole.addEventListener('pointermove', ruchPalca);
  for (const koniec of ['pointerup', 'pointercancel']) {
    pole.addEventListener(koniec, (e) => { if (zdjecieOtwarte) zdjecieOtwarte.palce.delete(e.pointerId); });
  }
  // Safari na iPhonie: bez tego gest mógłby powiększyć całą stronę.
  $('okno-zdjecia').addEventListener('gesturestart', (e) => e.preventDefault());
  $('zdjecie-duze').addEventListener('load', ulozZdjecie);
  $('zdjecie-zamknij').addEventListener('click', zamknijZdjecie);
  // Obrót telefonu.
  window.addEventListener('resize', ulozZdjecie);
}
