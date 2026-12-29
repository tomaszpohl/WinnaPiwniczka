// Działanie offline: pliki aplikacji są zapamiętane na telefonie.
// Dane o winach są osobno (IndexedDB) i ten plik ich nie dotyka.
// WAŻNE: przy każdej zmianie któregokolwiek pliku aplikacji zmień WERSJA,
// inaczej telefon nadal będzie pokazywał starą.
'use strict';

const PRZEDROSTEK = 'winna-piwniczka-';
const WERSJA = PRZEDROSTEK + '2.4';
const PLIKI = [
  'index.html', 'style.css', 'listy.js', 'baza.js', 'pola.js', 'kopia.js', 'chce.js', 'dom.js', 'wlasne.js', 'szkic.js', 'opis.js', 'zdjecie.js',
  'aplikacja.js',
  'manifest.webmanifest', 'ikona-180.png', 'ikona-192.png', 'ikona-512.png',
];

self.addEventListener('install', (e) => {
  // 'reload': świeże pliki z serwera, nie z pamięci przeglądarki.
  e.waitUntil(caches.open(WERSJA).then((c) => c.addAll(PLIKI.map((p) => new Request(p, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  // Tylko pamięć tej aplikacji; pod tym samym adresem mogą być inne strony.
  e.waitUntil(caches.keys().then((nazwy) => Promise.all(
    nazwy.filter((n) => n.startsWith(PRZEDROSTEK) && n !== WERSJA).map((n) => caches.delete(n)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const prosba = e.request;
  if (prosba.method !== 'GET' || new URL(prosba.url).origin !== location.origin) return;
  e.respondWith(caches.open(WERSJA).then(async (c) => {
    const zapamietane = await c.match(prosba.mode === 'navigate' ? 'index.html' : prosba, { ignoreSearch: true });
    return zapamietane || fetch(prosba);
  }));
});
