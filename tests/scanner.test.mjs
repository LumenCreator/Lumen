import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, findCountries, findCompanies } from '../scanner/classify.mjs';
import { parseFeed, runScan, view, countryActivity, sameStory } from '../scanner/scan.mjs';

const biz = { biz: true, outlet: 'X' }, gen = { outlet: 'X' };
const DAY = 864e5;

test('countries: longest name wins, and look-alikes are not countries', () => {
  assert.deepEqual(findCountries('South Sudan and Sudan sign oil deal'), ['SS', 'SD']);
  assert.deepEqual(findCountries('Guinea-Bissau, Papua New Guinea and Guinea'), ['GW', 'PG', 'GN']);
  assert.deepEqual(findCountries('Latin America stocks rise; New Mexico bill; Bank of America profit'), []);
  assert.deepEqual(findCountries('Tensions in the South China Sea'), []);
  assert.deepEqual(findCountries('North Korea fires missile near South Korea'), ['KP', 'KR']);
  assert.deepEqual(findCountries('Tell us about it, the US said'), ['US']);
  assert.deepEqual(findCountries('A polish for the turkey'), []);
  assert.deepEqual(findCountries("Japan's exports to Nigeria, not Niger"), ['JP', 'NG', 'NE']);
});

test('companies: ambiguous everyday words do not become tickers', () => {
  assert.deepEqual(findCompanies('Fires in the Amazon rainforest'), []);
  assert.deepEqual(findCompanies('An apple pie recipe on a gold medal day'), []);
  assert.deepEqual(findCompanies('Amazon to cut jobs as Woolworths and BHP gain').sort(), ['AMZN', 'BHP', 'WOW.AX']);
});

test('general news is kept only when the headline moves money', () => {
  assert.equal(classify('Man arrested after robbery at local park', '', gen), null);
  assert.equal(classify('Villagers celebrate harvest festival', '', gen), null);
  assert.equal(classify('England beat Australia in cricket World Cup', '', biz), null);
  assert.equal(classify('Buying salmon? What the label says', '', biz), null);
  assert.equal(classify('Brazil imposes tariffs on Chinese steel', '', gen).k, 'trade');
});

test('set phrases are not read literally', () => {
  assert.notEqual(classify('Copper caught in tug of war between AI and supply', '', biz).k, 'conflict');
  assert.equal(classify('US and China edge towards trade war', '', gen).k, 'trade');
  assert.equal(classify('Raids across the West Bank', '', gen), null);
});

test('direction is only recorded when the headline states it', () => {
  assert.equal(classify('Bank of England cuts interest rates', '', biz).f.rates, -0.5);
  assert.equal(classify('Oil prices surge after attack', '', biz).f.oil, 0.5);
  assert.equal(classify('Bank of England holds interest rates', '', biz).f.rates, undefined);
});

test('story is filed under the country the headline names first; home country is a fallback', () => {
  assert.equal(classify('Japan and China agree trade deal', '', gen).countries[0], 'JP');
  assert.deepEqual(classify('Retail sales jump in November', '', { ...biz, home: 'AU' }).countries, ['AU']);
  assert.equal(classify('China retail sales jump', '', { ...biz, home: 'AU' }).countries[0], 'CN');
});

const rss = (items) => '<rss><channel>' + items.map(([t, u, d, s]) =>
  `<item><title><![CDATA[${t}]]></title><link>${u}</link>${d ? `<pubDate>${new Date(d).toUTCString()}</pubDate>` : ''}<description>${s || ''}</description></item>`).join('') + '</channel></rss>';

test('feed parsing: entities, unsafe links, tracking codes, missing and future dates', () => {
  const now = Date.UTC(2026, 0, 10);
  const items = parseFeed(rss([
    ['Shell &amp; BP&#8217;s profits', 'https://a.com/1?utm_source=x&amp;id=2', now - 1000, '&lt;p&gt;Big &lt;b&gt;rise&lt;/b&gt;&lt;/p&gt;'],
    ['Bad link', 'javascript:alert(1)', now],
    ['No date', 'https://a.com/3'],
    ['From the future', 'https://a.com/4', now + DAY]
  ]), now);
  assert.equal(items.length, 3);
  assert.equal(items[0].title, 'Shell & BP’s profits');
  assert.equal(items[0].url, 'https://a.com/1?id=2');
  assert.equal(items[0].summary, 'Big rise');
  assert.equal(items[1].dated, false);
  assert.equal(items[2].t, now);
});

const mem = () => { let d = null, v = 0; return { async read() { return { data: structuredClone(d), etag: String(v) }; }, async write(s, e) { if (e !== String(v)) return false; d = structuredClone(s); v++; return true; }, get: () => d }; };
const server = (map) => async (url) => { const b = map[url]; if (b instanceof Error) throw b; if (!b) return new Response('', { status: 500 }); return new Response(b); };
const A = { id: 'a', outlet: 'Alpha', biz: true, url: 'https://a.com/f' }, Bb = { id: 'b', outlet: 'Beta', url: 'https://b.com/f' };

test('same story from two outlets becomes one story with both links; a rescan adds nothing', async () => {
  const now = Date.now(), store = mem();
  const fetch = server({
    [A.url]: rss([['US Senate passes chip export controls after Nvidia scandal', 'https://a.com/1', now - 2e6], ['Seoul shares end higher on tech gains', 'https://a.com/2', now - 3e6]]),
    [Bb.url]: rss([['US Congress passes AI chip export restrictions after Nvidia scandal', 'https://b.com/1', now - 1e6], ['Seoul shares end lower on tech losses, stocks slump', 'https://b.com/2', now - 1e6]])
  });
  const r = await runScan(store, { now, fetch, sources: [A, Bb] });
  assert.equal(r.total, 3);
  const chip = store.get().stories.find((s) => /Senate/.test(s.h));
  assert.deepEqual(chip.outlets.map((o) => o.src), ['Alpha', 'Beta']);
  assert.equal((await runScan(store, { now: now + 9e5, fetch, sources: [A, Bb] })).added, 0);
});

test('one feed down is reported and does not stop the scan', async () => {
  const now = Date.now(), store = mem();
  const r = await runScan(store, { now, sources: [A, Bb], fetch: server({ [A.url]: rss([['China cuts tariffs', 'https://a.com/1', now]]), [Bb.url]: new Error('ECONNRESET') }) });
  assert.equal(r.ok, 1);
  assert.match(r.failed[0], /^b: ECONNRESET/);
});

test('when every feed fails, the saved scan time does not move', async () => {
  const now = Date.now(), store = mem();
  await runScan(store, { now, sources: [A], fetch: server({ [A.url]: rss([['China cuts tariffs', 'https://a.com/1', now]]) }) });
  await assert.rejects(runScan(store, { now: now + 9e5, sources: [A], fetch: server({}) }));
  assert.equal(store.get().scannedAt, now);
});

test('stories older than 30 days are dropped', async () => {
  const now = Date.now(), store = mem();
  await runScan(store, { now, sources: [A], fetch: server({ [A.url]: rss([['China cuts tariffs', 'https://a.com/1', now]]) }) });
  await runScan(store, { now: now + 31 * DAY, sources: [A], fetch: server({ [A.url]: rss([['India raises tariffs on steel', 'https://a.com/9', now + 31 * DAY]]) }) });
  assert.deepEqual(store.get().stories.map((s) => s.url), ['https://a.com/9']);
});

test('"unusual" needs real history, and compares a country with itself', () => {
  const now = Date.now(), S = (c, age) => ({ countries: [c], t: now - age * DAY });
  const stories = [];
  for (let d = 0; d < 10; d++) for (let i = 0; i < 20; i++) stories.push(S('US', d + 0.5));
  for (let i = 0; i < 6; i++) stories.push(S('PE', 0.2));
  const a = countryActivity(stories, now - 10 * DAY, now);
  assert.equal(a.US.unusual, false);
  assert.equal(a.PE.unusual, true);
  assert.equal(countryActivity(stories, now - 2 * DAY, now).PE.ratio, undefined);
});

test('opposite market moves and different countries are never merged', () => {
  const m = (h, c) => ({ h, src: 'Z' + h.length, t: 1e12, countries: c });
  assert.equal(sameStory(m('Seoul shares end higher on tech', ['KR']), m('Seoul shares end lower on tech', ['KR'])), false);
  assert.equal(sameStory(m('Central bank raises interest rates again', ['TR']), m('Central bank raises interest rates again', ['BR'])), false);
});

test('the page gets days it asked for, without internal fields', async () => {
  const now = Date.now(), store = mem();
  await runScan(store, { now, sources: [A], fetch: server({ [A.url]: rss([['China cuts tariffs', 'https://a.com/1', now], ['India raises tariffs on steel', 'https://a.com/2', now - 5 * DAY]]) }) });
  const v = view(store.get(), 2, now);
  assert.equal(v.stories.length, 1);
  assert.equal('base' in v.stories[0], false);
});
