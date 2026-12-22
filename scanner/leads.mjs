/* Turn saved stories into ideas, and test each idea.
 *
 * A story becomes an idea only when its headline says a specific kind of thing happened, one
 * that is known to push a particular price in a particular direction. Everything else is just
 * news. Then every idea has to pass the same six checks. Any check that cannot be made yet is
 * reported as "not checked", never as passed, so nothing reaches "opportunity" without a price
 * and a track record behind it. */
import { CURRENCY, series, fixTime } from './fx.mjs';
import { history, priceSymbol, closeTime } from './prices.mjs';
import { SOURCES } from './sources.mjs';
import { findCompanies, findCountries } from './classify.mjs';

const HOUR = 3600e3, DAY = 24 * HOUR;
const WINDOW = 5 * DAY, FRESH = 72 * HOUR;
export const SIMILAR_NEEDED = 8;
const OFFICIAL = new Set(SOURCES.filter((s) => s.official).map((s) => s.outlet));

/* Funds that follow one country's share market. `asx` is listed in Australia. */
export const FUNDS = {
  AU: { us: 'EWA', asx: 'A200.AX' }, US: { us: 'SPY', asx: 'IVV.AX' }, JP: { us: 'EWJ', asx: 'IJP.AX' }, KR: { us: 'EWY', asx: 'IKO.AX' }, CN: { us: 'FXI', asx: 'IZZ.AX' },
  IN: { us: 'INDA', asx: 'NDIA.AX' }, EU: { us: 'EZU', asx: 'IEU.AX' }, GB: { us: 'EWU' }, DE: { us: 'EWG' }, FR: { us: 'EWQ' }, IT: { us: 'EWI' }, ES: { us: 'EWP' },
  NL: { us: 'EWN' }, CH: { us: 'EWL' }, SE: { us: 'EWD' }, NO: { us: 'NORW' }, DK: { us: 'EDEN' }, PL: { us: 'EPOL' }, GR: { us: 'GREK' }, TR: { us: 'TUR' }, CA: { us: 'EWC' }, MX: { us: 'EWW' },
  BR: { us: 'EWZ' }, CL: { us: 'ECH' }, PE: { us: 'EPU' }, AR: { us: 'ARGT' }, TW: { us: 'EWT' }, HK: { us: 'EWH' }, SG: { us: 'EWS' }, MY: { us: 'EWM' }, ID: { us: 'EIDO' }, TH: { us: 'THD' },
  PH: { us: 'EPHE' }, VN: { us: 'VNM' }, NZ: { us: 'ENZL' }, ZA: { us: 'EZA' }, IL: { us: 'EIS' }, SA: { us: 'KSA' }, AE: { us: 'UAE' }, QA: { us: 'QAT' }
};
const FX_FUNDS = { JPY: 'FXY', EUR: 'FXE', GBP: 'FXB', AUD: 'FXA', CAD: 'FXC', CHF: 'FXF', USD: 'UUP' };

/* What to look at when supply of something is cut. `c` is where the company mainly produces:
   the country that lost the supply is not the one that gains from it. */
const COMMODITIES = [
  { n: 'Copper', re: /\bcopper\b/i, buy: [['FCX', 'Freeport-McMoRan', 'US'], ['COPX', 'Copper miners fund', '']] },
  { n: 'Lithium', re: /\blithium\b/i, buy: [['PLS.AX', 'PLS (Pilbara Minerals)', 'AU'], ['ALB', 'Albemarle', 'US']] },
  { n: 'Iron ore', re: /\biron ore\b/i, buy: [['FMG.AX', 'Fortescue', 'AU'], ['RIO', 'Rio Tinto', 'AU'], ['VALE', 'Vale', 'BR']] },
  { n: 'Rare earths', re: /\brare[- ]earths?\b/i, buy: [['LYC.AX', 'Lynas Rare Earths', 'AU'], ['MP', 'MP Materials', 'US']] },
  { n: 'Uranium', re: /\buranium\b/i, buy: [['CCJ', 'Cameco', 'CA'], ['PDN.AX', 'Paladin Energy', 'NA'], ['URA', 'Uranium fund', '']] },
  { n: 'Cobalt', re: /\bcobalt\b/i, buy: [['GLEN.L', 'Glencore', 'CD']] },
  { n: 'Nickel', re: /\bnickel\b/i, buy: [['VALE', 'Vale', 'BR']] },
  { n: 'Aluminium', re: /\balumin(?:i)?um\b/i, buy: [['AA', 'Alcoa', 'US']] },
  { n: 'Wheat', re: /\bwheat\b/i, buy: [['WEAT', 'Wheat fund', '']] },
  { n: 'Coal', re: /\bcoal\b/i, buy: [['WHC.AX', 'Whitehaven Coal', 'AU']] },
  { n: 'Natural gas', re: /\b(?:LNG|natural gas|gas (?:field|exports?|supply|supplies|pipeline))\b/i, buy: [['WDS.AX', 'Woodside Energy', 'AU'], ['STO.AX', 'Santos', 'AU'], ['LNG', 'Cheniere Energy', 'US']] },
  { n: 'Oil', re: /\b(?:crude|oil|tankers?|OPEC)\b/i, buy: [['BNO', 'Brent oil fund', ''], ['WDS.AX', 'Woodside Energy', 'AU'], ['XOM', 'Exxon Mobil', 'US']] }
];
const commodity = (h) => COMMODITIES.find((c) => c.re.test(h));

const GULF = new Set(['IR', 'IQ', 'SA', 'AE', 'QA', 'KW', 'BH', 'OM', 'YE']);
const r = (s) => new RegExp('\\b(?:' + s + ')\\b', 'i');
/* Words that mean it has not happened. */
const MAYBE = r('may|might|could|would|should|if|whether|mulls?|considers?|weighs?|eyes|expect(?:s|ed)?|likely|calls? for|urges?|demands?|wants?|threatens?|threat|warns?|fears?|risks?|bets?|hopes?|prospects?|forecasts?|predicts?|plans?|proposes?|proposal|set to|looks to|vows?|seeks?|debates?|talks|odds|pressure|ahead of|why|how|what|opinion|tests?|pending|claims?|allege[sd]?|tr(?:y|ies|ying) to|aims?');
const FIGHT = r('strikes?|airstrikes?|missiles?|drones?|attack(?:s|ed)?|mines?|blockade|seiz(?:es|ed|ure) (?:\\S+ ){0,3}?(?:tankers?|ships?|vessels?)|bomb\\w*|shelling|explosions?');
const RAISE = '(?:raises?|raised|hikes?|hiked|lifts?|lifted|increases?|increased)', CUT = '(?:cuts?|lowers?|lowered|trims?|trimmed|slashes|slashed|reduces?|reduced)';
const RATE = '(?:interest |key |cash |policy |benchmark |lending |base )*rates?';

/* Each kind of event: when it applies, what it usually moves, and what would prove it wrong. */
const EVENTS = [
  {
    id: 'rates_up', n: 'Interest rates raised', fits: (s) => r(RAISE + ' (?:\\S+ ){0,3}?' + RATE + '|(?:rate|rates) (?:hike|rise|increase)').test(s.h) && !r('mortgage rates?|tax rates?|freight rates?|birth rates?|import rates?').test(s.h) && s.k === 'monetary',
    at: (s) => where(s).slice(0, 1), moves: (c) => [cur(c, 1), fund(c, -1)],
    why: 'Higher rates pay people more to hold a currency, so it tends to rise. They also make borrowing dearer, which weighs on that country’s shares.',
    wrong: ['The rise was already expected. Markets move on surprises, not on decisions they saw coming.', 'The central bank hints this is the last rise.']
  },
  {
    id: 'rates_down', n: 'Interest rates cut', fits: (s) => r(CUT + ' (?:\\S+ ){0,3}?' + RATE + '|(?:rate|rates) cuts?').test(s.h) && !r('mortgage rates?|tax rates?|freight rates?|import rates?').test(s.h) && s.k === 'monetary',
    at: (s) => where(s).slice(0, 1), moves: (c) => [fund(c, 1), cur(c, -1)],
    why: 'Lower rates make borrowing cheaper, which tends to help that country’s shares, while its currency tends to slip.',
    wrong: ['The cut was already expected.', 'Rates were cut because the economy is in trouble, which hurts shares more than cheap money helps.']
  },
  {
    id: 'trade_relief', n: 'Trade barrier lifted', fits: (s) => r('(?:lifts?|lifted|cuts?|eases?|eased|scraps?|scrapped|suspends?|suspended|removes?|removed|drops?|dropped|ends?|waives?) (?:\\S+ ){0,4}?(?:tariffs?|sanctions?|export (?:controls?|bans?|curbs?)|trade (?:ban|curbs?))|(?:signs?|signed|seals?|sealed|reach(?:es|ed)?|agree(?:s|d)?|strikes?) (?:\\S+ ){0,3}?(?:trade|tariff) (?:deal|pact|agreement|truce)').test(s.h),
    at: (s) => where(s).slice(0, 2), moves: (c) => [fund(c, 1), cur(c, 1)],
    why: 'Exporters can sell more freely again, which tends to help that country’s shares and currency.',
    wrong: ['The deal is delayed, or its details are thinner than the headline.', 'Shares already rose on hopes of a deal.']
  },
  {
    id: 'trade_hit', n: 'New trade barrier', fits: (s) => r('tariffs?|sanctions?|sanctioned|embargo|export (?:controls?|bans?|curbs?|restrictions?)|import bans?|blacklist\\w*|entity list').test(s.h) && r('impos\\w+|hits?|slaps?|raises?|raised|pass(?:es|ed)|adds?|added|new|expands?|expanded|tighten\\w*|restrict\\w*|bans?|blacklists?|sanctions|announces?').test(s.h) && !r('lifts?|eases?|scraps?|suspends?|relief|exempt\\w*|truce|regrets?|slams?|condemns?|criticis\\w+|backlash|rejects?|responds?|protests?').test(s.h),
    /* the country acting is named first; the pressure is on the others */
    at: (s) => where(s).slice(1, 2), moves: (c) => [fund(c, -1), cur(c, -1)],
    why: 'The country on the receiving end sells less abroad, which weighs on its shares and currency.',
    wrong: ['Exemptions or a deal soften it.', 'Its government spends to cushion the blow.']
  },
  {
    id: 'oil_shock', n: 'Oil supply threatened in the Gulf', fits: (s) => FIGHT.test(s.h) && (/\bHormuz\b/.test(s.h) || commodity(s.h)?.n === 'Oil' || r('blockade|refiner(?:y|ies)|pipelines?|gas fields?').test(s.h)) && gulf(s).length,
    at: (s) => gulf(s), moves: () => goods(COMMODITIES.at(-1), 'all'),
    /* a war is one long story: what matters is when it began, not when today's incident did */
    since: (s) => /\b(?:Iran|Gulf|Israel|Middle East)\b.*\bwars?\b|\bHormuz\b/.test(s.h),
    why: 'About a fifth of the world’s oil leaves through the Gulf. When that is at risk oil tends to rise, and producers elsewhere earn more.',
    wrong: ['Ships keep moving and no barrels are actually lost.', 'A ceasefire is agreed, or other producers pump more.', 'The conflict is old news and already in the price.']
  },
  {
    id: 'supply_cut', n: 'Supply cut', fits: (s) => commodity(s.h) && r('halts?|halted|suspends?|suspended|shut(?:s|ters|down)?|closure|bans? exports?|export bans?|outages?|disrupt\\w*|shortages?|force majeure|run short|cuts? (?:output|production|exports?)|(?:miners?|workers) strike|mine collapse').test(s.h) && ['energy', 'supplychain', 'corporate', 'trade', 'climate', 'conflict'].includes(s.k),
    subject: (s) => commodity(s.h).n, at: (s) => where(s).slice(0, 1), moves: (c, s) => goods(commodity(s.h), c),
    why: 'Less supply for the same demand tends to push the price up. Producers in other countries benefit; the ones who lost the supply do not.',
    wrong: ['Supply comes back quickly.', 'There is plenty in storage, or demand is falling too.']
  },
  {
    id: 'debt_trouble', n: 'Country in financial trouble', fits: (s) => r('defaults? on (?:\\S+ ){0,3}?(?:debt|bonds?|loans?)|(?:credit )?rating (?:cut|downgrade\\w*)|downgrades? (?:\\S+ ){0,3}?(?:credit|debt|sovereign|rating)|devalu\\w+|capital controls|(?:peso|lira|naira|rupee|rupiah|currency|rand|real|won|yen|yuan) (?:plunges?|crash\\w*|slumps?|hits? record low)').test(s.h) && !s.tickers.length,
    at: (s) => where(s).slice(0, 1), moves: (c) => [cur(c, -1), fund(c, -1)],
    why: 'Investors pull money out, which pushes the currency and shares down together.',
    wrong: ['A rescue loan or new debt deal arrives.', 'It was expected, and the price fell beforehand.']
  },
  {
    id: 'debt_help', n: 'Rescue or debt deal agreed', fits: (s) => r('IMF (?:\\S+ ){0,3}?(?:approves?|agree\\w*|reach\\w*|disburses?|releases?)|(?:rating )?upgrades? (?:\\S+ ){0,3}?(?:credit|debt|sovereign|rating)|debt (?:relief|restructuring) (?:deal|agreed|agreement)').test(s.h),
    at: (s) => where(s).slice(0, 1), moves: (c) => [cur(c, 1), fund(c, 1)],
    why: 'New lending lowers the risk of a default, which tends to steady the currency and shares.',
    wrong: ['The government misses the loan’s conditions.', 'The deal was already expected.']
  },
  {
    id: 'stimulus', n: 'Government support announced', fits: (s) => r('stimulus|rescue package|support package|all-out support|(?:billion|bn|trillion|tn) (?:\\S+ ){0,4}?(?:infrastructure|spending plan|package)').test(s.h) && ['policy', 'economy', 'flows', 'monetary'].includes(s.k),
    at: (s) => where(s).slice(0, 1), moves: (c) => [fund(c, 1)],
    why: 'Government money going into an economy tends to lift its shares, most of all builders, banks and miners.',
    wrong: ['The amount is smaller, slower or older than it sounds.', 'It is a sign of how weak the economy is.']
  },
  {
    id: 'disaster', n: 'Major natural disaster', fits: (s) => s.k === 'climate' && r('earthquakes?|quake|tsunami|cyclones?|hurricanes?|typhoons?|floods?|flooding|bushfires?|wildfires?').test(s.h) && r('kill\\w*|dead|deaths?|destroy\\w*|devastat\\w*|worst|state of emergency|thousands|billions?|homes (?:lost|destroyed)|catastroph\\w*').test(s.h),
    at: (s) => where(s).slice(0, 1),
    moves: (c) => c === 'AU' ? [co('JHX.AX', 'James Hardie', 1), co('BSL.AX', 'BlueScope Steel', 1), co('SGH.AX', 'SGH (owns Boral, Coates)', 1), co('IAG.AX', 'Insurance Australia Group', -1), co('SUN.AX', 'Suncorp', -1)]
      : c === 'US' ? [co('OC', 'Owens Corning', 1), co('BLDR', 'Builders FirstSource', 1), co('ALL', 'Allstate', -1), co('TRV', 'Travelers', -1)] : [fund(c, -1)],
    why: 'Insurers pay out first. Companies that supply the repairs can be busy for months afterwards.',
    wrong: ['The damage is smaller than first reports.', 'The repair work is too small to matter to companies this size.']
  },
  {
    id: 'company_up', n: 'Good news for a company', fits: (s) => s.tickers.length && r('wins? (?:\\S+ ){0,5}?(?:contract|deal|order|approval|case)|beats? (?:\\S+ ){0,3}?(?:forecasts?|estimates?|expectations)|record (?:profits?|sales|orders|revenue)|raises? (?:\\S+ ){0,2}?(?:guidance|outlook|dividend)|profits? (?:jumps?|soars?|surges?|doubles?)').test(s.h),
    subject: (s) => named(s)[0], needs: (s) => named(s).length, at: (s) => where(s).slice(0, 1), moves: (c, s) => named(s).slice(0, 1).map((t) => co(t, '', 1)),
    why: 'Better business than expected tends to lift that company’s shares.',
    wrong: ['Shares usually react within minutes, so the move may be over.', 'The amount is small for a company that size.']
  },
  {
    id: 'company_down', n: 'Bad news for a company', fits: (s) => s.tickers.length && r('profit warning|warns? (?:on|of) (?:\\S+ ){0,2}?(?:profits?|sales|earnings)|cuts? (?:\\S+ ){0,2}?(?:guidance|outlook|jobs|forecast)|recalls?|fined|sued|sues|probe|investigat\\w+|profits? (?:falls?|drops?|slumps?|plunges?|tumbles?)|shares (?:plunge|slump|tumble|sink)s?|bankruptcy').test(s.h),
    subject: (s) => named(s)[0], needs: (s) => named(s).length, at: (s) => where(s).slice(0, 1), moves: (c, s) => named(s).slice(0, 1).map((t) => co(t, '', -1)),
    why: 'Lower profit or a legal problem tends to push that company’s shares down.',
    wrong: ['Shares usually react within minutes, so the move may be over.', 'The cost is small for a company that size.']
  }
];

function co(t, n, dir) { return { t, n, dir, kind: 'share' }; }
function fund(c, dir) { const f = FUNDS[c]; return f ? { t: f.us, asx: f.asx || null, n: 'Share market fund', dir, kind: 'fund' } : null; }
function cur(c, dir) { const code = CURRENCY[c]; return code ? { t: FX_FUNDS[code] || null, code, n: 'Currency', dir, kind: 'currency' } : null; }
function goods(m, c) { return m.buy.filter((b) => b[2] !== c).map(([t, n]) => ({ t, n, dir: 1, kind: n.endsWith('fund') ? 'fund' : 'share' })); }
/* Countries named in the headline. A summary often names bystanders, so it is only used when
   the headline names none. */
const where = (s) => { const t = findCountries(s.h); return t.length ? t : s.countries.slice(0, 1); };
/* A headline about Hormuz that names no country belongs to Iran, which controls its north shore. */
const gulf = (s) => { const c = where(s).slice(0, 2).filter((x) => GULF.has(x)); return c.length ? c : /\bHormuz\b/.test(s.h) ? ['IR'] : []; };
/* The company the news is about is the one named before the verb: in "Korea Aerospace wins
   deal from Boeing", Boeing is the customer. */
const named = (s) => findCompanies(s.h.split(/\b(?:wins?|beats?|record|raises?|profits?|warns?|cuts?|recalls?|fined|sue[ds]|probe|investigat\w+|shares|bankruptcy|from|by|to|after|with|over|as|on)\b/i)[0]).filter((t) => !/=F$|^(?:LI|URA|BTC|ETH)$/.test(t));
const outlets = (stories) => [...new Set(stories.flatMap((s) => s.outlets.map((o) => o.src)))];
const pct = (x) => (Math.abs(x) * 100).toFixed(1) + '%';

/* ---------- find ---------- */
export function findLeads(stories, now) {
  const by = new Map();
  for (const s of stories) {
    for (const e of EVENTS) {
      if (!e.fits(s) || (e.needs && !e.needs(s))) continue;
      const subject = e.subject ? e.subject(s) : '';
      for (const c of e.at(s)) {
        const moves = e.moves(c, s).filter(Boolean);
        if (!moves.length) continue;
        const key = e.id + ':' + c + ':' + subject;
        const l = by.get(key) || by.set(key, { key, event: e.id, n: e.n, c, subject, why: e.why, wrong: e.wrong, moves, since: e.since, stories: [] }).get(key);
        l.stories.push(s);
      }
      break;                                    /* one story, one kind of event */
    }
  }
  /* the same kind of event weeks apart is two ideas */
  const out = [];
  for (const l of by.values()) {
    let run = null;
    for (const s of l.stories.sort((a, b) => a.t - b.t)) {
      if (!run || s.t - run.stories.at(-1).updated > WINDOW) out.push(run = { ...l, stories: [] });
      run.stories.push(s);
    }
  }
  return out;
}

/* ---------- prices ---------- */
/* One shape for both kinds of price: a currency's daily rate, or a share's daily close. */
function priceOf(m, src) {
  if (m.kind === 'currency') {
    const v = src.fx && series(src.fx, m.code);
    return v && !v.some((x) => x === null) ? { dates: src.fx.dates, v, time: fixTime } : null;
  }
  const h = history(src.prices, m.t);
  return h && { ...h, time: (d) => closeTime(m.t, d) };
}
/* Change from the last price set before the news to the newest one. null = none set since. */
export function moveSince(p, since) {
  const n = p.v.length - 1;
  let i = n;
  while (i >= 0 && p.time(p.dates[i]) > since) i--;
  if (i < 0 || i === n) return null;
  const typical = p.v.slice(1).reduce((a, x, k) => a + Math.abs(x / p.v[k] - 1), 0) / n;
  return { change: p.v[n] / p.v[i] - 1, days: n - i, to: p.dates[n], typical };
}

/* ---------- track record ---------- */
/* What someone acting on the news could have had: in at the first price set after it, out five
   trading days later. It pays off only if it beats a rough cost of trading. */
const HOLD = 5, COST = 0.003;
export function outcome(e, src) {
  const p = priceOf(e, src);
  if (!p) return null;
  const i = p.dates.findIndex((d) => p.time(d) > e.first);
  /* i = 0 means the news is older than the prices we hold */
  return i < 1 || i + HOLD >= p.v.length ? null : (p.v[i + HOLD] / p.v[i] - 1) * e.dir;
}
export function records(log, src) {
  const out = {};
  for (const e of log) { const r = outcome(e, src); if (r !== null) (out[e.event] ||= []).push(r); }
  return Object.fromEntries(Object.entries(out).map(([k, rs]) => [k, { n: rs.length, wins: rs.filter((x) => x > COST).length, mean: rs.reduce((a, b) => a + b, 0) / rs.length }]));
}
/* the chance of doing at least this well by flipping a coin */
export function luck(n, wins) {
  let p = 0, c = 1;
  for (let k = 0; k <= n; k++) { if (k >= wins) p += c; c = c * (n - k) / (k + 1); }
  return p / 2 ** n;
}
/* Stories are deleted after 30 days, so ideas that held up are written down separately. */
export function logIdeas(log, found, now) {
  for (const l of found) {
    if (l.checks.some((c) => c.state === 'fail' && ['happened', 'confirmed', 'fresh'].includes(c.k))) continue;
    if (log.some((e) => e.event === l.event && e.c === l.c && e.subject === l.subject && Math.abs(e.first - l.first) < 2 * WINDOW)) continue;
    const m = mainMove(l);
    log.push({ event: l.event, c: l.c, subject: l.subject, first: l.first, t: m.t, code: m.code, kind: m.kind, dir: m.dir });
  }
  return log.filter((e) => now - e.first < 360 * DAY).slice(-2000);
}
const mainMove = (l) => l.moves.find((m) => m.dir > 0) || l.moves[0];

/* ---------- check ---------- */
export function checkLead(l, now, { fx = null, prices = null, record = null, all = [] } = {}) {
  const first = Math.min(...l.stories.map((s) => s.t)), last = Math.max(...l.stories.map((s) => s.updated));
  const happened = l.stories.filter((s) => !MAYBE.test(s.h));
  const by = outlets(happened.length ? happened : l.stories), official = by.some((o) => OFFICIAL.has(o));
  const checks = [], add = (k, state, text) => checks.push({ k, state, text });

  add('happened', happened.length ? 'pass' : 'fail', happened.length ? 'It has happened, not just been talked about' : 'Not certain yet: so far the headlines are claims, plans or warnings');
  add('confirmed', official || by.length > 1 ? 'pass' : 'fail',
    official ? 'Announced by the central bank itself' : by.length > 1 ? (happened.length ? 'Reported by ' : 'Written about by ') + by.length + ' different outlets' : 'Only ' + by[0] + ' has reported it');
  const began = l.since ? Math.min(first, ...all.filter(l.since).map((s) => s.t)) : first;
  if (now - began >= FRESH && now - first < FRESH) add('fresh', 'fail', 'This has been going on for at least ' + Math.floor((now - began) / DAY) + ' days, so prices have had time to react');
  else add('fresh', now - first < FRESH ? 'pass' : 'fail', now - first < FRESH ? 'The news is less than 3 days old' : 'The news is ' + Math.floor((now - first) / DAY) + ' days old');

  const up = l.moves.filter((m) => m.dir > 0);
  add('buyable', up.length ? 'pass' : 'fail', up.length ? 'There is something you could buy' : 'This points to prices falling, so there is nothing here to buy');

  /* Has it already moved? */
  const src = { fx, prices }, main = mainMove(l);
  const moves = l.moves.map((m) => { const p = priceOf(m, src), mv = p && moveSince(p, first); return mv ? { ...m, since: { change: mv.change, days: mv.days, to: mv.to } } : m; });
  const p = priceOf(main, src), mv = p && moveSince(p, first);
  let gone = 0;                                    /* 1 already moved our way, -1 went against */
  if (mv) {
    const big = 2 * mv.typical * Math.sqrt(mv.days), way = mv.change * main.dir;
    gone = way > big ? 1 : way < -big ? -1 : 0;
    add('early', gone ? 'fail' : 'pass', (mv.change >= 0 ? 'It is up ' : 'It is down ') + pct(mv.change) + ' since the news' +
      (gone > 0 ? ', a bigger move than usual, so it may be over' : gone < 0 ? ', the opposite of what this idea expects' : ', no more than a normal wobble'));
  } else {
    add('early', 'unknown', main.kind === 'currency' ? 'Not checked yet: no new exchange rate has been set since the news'
      : p ? 'Not checked yet: its market has not closed since the news'
      : !prices ? 'Not checked: share prices are not connected, so I can’t tell if it has already moved'
      : priceSymbol(main.t) && !(prices.symbols[priceSymbol(main.t)] || {}).missing ? 'Not checked yet: its price is still being collected' : 'Not checked: there is no price source for this one');
  }
  const n = record ? record.n : 0;
  if (n < SIMILAR_NEEDED) add('history', 'unknown', 'Not checked: it takes ' + SIMILAR_NEEDED + ' similar events to judge, and ' + (n || 'none') + (n === 1 ? ' has' : ' have') + ' played out so far');
  else {
    const good = luck(n, record.wins) < 0.1 && record.mean > 0;
    add('history', good ? 'pass' : 'fail', (good ? '' : 'Only ') + record.wins + ' of ' + n + ' similar events paid off within a week' + (good ? '' : ', which could easily be luck'));
  }

  const st = Object.fromEntries(checks.map((x) => [x.k, x.state]));
  const verdict = gone < 0 && st.fresh === 'pass' ? 'against'
    : st.fresh === 'fail' || st.early === 'fail' ? 'late'
    : st.happened === 'fail' || st.confirmed === 'fail' ? 'early'
    : st.buyable === 'fail' ? 'risk'
    : st.history === 'fail' ? 'weak'
    : checks.every((x) => x.state === 'pass') ? 'opportunity' : 'check';
  return {
    id: l.key + ':' + new Date(first).toISOString().slice(0, 10), event: l.event, n: l.n, c: l.c, subject: l.subject, why: l.why, wrong: l.wrong,
    first, last, outlets: by.length, verdict, checks, moves, stories: l.stories.sort((a, b) => b.imp - a.imp || b.t - a.t).slice(0, 8).map((s) => s.id)
  };
}

const ORDER = { opportunity: 0, check: 1, risk: 2, early: 3, weak: 4, against: 5, late: 6 };
export function leads(stories, fx, now, { prices = null, log = [] } = {}) {
  const rec = records(log, { fx, prices });
  return findLeads(stories, now).filter((l) => now - Math.max(...l.stories.map((s) => s.updated)) <= WINDOW)
    .map((l) => checkLead(l, now, { fx, prices, record: rec[l.event], all: stories }))
    .sort((a, b) => ORDER[a.verdict] - ORDER[b.verdict] || b.outlets - a.outlets || b.last - a.last);
}
