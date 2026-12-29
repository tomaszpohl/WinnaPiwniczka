// Zapis na telefonie (IndexedDB).
// Zasada na kolejne etapy: zwiększaj WERSJA i tylko DODAWAJ magazyny lub pola.
// Nie usuwaj i nie twórz od nowa istniejących, bo znikną dane.
'use strict';

const Baza = (() => {
  const NAZWA = 'winna-piwniczka';
  const WERSJA = 2;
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
        if (e.oldVersion < 2) db.createObjectStore('chce', { keyPath: 'id' });  // lista „Chcę spróbować”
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
    chce: () => transakcja(['chce'], 'readonly', (t) => t.objectStore('chce').getAll()),
    chcePozycja: (id) => transakcja(['chce'], 'readonly', (t) => t.objectStore('chce').get(id)),
    // Zdjęcie pozycji leży w „zdjecia” pod numerem pozycji, a zdjęcie wpisu pod numerem wpisu.
    dodajChce: (pozycja, zdjecie) => transakcja(['chce', 'zdjecia'], 'readwrite', (t) => {
      t.objectStore('chce').add(pozycja);
      if (zdjecie) t.objectStore('zdjecia').add(zdjecie);
    }),
    // zdjecie = null oznacza: zdjęcie bez zmian. Nowe zastępuje stare, bo ma ten sam numer.
    zmienChce: (pozycja, zdjecie) => transakcja(['chce', 'zdjecia'], 'readwrite', (t) => {
      t.objectStore('chce').put(pozycja);
      if (zdjecie) t.objectStore('zdjecia').put(zdjecie);
    }),
    // Usuwa zdjęcie o numerze pozycji, więc nigdy zdjęcia wpisu.
    usunChce: (id) => transakcja(['chce', 'zdjecia'], 'readwrite', (t) => {
      t.objectStore('chce').delete(id);
      t.objectStore('zdjecia').delete(id);
    }),
    wino: (id) => transakcja(['wina'], 'readonly', (t) => t.objectStore('wina').get(id)),
    zdjecie: (id) => transakcja(['zdjecia'], 'readonly', (t) => t.objectStore('zdjecia').get(id)),
    // zdjecie = null oznacza: zdjęcie bez zmian.
    zmienWino: (wino, zdjecie, stareZdjecieId) => transakcja(['wina', 'zdjecia'], 'readwrite', (t) => {
      t.objectStore('wina').put(wino);
      if (!zdjecie) return;
      const zdjecia = t.objectStore('zdjecia');
      if (stareZdjecieId && stareZdjecieId !== zdjecie.id) zdjecia.delete(stareZdjecieId);
      zdjecia.put(zdjecie);
    }),
    usunWino: (wino) => transakcja(['wina', 'zdjecia'], 'readwrite', (t) => {
      t.objectStore('wina').delete(wino.id);
      if (wino.zdjecieId) t.objectStore('zdjecia').delete(wino.zdjecieId);
    }),
    // Wynik wczytania kopii: jedna transakcja, więc wszystko albo nic.
    scal: ({ nowe, zastapione, wlasne, chce, chceZastapione }) => transakcja(['wina', 'zdjecia', 'wlasne', 'chce'], 'readwrite', (t) => {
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
      // Nowe pozycje i te, którym kopia dodaje brakujące zdjęcie.
      for (const { pozycja, zdjecie } of chce) {
        t.objectStore('chce').put(pozycja);
        if (zdjecie) zdjecia.put(zdjecie);
      }
      // „Zastąp wpisem z kopii”: gdy kopia nie ma zdjęcia, obecne też znika.
      for (const { pozycja, zdjecie } of chceZastapione) {
        t.objectStore('chce').put(pozycja);
        zdjecia.delete(pozycja.id);
        if (zdjecie) zdjecia.put(zdjecie);
      }
    }),
    dodajWlasna: (pozycja) => transakcja(['wlasne'], 'readwrite', (t) => { t.objectStore('wlasne').add(pozycja); }),
    // chceId: pozycja z „Chcę spróbować”, która znika razem ze swoim zdjęciem przy zapisie wina.
    dodajWino: (wino, zdjecie, chceId) => transakcja(['wina', 'zdjecia', 'chce'], 'readwrite', (t) => {
      t.objectStore('wina').add(wino);
      if (zdjecie) t.objectStore('zdjecia').add(zdjecie);
      if (!chceId) return;
      t.objectStore('chce').delete(chceId);
      t.objectStore('zdjecia').delete(chceId);
    }),
  };
})();
