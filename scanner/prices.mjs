/* Daily closing prices from EODHD (eodhd.com).
 *
 * The free plan allows 20 requests a day and one year of history, one ticker per request, so
 * this asks only for what is out of date and spends requests on live ideas first. A paid plan
 * raises the limit and the same code then covers every company in the app.
 *
 * The licence is for the account holder's own use: prices may be stored and analysed but not
 * shown to anyone else. Nothing here is served unless the site is locked with a password (see
 * access.mjs), and prices are never put in a shared copy. */
const HOUR = 3600e3, DAY = 24 * HOUR;
const API = 'https://eodhd.com/api/';
export const PER_RUN = 24;
const ROOMY = 1000;                         /* requests a day; above this, cover everything */

/* our suffix → theirs, the exchange's clock, closing time, hours until EODHD has the price */
const EX = {
  US: { x: 'US', tz: 'America/New_York', close: 16, wait: 0.75, cur: '$' }, AX: { x: 'AU', tz: 'Australia/Sydney', close: 16.2, wait: 3, cur: 'A$' },
  L: { x: 'LSE', tz: 'Europe/London', close: 16.6, wait: 3, cur: 'p' }, DE: { x: 'XETRA', tz: 'Europe/Berlin', close: 17.6, wait: 3, cur: '€' },
  PA: { x: 'PA', tz: 'Europe/Paris', close: 17.6, wait: 3, cur: '€' }, MC: { x: 'MC', tz: 'Europe/Madrid', close: 17.6, wait: 3, cur: '€' },
  IR: { x: 'IR', tz: 'Europe/Dublin', close: 16.5, wait: 3, cur: '€' }, SW: { x: 'SW', tz: 'Europe/Zurich', close: 17.5, wait: 3, cur: 'CHF ' },
  CO: { x: 'CO', tz: 'Europe/Copenhagen', close: 17, wait: 3, cur: 'DKK ' }, KS: { x: 'KO', tz: 'Asia/Seoul', close: 15.5, wait: 3, cur: '₩' },
  SZ: { x: 'SHE', tz: 'Asia/Shanghai', close: 15, wait: 3, cur: 'CN¥' }
};
/* Names the app uses for commodities and indexes. Some are also real US tickers for something
   else entirely: LI is a car maker, not lithium. */
const NOT_SHARES = new Set(['TTF', 'LI', 'US10Y', 'DXY', 'VIX', 'BDI', 'TNKR', 'BTC', 'ETH']);

function split(t) {
  if (!t || NOT_SHARES.has(t) || t.includes('=')) return null;
  const m = /^(.+)\.([A-Z]+)$/.exec(t);
  if (!m) return { base: t, ex: EX.US };
  if (m[2].length === 1 && !EX[m[2]]) return m[2] === 'T' ? null : { base: m[1] + '-' + m[2], ex: EX.US };   /* BRK.B */
  return EX[m[2]] ? { base: m[1], ex: EX[m[2]] } : null;
}
export function priceSymbol(t) { const s = split(t); return s ? s.base + '.' + s.ex.x : null; }

/* the moment an exchange closed on a date, allowing for summer time */
const clocks = {};
function offset(tz, t) {
  const f = clocks[tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(t / 60e3) * 60e3;
}
export function closeTime(t, date) {
  const { ex } = split(t), local = Date.parse(date + 'T00:00:00Z') + ex.close * HOUR;
  return local - offset(ex.tz, local);
}
/* the newest closing price that should be available by now (holidays are not known) */
export function expected(t, now) {
  const { ex } = split(t);
  for (let d = now + DAY; ; d -= DAY) {
    const date = new Date(d).toISOString().slice(0, 10), wd = new Date(date).getUTCDay();
    if (wd && wd !== 6 && closeTime(t, date) + ex.wait * HOUR <= now) return date;
  }
}

/* ---------- which tickers, most useful first ---------- */
export function wanted(leads, log, funds, activity, companies, now) {
  const out = [], seen = new Set();
  const add = (t, first) => { const s = priceSymbol(t); if (s && !seen.has(s)) { seen.add(s); out.push({ t, s, first }); } };
  const open = leads.filter((l) => !l.checks.some((c) => c.state === 'fail' && c.k !== 'early' && c.k !== 'buyable'));
  for (const l of open) add((l.moves.find((m) => m.dir > 0) || l.moves[0]).t, true);
  for (const l of open) for (const m of l.moves) if (m.kind !== 'currency') add(m.t, true);
  /* past ideas whose outcome has not been measured yet */
  for (const e of log) if (e.t && e.kind !== 'currency' && now - e.first < 25 * DAY) add(e.t, true);
  for (const l of leads) for (const m of l.moves) if (m.kind !== 'currency') add(m.t, false);
  for (const c of Object.keys(funds).sort((a, b) => ((activity[b] || {}).n24 || 0) - ((activity[a] || {}).n24 || 0))) add(funds[c].us, false);
  const core = out.length;
  for (const t of companies) add(t, false);
  return { list: out, core };
}

/* ---------- fetch ---------- */
export function parseEod(rows) {
  /* the free plan may add a notice among the rows; anything without a date and price is skipped */
  const by = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (r && /^\d{4}-\d\d-\d\d$/.test(r.date) && r.adjusted_close > 0 && r.close > 0) by.set(r.date, r);
  }
  const days = [...by.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  return days.length < 2 ? null : { dates: days.map((r) => r.date), v: days.map((r) => +Number(r.adjusted_close).toPrecision(7)), last: days.at(-1).close };
}

export async function refreshPrices(state, want, { key, now = Date.now(), fetch: f = fetch, max = PER_RUN, budgetMs = 20e3 }) {
  const st = state || { symbols: {} }, today = new Date(now).toISOString().slice(0, 10), t0 = Date.now();
  /* the key goes in a header, never in an address, so it cannot end up in a log */
  const get = (path) => f(API + path, { signal: AbortSignal.timeout(7000), headers: { authorization: 'Bearer ' + key, 'user-agent': 'LumenNewsScan/1.0' } });
  const done = { asked: 0, got: 0, failed: 0 };
  st.error = null;

  const due = (w) => {
    const p = st.symbols[w.s], exp = expected(w.t, now);
    if (!p) return true;
    /* unknown ticker: a month. Refused: that can change with the plan, so a few days. */
    if (p.missing) return now - p.tried > (p.refused ? 3 : 30) * DAY;
    if (p.dates && p.dates.at(-1) >= exp) return false;
    /* a holiday looks the same as a late price: ask twice for each day, then leave it */
    return p.exp !== exp || (p.asks < 2 && now - p.tried > 3 * HOUR);
  };
  let list = want.list.filter(due);
  if (!list.length) return { state: st, ...done };

  let left, extra;
  try {
    const r = await get('user?fmt=json');
    if (r.status === 401) throw Object.assign(new Error('EODHD did not accept the key'), { code: 'key' });
    if (!r.ok) throw new Error('EODHD answered ' + r.status);
    const u = await r.json();
    st.limit = u.dailyRateLimit; st.used = u.apiRequestsDate === today ? u.apiRequests : 0;
    left = st.limit - st.used; extra = u.extraLimit || 0;
  } catch (e) { st.error = { code: e.code || 'down', text: e.message, at: now }; return { state: st, ...done }; }

  if (st.limit < ROOMY) {
    /* Small plan: skip the wider company list. Bonus requests are only for a first load. */
    const core = new Set(want.list.slice(0, want.core).map((w) => w.s));
    list = list.filter((w) => core.has(w.s));
    const first = list.filter((w) => w.first), rest = list.filter((w) => !w.first)
      .sort((a, b) => !!st.symbols[a.s] - !!st.symbols[b.s] || (st.symbols[a.s]?.tried || 0) - (st.symbols[b.s]?.tried || 0));
    const pick = [];
    for (const w of first) if (left > 0 || (extra > 0 && !st.symbols[w.s])) { pick.push(w); left > 0 ? left-- : extra--; }
    /* keep a few back for ideas that turn up later today */
    for (const w of rest) if (left > 6 || (extra > 0 && !st.symbols[w.s])) { pick.push(w); left > 6 ? left-- : extra--; }
    list = pick;
  } else list = list.slice(0, Math.max(0, left));
  list = list.slice(0, max);

  const from = new Date(now - 365 * DAY).toISOString().slice(0, 10);
  let stop = false;
  async function worker() {
    while (list.length && !stop && Date.now() - t0 < budgetMs) {
      const w = list.shift(), old = st.symbols[w.s], exp = expected(w.t, now);
      const p = { ...(old || {}), t: w.t, tried: now, exp, asks: old && old.exp === exp ? old.asks + 1 : 1 };
      done.asked++;
      try {
        const r = await get('eod/' + encodeURIComponent(w.s) + '?fmt=json&from=' + from);
        if (r.status === 401) { stop = true; st.error = { code: 'key', text: 'EODHD did not accept the key', at: now }; continue; }
        if (r.status === 402 || r.status === 429) { stop = true; st.error = { code: 'limit', text: 'Today’s price requests are used up', at: now }; continue; }
        if (r.status === 404 || r.status === 403) { st.symbols[w.s] = { t: w.t, missing: true, refused: r.status === 403, tried: now }; done.failed++; continue; }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const got = parseEod(await r.json());
        if (got) { Object.assign(p, got); done.got++; } else if (!p.dates) p.missing = true;
        st.symbols[w.s] = p; st.used = (st.used || 0) + 1;
      } catch (e) { done.failed++; if (old) st.symbols[w.s] = p; }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  if (done.got) st.updatedAt = now;
  return { state: st, ...done };
}

/* ---------- read ---------- */
export function history(state, t) {
  const p = state && state.symbols[priceSymbol(t)];
  return p && p.dates ? { dates: p.dates, v: p.v } : null;
}
export function quotes(state) {
  const out = {};
  for (const p of Object.values(state ? state.symbols : {})) {
    if (!p.dates) continue;
    const v = p.v, n = v.length - 1, back = (k) => (n >= k ? v[n] / v[n - k] - 1 : null);
    out[p.t] = { last: p.last, cur: split(p.t).ex.cur, date: p.dates[n], day: back(1), week: back(5), month: back(21) };
  }
  return out;
}
