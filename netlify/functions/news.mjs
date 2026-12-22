/* GET /api/news?days=7 — the saved stories, ideas and prices, for the page. */
import { runScan, view, SCAN_MINUTES } from '../../scanner/scan.mjs';
import { access, refuse } from '../../scanner/access.mjs';
import { blobStore } from '../../scanner/blob-store.mjs';

export default async (req) => {
  const a = access(req, process.env.LUMEN_PASSWORD);
  if (!a.ok) return refuse();
  const days = Math.min(30, Math.max(1, Number(new URL(req.url).searchParams.get('days')) || 7));
  const store = blobStore();
  let { data } = await store.read();
  /* Straight after a deploy nothing is saved yet, and preview deploys never run the schedule.
     Scan now rather than show an empty page. The age limit also stops this being used to
     make the site hammer the feeds. */
  if (!data || Date.now() - data.scannedAt > 2 * SCAN_MINUTES * 60e3) {
    try { await runScan(store, { timeout: 5000 }); ({ data } = await store.read()); }
    catch (e) { console.error('catch-up scan failed:', e.message); }
  }
  if (!data) return Response.json({ error: 'No news has been collected yet. Try again in a minute.' }, { status: 503 });
  const key = !!process.env.EODHD_KEY, prices = key && a.prices ? (await blobStore('prices').read()).data : null;
  /* a locked site's answers must never sit in a shared cache */
  return Response.json(view(data, days, Date.now(), { prices, why: key ? a.why : 'nokey', locked: a.locked }),
    { headers: { 'cache-control': a.locked ? 'private, no-store' : 'public, max-age=60' } });
};

export const config = { path: '/api/news', method: 'GET' };
