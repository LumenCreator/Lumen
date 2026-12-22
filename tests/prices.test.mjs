import test from 'node:test';
import assert from 'node:assert/strict';
import { priceSymbol, closeTime, expected, parseEod, refreshPrices, wanted, quotes } from '../scanner/prices.mjs';
import { access, unlock } from '../scanner/access.mjs';

const DAY = 864e5, NOW = Date.UTC(2026, 5, 18, 23);          /* Thursday evening, after New York closed */

test('tickers are translated, and names that are not shares are never looked up', () => {
  assert.deepEqual(['EWJ', 'BHP.AX', 'GLEN.L', 'RHM.DE', '005930.KS', 'BRK.B', 'NOVO-B.CO'].map(priceSymbol), ['EWJ.US', 'BHP.AU', 'GLEN.LSE', 'RHM.XETRA', '005930.KO', 'BRK-B.US', 'NOVO-B.CO']);
  /* on the US market LI is a car maker and TTF is a Thai fund */
  for (const t of ['LI', 'TTF', 'CL=F', 'BTC', 'VIX', '7203.T', '0700.HK', 'SUNPHARMA.NS', null]) assert.equal(priceSymbol(t), null, String(t));
});

test('closing times follow each market and its summer time', () => {
  assert.equal(new Date(closeTime('EWJ', '2026-06-18')).toISOString(), '2026-06-18T20:00:00.000Z');
  assert.equal(new Date(closeTime('EWJ', '2026-12-18')).toISOString(), '2026-12-18T21:00:00.000Z');
  assert.equal(new Date(closeTime('BHP.AX', '2026-12-18')).toISOString(), '2026-12-18T05:12:00.000Z');
  assert.equal(expected('EWJ', NOW), '2026-06-18');
  assert.equal(expected('EWJ', Date.UTC(2026, 5, 18, 20, 10)), '2026-06-17', 'not published yet');
  assert.equal(expected('EWJ', Date.UTC(2026, 5, 21, 12)), '2026-06-19', 'Sunday');
  assert.equal(expected('BHP.AX', NOW), '2026-06-18');
});

test('odd rows are skipped', () => {
  const p = parseEod([{ warning: 'Data is limited by one year' }, { date: '2026-06-02', close: 11, adjusted_close: 10.5 }, { date: '2026-06-01', close: 10, adjusted_close: 9.5 }, { date: '2026-06-03', close: 0, adjusted_close: 0 }]);
  assert.deepEqual(p, { dates: ['2026-06-01', '2026-06-02'], v: [9.5, 10.5], last: 11 });
  assert.equal(parseEod([]), null); assert.equal(parseEod({ error: 'x' }), null);
});

/* a stand-in for EODHD */
function service({ limit = 20, used = 0, extra = 0, status = {}, lastDay = '2026-06-18' } = {}) {
  const calls = [];
  const f = async (url, o) => {
    assert.ok(!/api_token|KEY/.test(url), 'the key is never in the address');
    assert.equal(o.headers.authorization, 'Bearer KEY');
    if (url.includes('/user')) return status.user ? new Response('no', { status: status.user }) : Response.json({ dailyRateLimit: limit, apiRequests: used, apiRequestsDate: '2026-06-18', extraLimit: extra });
    const s = decodeURIComponent(url.match(/eod\/([^?]+)/)[1]); calls.push(s);
    return status[s] ? new Response('no', { status: status[s] }) : Response.json([{ date: '2026-06-16', close: 10, adjusted_close: 10 }, { date: lastDay, close: 11, adjusted_close: 11 }]);
  };
  return { f, calls };
}
const want = (n, first = 0) => ({ core: n, list: Array.from({ length: n }, (_, i) => ({ t: 'AA' + i, s: 'AA' + i + '.US', first: i < first })) });
const run = (st, w, sv, now = NOW) => refreshPrices(st, w, { key: 'KEY', now, fetch: sv.f });

test('the free plan is never overspent and ideas come first', async () => {
  const sv = service({ used: 8 }), r = await run(null, want(40, 3), sv);
  assert.equal(sv.calls.length, 6, '12 left, 6 kept back for later ideas');
  assert.deepEqual(sv.calls.slice(0, 3).sort(), ['AA0.US', 'AA1.US', 'AA2.US']);
  assert.equal(r.state.limit, 20);
  const none = service({ used: 20 }); await run(null, want(40, 3), none); assert.equal(none.calls.length, 0);
  const bonus = service({ used: 20, extra: 500 }); await run(null, want(40, 3), bonus); assert.equal(bonus.calls.length, 24, 'bonus requests load new tickers');
});

test('up-to-date prices are not asked for again, and a holiday is asked twice at most', async () => {
  const { state } = await run(null, want(2, 2), service());
  const again = service(); await run(state, want(2, 2), again); assert.equal(again.calls.length, 0);
  const hol = service({ lastDay: '2026-06-17' }), one = await run(null, want(1, 1), hol);
  for (let i = 1; i < 12; i++) await run(one.state, want(1, 1), hol, NOW + i * 36e5);
  assert.equal(hol.calls.length, 2);
});

test('a bad key, a used-up allowance and an unknown ticker', async () => {
  const bad = await run(null, want(3, 3), service({ status: { user: 401 } })); assert.equal(bad.state.error.code, 'key');
  const over = await run(null, want(9, 9), service({ status: { 'AA0.US': 402 } })); assert.equal(over.state.error.code, 'limit');
  const sv = service({ status: { 'AA0.US': 404 } }), miss = await run(null, want(1, 1), sv); await run(miss.state, want(1, 1), sv, NOW + 5 * DAY);
  assert.equal(sv.calls.length, 1, 'not asked again for a month');
  const kept = await run((await run(null, want(1, 1), service())).state, want(1, 1), service({ status: { 'AA0.US': 500 } }), NOW + DAY);
  assert.equal(quotes(kept.state).AA0.last, 11, 'the old price stays, with its own date');
});

test('wanted: live ideas, then funds of busy countries, then companies', () => {
  const l = { checks: [{ k: 'fresh', state: 'pass' }], moves: [{ t: 'EWA', dir: 1, kind: 'fund' }, { t: 'FXA', dir: -1, kind: 'currency' }] };
  const w = wanted([l], [], { JP: { us: 'EWJ' }, KR: { us: 'EWY' } }, { KR: { n24: 9 } }, ['LI', 'NVDA'], NOW);
  assert.deepEqual(w.list.map((x) => x.t), ['EWA', 'EWY', 'EWJ', 'NVDA']);
  assert.equal(w.core, 3);
});

test('the lock', async () => {
  const PW = 'correct horse battery', req = (c) => new Request('https://x/api/news', { headers: c ? { cookie: c } : {} }), post = (b) => new Request('https://x/api/unlock', { method: 'POST', body: b });
  assert.deepEqual([access(req(), '').ok, access(req(), '').prices], [true, false], 'no password: news only');
  assert.equal(access(req(), 'short').prices, false);
  assert.equal(access(req(), PW).ok, false);
  assert.equal(access(req('lumen=nope'), PW).ok, false);
  for (const b of ['{"password":"wrong"}', '{}', 'junk']) { const r = await unlock(post(b), PW); assert.equal(r.status, 401); assert.equal(r.headers.get('set-cookie'), null); }
  assert.equal((await unlock(post('{"password":""}'), '')).status, 401, 'no password set: nothing to unlock');
  const ok = await unlock(post(JSON.stringify({ password: PW })), PW), set = ok.headers.get('set-cookie');
  assert.match(set, /HttpOnly; Secure; SameSite=Strict/); assert.ok(!set.includes(PW));
  const a = access(req('other=1; ' + set.split(';')[0]), PW); assert.deepEqual([a.ok, a.prices], [true, true]);
  assert.equal(access(req(set.split(';')[0]), PW + '2').ok, false, 'changing the password locks every device');
});
