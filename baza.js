// Zapis na telefonie (IndexedDB).
// Zasada na kolejne etapy: zwiększaj WERSJA i tylko DODAWAJ magazyny lub pola.
// Nie usuwaj i nie twórz od nowa istniejących, bo znikną dane.
'use strict';

const Baza = (() => {
  const NAZWA = 'winna-piwniczka';
  const WERSJA = 2;
  let polaczenie = null;

  // Butelki „W domu” leżą w magazynie „zdjecia” (decyzje.md, wariant 1.3): baza zostaje w wersji 2, więc v2.0
  // nadal ją otwiera, nie widzi butelek i ich nie rusza, a w swojej kopii zapisuje je razem ze zdjęciami.
  // Rekord butelki: { id: 'butelka-…', typ, dane: pusty bufor, butelka: { id, nazwa, sztuk, … } }.
  // „typ” i „dane” są po to, żeby v2.0 umiała go zapisać i wczytać. Zdjęcie butelki to osobny rekord 'etykieta-butelka-…'.
  // Numery wpisów i pozycji to same UUID, więc nigdy nie zaczynają się tak jak numer butelki.
  const PRZEDROSTEK = 'butelka-';
  const BUTELKI = IDBKeyRange.bound(PRZEDROSTEK, PRZEDROSTEK + '\uffff');
  const numerEtykiety = (id) => 'etykieta-' + id;
  const rekordButelki = (butelka) => ({ id: butelka.id, typ: 'image/jpeg', dane: new ArrayBuffer(0), butelka });
  function wstawButelke(zdjecia, butelka, zdjecie) {
    zdjecia.put(rekordButelki(butelka));
    if (zdjecie) zdjecia.put({ ...zdjecie, id: numerEtykiety(butelka.id) });
  }

  function skasujButelke(zdjecia, id) {
    zdjecia.delete(id);
    zdjecia.delete(numerEtykiety(id));
  }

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
      t.onabort = () => zle(t.error || new Error('Zapis przerwany'));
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
    // Same zdjęcia, bez butelek.
    zdjecia: async () => (await transakcja(['zdjecia'], 'readonly', (t) => t.objectStore('zdjecia').getAll())).filter((z) => !z.butelka),
    numerEtykiety,
    jestNumeremButelki: (id) => typeof id === 'string' && id.length > PRZEDROSTEK.length && id.startsWith(PRZEDROSTEK),
    nowyNumerButelki: () => PRZEDROSTEK + nowyNumer(),
    butelki: async () => (await transakcja(['zdjecia'], 'readonly', (t) => t.objectStore('zdjecia').getAll(BUTELKI))).map((r) => r.butelka),
    async butelka(id) {
      const rekord = await transakcja(['zdjecia'], 'readonly', (t) => t.objectStore('zdjecia').get(id));
      return rekord && rekord.butelka;
    },
    // Nowa albo poprawiona butelka. zdjecie = null: bez zmian. chceId: pozycja, która znika przy „Kupiłem”.
    // bezZdjecia: „Usuń zdjęcie”, czyli zapisane zdjęcie tej butelki znika.
    zapiszButelke: (butelka, zdjecie, chceId, bezZdjecia) => transakcja(['zdjecia', 'chce'], 'readwrite', (t) => {
      const zdjecia = t.objectStore('zdjecia');
      if (bezZdjecia) zdjecia.delete(numerEtykiety(butelka.id));
      wstawButelke(zdjecia, butelka, zdjecie);
      if (!chceId) return;
      t.objectStore('chce').delete(chceId);
      zdjecia.delete(chceId);
    }),
    // „Zwiększ do … szt.”: zostają dane butelki o numerze „id”, a „nowa” uzupełnia tylko puste pola (uzupelnijButelke) i brakujące zdjęcie.
    // Butelka sprzed v2.4 najpierw dostaje dane ze swojego wpisu, w tej samej transakcji.
    // Przy edycji „nowa” jest już zapisana, więc po połączeniu znika.
    zwiekszButelke: (id, nowa, zdjecie, chceId, teraz) => transakcja(['zdjecia', 'chce', 'wina'], 'readwrite', (t) => {
      const zdjecia = t.objectStore('zdjecia');
      const prosba = zdjecia.get(id);
      prosba.onsuccess = () => {
        if (!prosba.result) { t.abort(); return; }
        const stara = prosba.result.butelka;
        if (maNowePola(stara) || !stara.wpisId) { polacz(stara, null); return; }
        const wpisStarej = t.objectStore('wina').get(stara.wpisId);
        wpisStarej.onsuccess = () => polacz(stara, wpisStarej.result);
      };
      const polacz = (stara, wpisStarej) => {
        // „dolaczona”: po tym numerze szkic wie, że te sztuki są już doliczone.
        const razem = { ...uzupelnijButelke(stara, nowa, wpisStarej), sztuk: stara.sztuk + nowa.sztuk, zmieniono: teraz, dolaczona: nowa.id };
        const brakZdjecia = !stara.miniatura && nowa.miniatura;
        if (brakZdjecia) Object.assign(razem, { miniatura: nowa.miniatura, zdjecieId: zdjecie ? numerEtykiety(id) : null });
        skasujButelke(zdjecia, nowa.id);
        wstawButelke(zdjecia, razem, brakZdjecia ? zdjecie : null);
        if (!chceId) return;
        t.objectStore('chce').delete(chceId);
        zdjecia.delete(chceId);
      };
    }),
    usunButelke: (id) => transakcja(['zdjecia'], 'readwrite', (t) => skasujButelke(t.objectStore('zdjecia'), id)),
    chce: () => transakcja(['chce'], 'readonly', (t) => t.objectStore('chce').getAll()),
    chcePozycja: (id) => transakcja(['chce'], 'readonly', (t) => t.objectStore('chce').get(id)),
    // Zdjęcie pozycji leży w „zdjecia” pod numerem pozycji, a zdjęcie wpisu pod numerem wpisu.
    dodajChce: (pozycja, zdjecie) => transakcja(['chce', 'zdjecia'], 'readwrite', (t) => {
      t.objectStore('chce').add(pozycja);
      if (zdjecie) t.objectStore('zdjecia').add(zdjecie);
    }),
    // zdjecie = null oznacza: zdjęcie bez zmian. Nowe zastępuje stare, bo ma ten sam numer.
    // bezZdjecia: „Usuń zdjęcie”.
    zmienChce: (pozycja, zdjecie, bezZdjecia) => transakcja(['chce', 'zdjecia'], 'readwrite', (t) => {
      t.objectStore('chce').put(pozycja);
      if (bezZdjecia) t.objectStore('zdjecia').delete(pozycja.id);
      if (zdjecie) t.objectStore('zdjecia').put(zdjecie);
    }),
    // Usuwa zdjęcie o numerze pozycji, więc nigdy zdjęcia wpisu.
    usunChce: (id) => transakcja(['chce', 'zdjecia'], 'readwrite', (t) => {
      t.objectStore('chce').delete(id);
      t.objectStore('zdjecia').delete(id);
    }),
    wino: (id) => transakcja(['wina'], 'readonly', (t) => t.objectStore('wina').get(id)),
    zdjecie: (id) => transakcja(['zdjecia'], 'readonly', (t) => t.objectStore('zdjecia').get(id)),
    // zdjecie = null oznacza: zdjęcie bez zmian. bezZdjecia: „Usuń zdjęcie”, czyli stare znika.
    zmienWino: (wino, zdjecie, stareZdjecieId, bezZdjecia) => transakcja(['wina', 'zdjecia'], 'readwrite', (t) => {
      t.objectStore('wina').put(wino);
      const zdjecia = t.objectStore('zdjecia');
      if (bezZdjecia && stareZdjecieId) zdjecia.delete(stareZdjecieId);
      if (!zdjecie) return;
      if (stareZdjecieId && stareZdjecieId !== zdjecie.id) zdjecia.delete(stareZdjecieId);
      zdjecia.put(zdjecie);
    }),
    usunWino: (wino) => transakcja(['wina', 'zdjecia'], 'readwrite', (t) => {
      t.objectStore('wina').delete(wino.id);
      if (wino.zdjecieId) t.objectStore('zdjecia').delete(wino.zdjecieId);
    }),
    // Wynik wczytania kopii: jedna transakcja, więc wszystko albo nic.
    scal: ({ nowe, zastapione, wlasne, chce, chceZastapione, butelki, butelkiZastapione }) => transakcja(['wina', 'zdjecia', 'wlasne', 'chce'], 'readwrite', (t) => {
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
      for (const { butelka, zdjecie } of butelki) wstawButelke(zdjecia, butelka, zdjecie);
      for (const { butelka, zdjecie } of butelkiZastapione) {
        skasujButelke(zdjecia, butelka.id);
        wstawButelke(zdjecia, butelka, zdjecie);
      }
    }),
    dodajWlasna: (pozycja) => transakcja(['wlasne'], 'readwrite', (t) => { t.objectStore('wlasne').add(pozycja); }),
    // Poprawka, połączenie albo usunięcie własnej pozycji. Lista, wina, „Chcę spróbować” i butelki zmieniają się w jednej transakcji: wszystko albo nic.
    // licz(wlasne, zapisy) dostaje świeże dane z bazy i zwraca { zapisy, wlasne, usunWlasne } albo null, gdy nie ma czego zmieniać.
    // „zapisy” to wina, pozycje i butelki razem. Numery się nie powtarzają, więc po nich wiadomo, gdzie który zapisać.
    zmienWlasne: (licz) => transakcja(['wina', 'wlasne', 'chce', 'zdjecia'], 'readwrite', (t) => {
      const [magazynWin, magazynWlasnych, magazynChce, zdjecia] = ['wina', 'wlasne', 'chce', 'zdjecia'].map((m) => t.objectStore(m));
      const wlasne = magazynWlasnych.getAll();
      const wina = magazynWin.getAll();
      const chce = magazynChce.getAll();
      const butelki = zdjecia.getAll(BUTELKI);
      butelki.onsuccess = () => {  // prośby kończą się po kolei, więc reszta już jest
        const zmiana = licz(wlasne.result, [...wina.result, ...chce.result, ...butelki.result.map((r) => r.butelka)]);
        if (!zmiana) return;
        const zListy = new Set(chce.result.map((p) => p.id));
        for (const zapis of zmiana.zapisy) {
          if (zapis.id.startsWith(PRZEDROSTEK)) wstawButelke(zdjecia, zapis);
          else (zListy.has(zapis.id) ? magazynChce : magazynWin).put(zapis);
        }
        zmiana.wlasne.forEach((w) => magazynWlasnych.put(w));
        zmiana.usunWlasne.forEach((id) => magazynWlasnych.delete(id));
      };
    }),
    // chceId: pozycja z „Chcę spróbować”, która znika razem ze swoim zdjęciem przy zapisie wina.
    // butelkaId: „Otwieram”. Wpis i zmniejszenie liczby sztuk zapisują się razem albo wcale. Po ostatniej sztuce butelka znika.
    // Drugi zapis tego samego wpisu nie przejdzie („add”), więc nie odejmie drugiej sztuki.
    dodajWino: (wino, zdjecie, chceId, butelkaId) => transakcja(['wina', 'zdjecia', 'chce'], 'readwrite', (t) => {
      t.objectStore('wina').add(wino);
      if (zdjecie) t.objectStore('zdjecia').add(zdjecie);
      if (butelkaId) {
        const zdjecia = t.objectStore('zdjecia');
        const prosba = zdjecia.get(butelkaId);
        prosba.onsuccess = () => {
          if (!prosba.result) return;  // butelkę usunięto w międzyczasie: wpis i tak się zapisuje
          const { butelka } = prosba.result;
          // Bez zmiany „zmieniono”: do przypomnienia o kopii liczy się tylko nowy wpis.
          if (butelka.sztuk > 1) wstawButelke(zdjecia, { ...butelka, sztuk: butelka.sztuk - 1 });
          else skasujButelke(zdjecia, butelkaId);
        };
      }
      if (!chceId) return;
      t.objectStore('chce').delete(chceId);
      t.objectStore('zdjecia').delete(chceId);
    }),
  };
})();
