// Lokale Vorschau ohne Abhängigkeiten: node tools/vorschau.mjs  ->  http://localhost:8080
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT) || 8080;
const TYPEN = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ttf': 'font/ttf', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' };

createServer(async (req, res) => {
  let pfad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (pfad.startsWith('/_privat') || pfad.startsWith('/.')) { res.writeHead(403); return res.end(); }
  let datei = join(WURZEL, normalize(pfad));
  if (!datei.startsWith(WURZEL)) { res.writeHead(403); return res.end(); }
  try {
    if ((await stat(datei)).isDirectory()) datei = join(datei, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPEN[extname(datei)] || 'application/octet-stream' });
    res.end(await readFile(datei));
  } catch {
    res.writeHead(404, { 'Content-Type': TYPEN['.html'] });
    res.end(await readFile(join(WURZEL, '404.html')));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Vorschau: http://localhost:${PORT}`));
