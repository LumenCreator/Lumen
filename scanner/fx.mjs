/* Daily exchange rates from the European Central Bank: free, no key, about 30 currencies.
 * They are set once per working day at about 14:15 Frankfurt time, so they show whether a
 * currency has moved since a story broke, not what it is doing this minute. */
export const FX_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml';
const FIX_HOUR = 13.25 * 3600e3;            /* UTC, winter time */

const EURO = 'AT BE HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES BG ME EU'.split(' ');
export const CURRENCY = {
  US: 'USD', JP: 'JPY', CZ: 'CZK', DK: 'DKK', GB: 'GBP', HU: 'HUF', PL: 'PLN', RO: 'RON', SE: 'SEK', CH: 'CHF', IS: 'ISK', NO: 'NOK',
  TR: 'TRY', AU: 'AUD', BR: 'BRL', CA: 'CAD', CN: 'CNY', HK: 'HKD', ID: 'IDR', IL: 'ILS', IN: 'INR', KR: 'KRW', MX: 'MXN', MY: 'MYR',
  NZ: 'NZD', PH: 'PHP', SG: 'SGD', TH: 'THB', ZA: 'ZAR', ...Object.fromEntries(EURO.map((c) => [c, 'EUR']))
};
const NAMES = {
  USD: 'US dollar', EUR: 'Euro', JPY: 'Japanese yen', CZK: 'Czech koruna', DKK: 'Danish krone', GBP: 'British pound', HUF: 'Hungarian forint', PLN: 'Polish zloty',
  RON: 'Romanian leu', SEK: 'Swedish krona', CHF: 'Swiss franc', ISK: 'Icelandic krona', NOK: 'Norwegian krone', TRY: 'Turkish lira', AUD: 'Australian dollar', BRL: 'Brazilian real',
  CAD: 'Canadian dollar', CNY: 'Chinese yuan', HKD: 'Hong Kong dollar', IDR: 'Indonesian rupiah', ILS: 'Israeli shekel', INR: 'Indian rupee', KRW: 'South Korean won', MXN: 'Mexican peso',
  MYR: 'Malaysian ringgit', NZD: 'New Zealand dollar', PHP: 'Philippine peso', SGD: 'Singapore dollar', THB: 'Thai baht', ZAR: 'South African rand'
};
/* held close to another currency by policy, so it hardly reacts to news */
const PEGGED = { HKD: 'the US dollar', DKK: 'the euro' };

/* → { dates: [oldest … newest], rates: { USD: [per euro, …] } } */
export function parseEcb(xml) {
  const days = [...String(xml).matchAll(/<Cube time="(\d{4}-\d\d-\d\d)">([\s\S]*?)<\/Cube>/g)].map((m) => ({
    d: m[1], r: Object.fromEntries([...m[2].matchAll(/currency="([A-Z]{3})" rate="([\d.]+)"/g)].map((x) => [x[1], +x[2]]))
  })).sort((a, b) => (a.d < b.d ? -1 : 1));
  if (days.length < 10 || !days.at(-1).r.USD) throw new Error('unexpected exchange-rate file');
  const rates = {};
  for (const c of Object.keys(days.at(-1).r)) rates[c] = days.map((x) => x.r[c] ?? null);
  return { dates: days.map((x) => x.d), rates };
}

/* What one unit is worth in US dollars each day; the dollar itself is shown in euros. */
function series(fx, code) {
  const usd = fx.rates.USD;
  if (code === 'EUR') return usd.slice();
  if (code === 'USD') return usd.map((x) => (x ? 1 / x : null));
  return fx.rates[code] ? fx.rates[code].map((x, i) => (x && usd[i] ? usd[i] / x : null)) : null;
}
const fixTime = (d) => Date.parse(d + 'T00:00:00Z') + FIX_HOUR;

export function fxSummary(fx) {
  const out = {};
  for (const code of Object.keys(NAMES)) {
    const s = series(fx, code);
    if (!s || s.some((x) => x === null)) continue;
    const n = s.length - 1, chg = s.slice(1).map((x, i) => Math.abs(x / s[i] - 1));
    out[code] = {
      n: NAMES[code], vs: code === 'USD' ? 'euro' : 'US dollar', pegged: PEGGED[code] || null, last: s[n],
      week: s[n] / s[Math.max(0, n - 5)] - 1, month: s[n] / s[Math.max(0, n - 21)] - 1,
      typical: chg.reduce((a, b) => a + b, 0) / chg.length, points: s.map((x) => +x.toPrecision(5))
    };
  }
  return out;
}

/* Change from the last rate set before `since` to the newest one. null = none set since. */
export function moveSince(fx, code, since) {
  const s = series(fx, code), n = fx.dates.length - 1;
  if (!s) return null;
  let i = n;
  while (i >= 0 && fixTime(fx.dates[i]) >= since) i--;
  if (i < 0 || i === n || !s[i] || !s[n]) return null;
  return { change: s[n] / s[i] - 1, days: n - i, from: fx.dates[i], to: fx.dates[n] };
}
