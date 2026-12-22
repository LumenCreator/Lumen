/* Lumen Terminal — prices.
   Daily closing prices collected by the server, plus candles the user imports from TradingView.
   Anything without a price gets nothing back and has to say so; nothing here ever makes one up.
   `exposure` is a table of modelling assumptions used by link analysis, not data. */
(function (global) {
  'use strict';
  var U = global.UNIVERSE;
  var imported = null;                    /* {sym, tf, name, bars} */

  function setImported(sym, tf, name, bars) { imported = { sym: sym, tf: tf, name: name, bars: bars }; }
  function bars(sym) { return imported && imported.sym === sym ? imported.bars : []; }

  /* how strongly each instrument is assumed to respond to each macro factor */
  var MACRO = {
    'CL=F': { oil: 1.0, war: 0.6, china: 0.3, usd: -0.3, inflation: 0.2 },
    'BZ=F': { oil: 1.0, war: 0.65, china: 0.3, usd: -0.3, inflation: 0.2 },
    'NG=F': { oil: 0.45, war: 0.35, inflation: 0.3 },
    TTF: { oil: 0.5, war: 0.6, inflation: 0.35 },
    'GC=F': { war: 0.55, rates: -0.45, usd: -0.55, inflation: 0.35 },
    'HG=F': { china: 0.85, oil: 0.2, usd: -0.4, rates: -0.2 },
    'ZW=F': { war: 0.55, inflation: 0.5, oil: 0.25 },
    LI: { china: 0.6, consumer: 0.3, rates: -0.3 },
    URA: { war: 0.35, oil: 0.3, rates: -0.2 },
    US10Y: { rates: 1.0, inflation: 0.6, oil: 0.25 },
    DXY: { usd: 1.0, rates: 0.55, war: 0.25 },
    VIX: { war: 0.8, rates: 0.3, consumer: -0.5, china: -0.3 },
    SPY: { consumer: 0.65, rates: -0.5, war: -0.5, china: 0.25, oil: -0.15 },
    QQQ: { consumer: 0.55, rates: -0.75, war: -0.45, china: 0.3 },
    BDI: { china: 0.7, oil: 0.2, war: 0.2 },
    TNKR: { war: 0.7, oil: 0.4, china: 0.2 }
  };
  function exposure(sym) {
    var e = U.findEntity(sym);
    if (e && e.macro) return MACRO[e.t] || {};
    var ind = e && U.findIndustry(e.sector);
    return ind ? ind.exp : {};
  }

  /* ---------- closing prices ---------- */
  function world() { return global.APP ? global.APP.world : null; }
  function quote(t) { var w = world(); return (w && w.prices && w.prices[t]) || null; }
  function money(q) { return q.cur + q.last.toLocaleString('en-US', { minimumFractionDigits: q.last < 1000 ? 2 : 0, maximumFractionDigits: q.last < 1 ? 4 : q.last < 1000 ? 2 : 0 }); }
  function pct(x) { return x === null || x === undefined ? '—' : (x > 0.0005 ? '+' : x < -0.0005 ? '−' : '') + Math.abs(x * 100).toFixed(1) + '%'; }
  function tone(x) { return x > 0.0005 ? 'up' : x < -0.0005 ? 'down' : ''; }
  function day(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString([], { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  /* one sentence on where prices stand, for the foot of any panel that shows them */
  function note() {
    var w = world(), s = (w && w.priceStatus) || {};
    if (w && w.mode === 'snapshot') return 'This shared copy leaves share prices out.';
    if (s.error && s.error.code === 'key') return 'EODHD did not accept the price key. Settings shows how to fix it.';
    if (s.on && s.count) return 'Closing prices from EODHD, updated once a day after each market closes. Not live.';
    if (s.on) return 'The first prices arrive within about 15 minutes.';
    if (s.why === 'nopassword' || s.why === 'shortpassword') return 'Share prices are off until this site has a password. Settings shows how.';
    return 'Share prices are off. Settings shows how to turn them on.';
  }
  /* a year of closes for one chart, kept until the next scan brings newer ones */
  var cache = {};
  function series(t) {
    var q = quote(t), key = t + (q ? q.date : '');
    if (!q) return Promise.resolve(null);
    return cache[key] || (cache[key] = fetch('/api/prices?t=' + encodeURIComponent(t)).then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { delete cache[key]; return null; }));
  }

  global.MARKET = {
    quote: quote, money: money, pct: pct, tone: tone, day: day, note: note, series: series,
    bars: bars, exposure: exposure, setImported: setImported,
    clearImported: function () { imported = null; },
    imported: function () { return imported; },
    /* correlation needs days matched across markets that close hours apart; not built yet */
    closeSeries: function () { return null; }
  };
})(window);
