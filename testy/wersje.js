// Prawdziwy kod starszych wersji z historii repozytorium.
'use strict';
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const git = (...arg) => execFileSync('git', ['-C', REPO, ...arg], { maxBuffer: 1 << 26 });

// Zapisuje pliki aplikacji w folderze i zwraca jego ścieżkę.
// Commit wersji szukamy po opisie („v1.6: …”), bo numery commitów mogą się zmienić.
function kodWersji(wersja, folder = fs.mkdtempSync(path.join(os.tmpdir(), 'winna-' + wersja))) {
  const linia = git('log', '--format=%H %s').toString().split('\n').find((l) => new RegExp(`^\\S+ ${wersja.replace('.', '\\.')}(?::|$)`).test(l));
  if (!linia) throw new Error('W historii nie ma wersji ' + wersja);
  const commit = linia.split(' ')[0];
  for (const plik of git('ls-tree', '--name-only', commit).toString().trim().split('\n')) {
    if (/\.(?:js|html|css|png|webmanifest)$/.test(plik)) fs.writeFileSync(path.join(folder, plik), git('show', `${commit}:${plik}`));
  }
  return folder;
}

module.exports = { kodWersji, REPO };
