/* Lumen Terminal — prices.
   There is no price feed yet, so the only prices in the app are ones the user imports from
   TradingView. Everything else gets nothing back and has to say so; nothing here ever makes a
   price up. `exposure` is a table of modelling assumptions used by link analysis, not data. */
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

  global.MARKET = {
    bars: bars, exposure: exposure, setImported: setImported,
    clearImported: function () { imported = null; },
    imported: function () { return imported; },
    /* daily closes for correlation work: two real series are needed, so null until a feed exists */
    closeSeries: function () { return null; }
  };
})(window);
