/* Lumen Terminal — risk framing.
   Position sizing, scenario P&L, concentration checks and the probability×impact matrix that
   sits behind every idea the terminal proposes. */
(function (global) {
  'use strict';
  var L = global.Lumen, U = global.UNIVERSE, M = L.M;

  /* ---------- position sizing ---------- */
  function size(opts) {
    var equity = opts.equity, riskPct = opts.riskPct, entry = opts.entry, stop = opts.stop;
    var riskAmt = equity * (riskPct / 100);
    var per = Math.abs(entry - stop);
    if (!per) return null;
    var qty = riskAmt / per;
    var notional = qty * entry;
    return {
      riskAmt: riskAmt, perUnit: per, qty: qty, notional: notional,
      leverage: notional / equity,
      stopPct: per / entry * 100,
      target1R: entry + (entry > stop ? per : -per),
      target2R: entry + (entry > stop ? 2 * per : -2 * per),
      target3R: entry + (entry > stop ? 3 * per : -3 * per)
    };
  }

  function expectancy(winRate, rr, costR) {
    var w = winRate / 100;
    return w * rr - (1 - w) * 1 - (costR || 0);
  }
  function kelly(winRate, rr) {
    var w = winRate / 100, b = rr;
    var f = (w * (b + 1) - 1) / b;
    return M.clamp(f, 0, 1);
  }
  function breakevenWinRate(rr) { return 100 / (1 + rr); }

  /* ---------- trade plan ---------- */
  function plan(opts) {
    var sz = size(opts);
    if (!sz) return null;
    var be = breakevenWinRate(opts.rr || 2);
    return {
      symbol: opts.t, side: opts.entry > opts.stop ? 'long' : 'short',
      entry: opts.entry, stop: opts.stop, size: sz,
      rr: opts.rr || 2,
      breakevenWinRate: be,
      expectancyAtWin: function (wr) { return expectancy(wr, opts.rr || 2); },
      note: 'Risking ' + L.F.usd(sz.riskAmt, 0) + ' (' + opts.riskPct + '% of ' + L.F.usdc(opts.equity) + '). ' +
        'You need to be right more than ' + be.toFixed(0) + '% of the time at ' + (opts.rr || 2) + 'R for this to make money.'
    };
  }

  global.RISK = { size: size, expectancy: expectancy, kelly: kelly, breakevenWinRate: breakevenWinRate, plan: plan };
})(window);
