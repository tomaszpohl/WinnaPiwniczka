// Prosty serwer plików dla testów. Bez zależności.
'use strict';
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const TYPY = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png',
};
// Strona pod adresem aplikacji, ale bez aplikacji: tu testy wstawiają dane do bazy.
const PUSTA = '/pusta-strona-testowa';

function uruchom(folder, port = 0) {
  const korzen = path.resolve(folder);
  const serwer = http.createServer(async (prosba, odpowiedz) => {
    const sciezka = decodeURIComponent(new URL(prosba.url, 'http://localhost').pathname);
    if (sciezka === PUSTA) {
      odpowiedz.writeHead(200, { 'content-type': TYPY['.html'] }).end('<!doctype html><title>test</title>');
      return;
    }
    const plik = path.join(korzen, sciezka === '/' ? 'index.html' : sciezka);
    try {
      if (!plik.startsWith(korzen + path.sep)) throw new Error('poza folderem');
      const dane = await fs.readFile(plik);
      odpowiedz.writeHead(200, { 'content-type': TYPY[path.extname(plik)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(dane);
    } catch {
      odpowiedz.writeHead(404).end();
    }
  });
  return new Promise((dobrze, zle) => {
    serwer.once('error', zle);
    serwer.listen(port, 'localhost', () => dobrze({
      adres: `http://localhost:${serwer.address().port}`,
      zamknij: () => new Promise((koniec) => { serwer.close(koniec); serwer.closeAllConnections(); }),
    }));
  });
}

module.exports = { uruchom, PUSTA };

if (require.main === module) {
  uruchom(path.join(__dirname, '..'), Number(process.argv[2])).catch((blad) => { console.error(blad); process.exit(1); });
}
