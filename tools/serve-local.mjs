#!/usr/bin/env node
/* Run the whole thing on your own computer:  npm start
 * Serves the page and scans every 15 minutes for as long as this window stays open. */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runScan, scanPrices, view, SCAN_MINUTES } from '../scanner/scan.mjs';
import { history } from '../scanner/prices.mjs';
import { fileStore } from '../scanner/file-store.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
try { process.loadEnvFile(join(root, '.env')); } catch { /* no .env file, or an older Node */ }
const file = process.env.LUMEN_DATA || join(root, '.data', 'news.json');
const store = fileStore(file), priceStore = fileStore(file.replace(/(\.json)?$/, '-prices.json')), key = process.env.EODHD_KEY;
const port = Number(process.env.PORT) || 8899;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

async function scan() {
  try {
    const r = await runScan(store);
    console.log(new Date().toLocaleTimeString(), `scan: ${r.added} new, ${r.total} kept, ${r.ok}/${r.of} feeds`, r.failed.join('; '));
  } catch (e) { console.error(new Date().toLocaleTimeString(), e.message); }
  if (!key) return;
  try {
    const r = await scanPrices(store, priceStore, { key });
    console.log(new Date().toLocaleTimeString(), `prices: ${r.got} updated of ${r.asked} asked`, r.error ? r.error.text : '');
  } catch (e) { console.error(new Date().toLocaleTimeString(), 'prices:', e.message); }
}

http.createServer(async (req, res) => {
  const send = (code, type, body) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); };
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/news') {
      const { data } = await store.read();
      if (!data) return send(503, 'application/json', JSON.stringify({ error: 'The first scan is still running. Try again in a few seconds.' }));
      return send(200, 'application/json', JSON.stringify(view(data, Math.min(30, Math.max(1, Number(url.searchParams.get('days')) || 7)), Date.now(),
        { prices: key ? (await priceStore.read()).data : null, why: key ? null : 'nokey' })));
    }
    /* this server only answers this computer, so prices need no password here */
    if (url.pathname === '/api/prices') {
      const h = history((await priceStore.read()).data, url.searchParams.get('t') || '');
      return send(h ? 200 : 404, 'application/json', JSON.stringify(h || { error: 'No prices saved for this one.' }));
    }
    /* only the page itself is served, never the rest of the folder */
    const path = url.pathname === '/' ? 'index.html' : normalize(decodeURIComponent(url.pathname)).replace(/^[/\\]+/, '');
    if (path !== 'index.html' && !path.startsWith('assets' + sep)) return send(404, 'text/plain', 'Not found');
    send(200, TYPES[extname(path)] || 'application/octet-stream', await readFile(join(root, path)));
  } catch (e) { send(e.code === 'ENOENT' ? 404 : 500, 'text/plain', e.code === 'ENOENT' ? 'Not found' : 'Error'); }
}).listen(port, '127.0.0.1', () => console.log(`Lumen is running at http://localhost:${port}`));

const { data } = await store.read();
if (!data || Date.now() - data.scannedAt > SCAN_MINUTES * 60e3) scan();
setInterval(scan, SCAN_MINUTES * 60e3);
