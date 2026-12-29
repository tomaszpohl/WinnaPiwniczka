// Szkic otwartego formularza: przetrwa przejście do Google i zamknięcie aplikacji w tle.
// Osobna baza, więc zapisane wina zostają nietknięte. Szkic nie trafia do kopii danych.
// Formularz wina, „Chcę spróbować” i butelki mają osobne szkice: każdy zapisuje, czyta i usuwa tylko swój.
'use strict';

const Szkic = (() => {
  const NAZWA = 'winna-piwniczka-szkic';
  let kolejka = Promise.resolve();  // zapis i usunięcie zawsze po kolei

  function otworz() {
    return new Promise((dobrze, zle) => {
      const prosba = indexedDB.open(NAZWA, 1);
      prosba.onupgradeneeded = () => prosba.result.createObjectStore('szkic', { keyPath: 'id' });
      prosba.onsuccess = () => dobrze(prosba.result);
      prosba.onerror = () => zle(prosba.error);
    });
  }

  function wykonaj(tryb, praca) {
    const wynik = kolejka.then(async () => {
      const db = await otworz();
      try {
        return await new Promise((dobrze, zle) => {
          const t = db.transaction('szkic', tryb);
          const prosby = praca(t.objectStore('szkic')) || [];
          t.oncomplete = () => dobrze(prosby.map((p) => p.result));
          t.onerror = () => zle(t.error);
          t.onabort = () => zle(t.error);
        });
      } finally {
        db.close();
      }
    });
    kolejka = wynik.catch(() => {});
    return wynik;
  }

  // ktory: '' to formularz wina (tak samo jak od v1.6), 'chce-' to „Chcę spróbować”, 'dom-' to butelka „W domu”.
  const dla = (ktory) => ({
    // zdjecie = undefined oznacza: zdjęcie w szkicu bez zmian.
    zapisz: (dane, zdjecie) => wykonaj('readwrite', (m) => {
      m.put({ id: ktory + 'formularz', dane });
      if (zdjecie !== undefined) m.put({ id: ktory + 'zdjecie', dane: zdjecie });
    }),
    async wczytaj() {
      const [formularz, zdjecie] = await wykonaj('readonly', (m) => [m.get(ktory + 'formularz'), m.get(ktory + 'zdjecie')]);
      return formularz ? { ...formularz.dane, obrazy: (zdjecie && zdjecie.dane) || null } : null;
    },
    usun: () => wykonaj('readwrite', (m) => { m.delete(ktory + 'formularz'); m.delete(ktory + 'zdjecie'); }),
  });

  return { ...dla(''), chce: dla('chce-'), dom: dla('dom-') };
})();

let zegarSzkicu = 0;

function planujSzkic() {
  clearTimeout(zegarSzkicu);
  zegarSzkicu = setTimeout(() => zapiszSzkic(), 400);
}

// zawsze = true: zapisz także formularz bez zmian (przed aparatem i przed Google).
function zapiszSzkic(zawsze) {
  clearTimeout(zegarSzkicu);
  if (!wpis || zapisuje) return;
  if (zawsze) wpis.szkicZawsze = true;
  if (!wpis.szkicZawsze && !wypelniony()) {
    if (wpis.szkicJest) { wpis.szkicJest = false; Szkic.usun().catch((blad) => console.error(blad)); }
    return;
  }
  const tenWpis = wpis;
  const pola = {};
  for (const p of POLA_TEKSTOWE) pola[p] = $(p).value;
  const dane = { pola, rozwiniete: !$('szczegoly').hidden, oryginalId: tenWpis.oryginal ? tenWpis.oryginal.id : null };
  for (const p of POLA_SZKICU) dane[p] = tenWpis[p];
  // Zdjęcie jest duże, więc zapisujemy je tylko po zmianie.
  const noweObrazy = !tenWpis.szkicJest || tenWpis.szkicZdjecie !== tenWpis.noweZdjecie;
  const obrazy = noweObrazy ? { zdjecie: tenWpis.noweZdjecie ? tenWpis.zdjecie : null, miniatura: tenWpis.miniatura } : undefined;
  tenWpis.szkicJest = true;
  tenWpis.szkicZdjecie = tenWpis.noweZdjecie;
  Szkic.zapisz(dane, obrazy).catch((blad) => { tenWpis.szkicJest = false; console.error(blad); });
}

function usunSzkic() {
  clearTimeout(zegarSzkicu);
  Szkic.usun().catch((blad) => console.error(blad));
}

const POLA_SZKICU = ['id', 'ocena', 'kupie', 'kraj', 'region', 'szczepy', 'kolor', 'rodzaj', 'noweZdjecie', 'byloZdjecie', 'usunieteZdjecie',
  'chceId', 'chceZdjecie', 'butelkaId', 'butelkaSkad', 'zrodloId', 'sprawdzRocznik', 'stanPoczatkowy'];

// Po uruchomieniu: otwiera formularz tak, jak go zostawiono.
async function przywrocSzkic() {
  const szkic = await Szkic.wczytaj();
  if (!szkic || ekran !== 'lista') return;
  const zapisane = await Baza.wino(szkic.id);
  // Nowe wino zdążyło się zapisać przed zamknięciem aplikacji.
  if (zapisane && !szkic.oryginalId) { usunSzkic(); return; }

  const zrodlo = szkic.oryginalId ? zapisane : szkic.zrodloId ? await Baza.wino(szkic.zrodloId) : null;
  const zdjecie = zrodlo && zrodlo.zdjecieId ? await Baza.zdjecie(zrodlo.zdjecieId) : null;
  if (ekran !== 'lista') return;
  if (zrodlo) {
    ogladany = { wino: zrodlo, zdjecie: zdjecie || null };
    pokazSzczegoly();
    pokaz('szczegoly');
    history.pushState({ e: 'szczegoly' }, '');
  }
  // Przerwane „Otwieram”: po „Anuluj” wracamy do „W domu”.
  if (szkic.butelkaId) ustawZakladke('dom');
  otworzFormularz({ edytowany: szkic.oryginalId && zrodlo ? ogladany : null, szkic });
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') zapiszSzkic(); });
window.addEventListener('pagehide', () => zapiszSzkic());
