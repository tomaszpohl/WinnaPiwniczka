// Zapis na telefonie (IndexedDB).
// Zasada na kolejne etapy: zwiększaj WERSJA i tylko DODAWAJ magazyny lub pola.
// Nie usuwaj i nie twórz od nowa istniejących, bo znikną dane.
'use strict';

const Baza = (() => {
  const NAZWA = 'winna-piwniczka';
  const WERSJA = 1;
  let polaczenie = null;

  function otworz() {
    if (polaczenie) return polaczenie;
    polaczenie = new Promise((dobrze, zle) => {
      const prosba = indexedDB.open(NAZWA, WERSJA);
      prosba.onupgradeneeded = (e) => {
        const db = prosba.result;
        if (e.oldVersion < 1) {
          db.createObjectStore('wina', { keyPath: 'id' });     // wpisy z miniaturą
          db.createObjectStore('zdjecia', { keyPath: 'id' });  // zdjęcia etykiet
          db.createObjectStore('wlasne', { keyPath: 'id' });   // własne kraje, regiony, szczepy
        }
      };
      prosba.onsuccess = () => {
        const db = prosba.result;
        // Nowsza wersja aplikacji w innej karcie: zwolnij bazę.
        db.onversionchange = () => { db.close(); polaczenie = null; };
        db.onclose = () => { polaczenie = null; };
        dobrze(db);
      };
      prosba.onerror = () => zle(prosba.error);
    });
    polaczenie.catch(() => { polaczenie = null; });
    return polaczenie;
  }

  // Jedna transakcja: zapisuje się wszystko albo nic.
  async function transakcja(magazyny, tryb, praca) {
    const db = await otworz();
    return new Promise((dobrze, zle) => {
      const t = db.transaction(magazyny, tryb);
      let wynik;
      t.oncomplete = () => dobrze(wynik && wynik.result);
      t.onerror = () => zle(t.error);
      t.onabort = () => zle(t.error);
      try {
        wynik = praca(t);
      } catch (blad) {
        t.abort();
        zle(blad);
      }
    });
  }

  return {
    wina: () => transakcja(['wina'], 'readonly', (t) => t.objectStore('wina').getAll()),
    wlasne: () => transakcja(['wlasne'], 'readonly', (t) => t.objectStore('wlasne').getAll()),
    zdjecia: () => transakcja(['zdjecia'], 'readonly', (t) => t.objectStore('zdjecia').getAll()),
    // Wynik wczytania kopii: jedna transakcja, więc wszystko albo nic.
    scal: ({ nowe, zastapione, wlasne }) => transakcja(['wina', 'zdjecia', 'wlasne'], 'readwrite', (t) => {
      const wina = t.objectStore('wina');
      const zdjecia = t.objectStore('zdjecia');
      for (const { wino, zdjecie } of nowe) {
        wina.add(wino);
        if (zdjecie) zdjecia.put(zdjecie);
      }
      for (const { wino, zdjecie } of zastapione) {
        wina.put(wino);
        zdjecia.delete(wino.id);
        if (zdjecie) zdjecia.put(zdjecie);
      }
      for (const pozycja of wlasne) t.objectStore('wlasne').add(pozycja);
    }),
    dodajWlasna: (pozycja) => transakcja(['wlasne'], 'readwrite', (t) => { t.objectStore('wlasne').add(pozycja); }),
    dodajWino: (wino, zdjecie) => transakcja(['wina', 'zdjecia'], 'readwrite', (t) => {
      t.objectStore('wina').add(wino);
      if (zdjecie) t.objectStore('zdjecia').add(zdjecie);
    }),
  };
})();
