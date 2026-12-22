import test from 'node:test';
import assert from 'node:assert/strict';
import { findLeads, leads, moveSince, outcome, luck, logIdeas } from '../scanner/leads.mjs';
import { parseEcb, series, fixTime, fxSummary } from '../scanner/fx.mjs';
import { closeTime } from '../scanner/prices.mjs';
import { classify } from '../scanner/classify.mjs';

const HOUR = 36e5, DAY = 24 * HOUR, NOW = Date.UTC(2026, 5, 18, 18);       /* a Thursday */
let n = 0;
function story(h, { srcs = ['Alpha', 'Beta'], age = 5 * HOUR, summary = '' } = {}) {
  const c = classify(h, summary, { biz: true, outlet: srcs[0] });
  assert.ok(c, 'the scan itself should keep: ' + h);
  return { id: 's' + n++, h, t: NOW - age, updated: NOW - age, imp: c.imp, k: c.k, countries: c.countries, tickers: c.tickers, outlets: srcs.map((src) => ({ src, url: 'https://x/' + src, t: NOW - age, h })) };
}
const find = (h, o) => findLeads([story(h, o)], NOW).map((l) => l.event + ':' + l.c + (l.subject ? ':' + l.subject : ''));
const dirs = (l) => Object.fromEntries(l.moves.map((m) => [m.code || m.t, m.dir]));

test('ordinary news is not an idea', () => {
  for (const h of ['Seoul shares end lower on tech losses', 'Hong Kong home prices set to rise next year', 'Mortgage rates rise in Canada', 'EU regrets new US chip export restrictions as China vows countermeasures',
    'Korea Aerospace wins 233 bln-won engine deal from Boeing', 'Trump raises tariff questions at G20 economy summit']) assert.deepEqual(find(h), [], h);
});

test('each idea lands on the country it is about', () => {
  assert.deepEqual(find('US imposes new tariffs on Indian steel'), ['trade_hit:IN']);
  assert.deepEqual(find('Brazil imposes new tariffs on steel', { summary: 'China is the biggest supplier' }), []);
  assert.deepEqual(find('Anglo American copper mine in Chile ordered to suspend operations after spill'), ['supply_cut:CL:Copper']);
  assert.deepEqual(find('Bank of Japan raises interest rates to 1.5%'), ['rates_up:JP']);
  assert.deepEqual(find('Oil tankers hit by naval mines in Hormuz, Iran says'), ['oil_shock:IR']);
  assert.deepEqual(find('US and India sign trade deal'), ['trade_relief:US', 'trade_relief:IN']);
  assert.deepEqual(find('Boeing wins $5bn order from Qatar Airways'), ['company_up:QA:BA']);
});

test('directions', () => {
  const one = (h) => dirs(findLeads([story(h)], NOW)[0]);
  assert.deepEqual(one('Bank of England raises interest rates'), { GBP: 1, EWU: -1 });
  assert.deepEqual(one('Reserve Bank of Australia cuts cash rate'), { EWA: 1, AUD: -1 });
  assert.deepEqual(one('US lifts sanctions on Turkey'), { SPY: 1, USD: 1 });
});

test('a producer in the country that lost supply is never suggested', () => {
  const l = findLeads([story('Lithium mines shut down across Australia')], NOW)[0];
  assert.equal(l.c, 'AU');
  assert.ok(!l.moves.some((m) => m.t === 'PLS.AX') && l.moves.some((m) => m.t === 'ALB'));
});

const xml = (rates) => '<Cube>' + rates.map(([d, usd, jpy]) => `<Cube time="${d}"><Cube currency="USD" rate="${usd}"/><Cube currency="JPY" rate="${jpy}"/></Cube>`).join('') + '</Cube>';
/* 14 working days ending 18 June; the yen wobbles about 0.2% a day, then takes a last step */
function fxWith(last) {
  const out = []; let d = NOW, v = [];
  while (v.length < 14) { const x = new Date(d); if (x.getUTCDay() % 6) v.unshift(x.toISOString().slice(0, 10)); d -= DAY; }
  v.forEach((day, i) => out.push([day, 1.1, i === 13 ? last : 160 + (i % 2) * 0.3]));
  return parseEcb(xml(out.reverse()));                                      /* the file is newest first */
}

test('exchange rates: newest last, and a stronger yen reads as a rise', () => {
  const fx = fxWith(150);
  assert.equal(fx.dates.at(-1), '2026-06-18');
  const yen = { dates: fx.dates, v: series(fx, 'JPY'), time: fixTime };
  assert.ok(moveSince(yen, NOW - 10 * HOUR).change > 0.05);
  assert.equal(moveSince(yen, NOW), null, 'nothing set since');
  assert.equal(series(fx, 'XXX'), null);
  assert.ok(fxSummary(fx).JPY.typical > 0);
  assert.throws(() => parseEcb('<html>sorry</html>'));
});

const verdict = (h, o, fx) => leads([story(h, o)], fx || null, NOW)[0];
test('verdicts', () => {
  const H = 'Bank of Japan raises interest rates to 1.5%';
  assert.equal(verdict(H).verdict, 'check');
  assert.equal(verdict(H, { srcs: ['Alpha'] }).verdict, 'early');
  assert.equal(verdict('Bank of Japan may raise interest rates, sources say rate hike likely').verdict, 'early');
  assert.equal(verdict(H, { age: 4 * DAY }).verdict, 'late');
  assert.equal(verdict('US imposes new tariffs on Indian steel').verdict, 'risk');
  assert.equal(verdict(H, { age: 10 * HOUR }, fxWith(150)).verdict, 'late', 'the yen already jumped');
  assert.equal(verdict(H, { age: 10 * HOUR }, fxWith(159.9)).verdict, 'check', 'the yen has not reacted');
  assert.equal(verdict('US Federal Reserve raises interest rates', { srcs: ['US Federal Reserve'] }).verdict, 'check', 'a central bank confirms itself');
});

test('nothing is called an opportunity while a check is unknown', () => {
  const many = Array.from({ length: 30 }, (_, i) => story('Bank of Japan raises interest rates to 1.5%', { age: (i + 1) * 6 * HOUR, srcs: ['A' + i, 'B' + i] }));
  for (const l of leads(many, fxWith(160), NOW)) {
    assert.notEqual(l.verdict, 'opportunity');
    assert.ok(l.checks.some((c) => c.state === 'unknown'));
  }
});

test('repeat coverage is one idea and old ideas drop off', () => {
  const H = 'Bank of Japan raises interest rates';
  const l = leads([story(H, { srcs: ['Alpha'] }), story(H + ' again', { srcs: ['Beta'], age: 9 * HOUR }), story(H, { age: 20 * DAY })], null, NOW);
  assert.equal(l.length, 1);
  assert.equal(l[0].outlets, 2);
});

test('a new incident in an old war is not fresh, and one side’s claim is not proof', () => {
  const now = story('Oil tankers hit by naval mines in Hormuz'), old = story('ECB raises interest rates again amid Iran war energy inflation', { age: 5 * DAY });
  assert.equal(leads([now], null, NOW)[0].verdict, 'check');
  const l = leads([now, old], null, NOW).find((x) => x.event === 'oil_shock');
  assert.equal(l.verdict, 'late');
  assert.match(l.checks.find((c) => c.k === 'fresh').text, /at least 5 days/);
  assert.equal(verdict('Iran Claims Two More Oil Tankers Hit Naval Mines in Hormuz').verdict, 'early');
  assert.deepEqual(find('Iran’s Military Has Seized the Country’s Oil Wealth to Fund a War Machine'), []);
});

/* ---------- with share prices ---------- */
/* weekday closes ending on the day before NOW, wobbling 1% a day, then `step` on the last day */
function shares(sym, t, step = 0, n = 200) {
  const dates = []; let d = NOW - DAY;
  while (dates.length < n) { const x = new Date(d); if (x.getUTCDay() % 6) dates.unshift(x.toISOString().slice(0, 10)); d -= DAY; }
  const v = dates.map((_, i) => 100 + (i % 2)); v[n - 1] = v[n - 2] * (1 + step);
  return { symbols: { [sym]: { t, dates, v, last: v.at(-1) } } };
}
const cut = (prices, log) => leads([story('Reserve Bank of Australia cuts cash rate', { age: 30 * HOUR })], null, NOW, { prices, log })[0];

test('a share that already jumped is too late, one that fell disagrees, a quiet one passes', () => {
  assert.equal(cut(shares('EWA.US', 'EWA', 0.05)).verdict, 'late');
  assert.equal(cut(shares('EWA.US', 'EWA', -0.05)).verdict, 'against');
  const q = cut(shares('EWA.US', 'EWA', 0.004));
  assert.equal(q.verdict, 'check');
  assert.equal(q.checks.find((c) => c.k === 'early').state, 'pass');
  assert.ok(Math.abs(q.moves.find((m) => m.t === 'EWA').since.change - 0.004) < 1e-9);
});

test('missing prices are said to be missing', () => {
  const early = (p) => cut(p).checks.find((c) => c.k === 'early');
  assert.match(early(null).text, /not connected/);
  assert.match(early({ symbols: {} }).text, /still being collected/);
  assert.match(early({ symbols: { 'EWA.US': { missing: true } } }).text, /no price source/);
});

test('an opportunity needs a real track record', () => {
  const p = shares('EWA.US', 'EWA', 0.004), s = p.symbols['EWA.US'];
  p.symbols['ZZZ.US'] = { t: 'ZZZ', dates: s.dates, v: s.dates.map((_, i) => 100 * 1.004 ** i) };        /* always rising */
  p.symbols['YYY.US'] = { t: 'YYY', dates: s.dates, v: s.dates.map((_, i) => 100 * 1.004 ** -i) };
  const past = (t, k, i0 = 0) => Array.from({ length: k }, (_, i) => ({ event: 'rates_down', t, dir: 1, kind: 'fund', first: closeTime('EWA', s.dates[20 + (i0 + i) * 8]) - HOUR }));
  assert.equal(cut(p, past('ZZZ', 7)).verdict, 'check', 'seven is not enough');
  assert.equal(cut(p, past('ZZZ', 8)).verdict, 'opportunity');
  const mixed = cut(p, [...past('ZZZ', 5), ...past('YYY', 4, 5)]);
  assert.equal(mixed.verdict, 'weak');
  assert.match(mixed.checks.find((c) => c.k === 'history').text, /5 of 9 .*luck/);
});

test('the track record never uses a price from before the news', () => {
  const p = shares('EWA.US', 'EWA'), s = p.symbols['EWA.US'], day = s.dates[50];
  s.v = s.v.map((_, i) => (i <= 50 ? 100 : 200));                                                     /* doubles overnight after the news */
  assert.equal(outcome({ t: 'EWA', kind: 'fund', dir: 1, first: closeTime('EWA', day) + HOUR }, { prices: p }), 0, 'the jump was gone by the first price you could get');
  assert.equal(outcome({ t: 'EWA', kind: 'fund', dir: 1, first: NOW - 400 * DAY }, { prices: p }), null, 'older than the prices held');
  assert.equal(outcome({ t: 'EWA', kind: 'fund', dir: 1, first: NOW - 2 * DAY }, { prices: p }), null, 'not finished yet');
});

test('luck, and writing ideas down once', () => {
  assert.ok(Math.abs(luck(8, 8) - 1 / 256) < 1e-12 && Math.abs(luck(4, 2) - 11 / 16) < 1e-12);
  const l = leads([story('Reserve Bank of Australia cuts cash rate')], null, NOW), log = logIdeas([], l, NOW);
  assert.deepEqual([log.length, log[0].t, log[0].dir], [1, 'EWA', 1]);
  assert.equal(logIdeas(log, l, NOW).length, 1);
  assert.equal(logIdeas([], leads([story('Reserve Bank of Australia cuts cash rate', { srcs: ['Alpha'] })], null, NOW), NOW).length, 0, 'unconfirmed ideas are not counted');
});
