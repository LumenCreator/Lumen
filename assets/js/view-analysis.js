/* Lumen Terminal — Analysis: read and test one instrument's real price history.
   Prices come from a TradingView export the user imports. Until one is loaded there is nothing
   to analyse, and the view says so rather than drawing an invented chart. */
(function (global) {
  'use strict';
  var L = global.Lumen, UIx = global.UI, el = L.el, F = L.F, B = global.BACKTEST, MK = global.MARKET;

  var st = { sym: '', tab: 'read' };
  var TABS = [
    { v: 'read', n: 'Behaviour', g: 'sig' },
    { v: 'anomalies', n: 'Anomalies', g: 'sig' },
    { v: 'events', n: 'Event studies', g: 'sig' },
    { v: 'gaps', n: 'Gaps', g: 'bt' },
    { v: 'strategy', n: 'Strategy', g: 'bt' },
    { v: 'periodic', n: 'Periodic', g: 'bt' },
    { v: 'sweep', n: 'Sweep', g: 'bt' },
    { v: 'alerts', n: 'Alerts', g: 'alerts' }
  ];
  var rootEl = null, bodyEl = null;

  function mount(world, params) {
    params = params || {};
    if (params.sym) st.sym = params.sym.toUpperCase();
    if (params.tab) st.tab = params.tab;
    rootEl = el('div', { class: 'anl' }, [el('div', {})]);
    bodyEl = el('div', { id: 'anl-body' });
    rootEl.appendChild(bodyEl);
    render(world);
    return rootEl;
  }

  /* TradingView names its files like "NASDAQ_NVDA, 15.csv" */
  function symbolFrom(name) {
    var m = String(name).match(/^(?:[A-Z0-9]+_)?([A-Z0-9.=!&-]+)\s*,/i);
    return m ? m[1].toUpperCase() : null;
  }
  function timeframeOf(bars) {
    var gaps = bars.slice(1).map(function (b, i) { return (b.t - bars[i].t) / 60000; });
    var mins = L.M.median(gaps), best = '1d', bestD = Infinity, T = { '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240, '1d': 1440 };
    Object.keys(T).forEach(function (k) { var d = Math.abs(Math.log(mins / T[k])); if (d < bestD) { bestD = d; best = k; } });
    return best;
  }

  function importFile(f, world) {
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var bars = B.parseCSV(String(rd.result));
        st.sym = symbolFrom(f.name) || st.sym || 'IMPORTED';
        MK.setImported(st.sym, timeframeOf(bars), f.name, bars);
        if (st.tab === 'alerts') st.tab = 'read';
        UIx.toast('Loaded ' + bars.length + ' bars for ' + st.sym, 'up', 5000);
        render(world);
      } catch (err) { UIx.toast(err.message, 'warn', 7000); }
    };
    rd.readAsText(f);
  }

  function setupPanel(world) {
    var file = el('input', { type: 'file', accept: '.csv,text/csv', style: { display: 'none' }, onchange: function (e) { if (e.target.files[0]) importFile(e.target.files[0], world); } });
    var im = MK.imported(), tabRow = el('div', { class: 'anl-tabs' }), last = null;
    TABS.forEach(function (t) {
      if (last && t.g !== last) tabRow.appendChild(el('i', { class: 'tab-sep' }));
      last = t.g;
      tabRow.appendChild(el('button', { class: 'anl-tab' + (st.tab === t.v ? ' on' : ''), text: t.n, onclick: function () { st.tab = t.v; render(world); } }));
    });
    return UIx.panel('Analysis', { icon: '🔬', class: 'p-anlset', actions: [
      el('button', { class: 'btn' + (im ? '' : ' primary'), text: im ? 'Import another CSV' : 'Import TradingView CSV', onclick: function () { file.click(); } }), file
    ] }, [
      im ? el('div', { class: 'anl-src' }, [
        el('b', { text: im.sym }), el('span', { text: im.bars.length + ' bars · ' + im.tf + ' · ' + F.date(new Date(im.bars[0].t)) + ' to ' + F.date(new Date(im.bars[im.bars.length - 1].t)) + ' · ' + im.name }),
        el('button', { class: 'mini', text: 'clear', onclick: function () { MK.clearImported(); render(world); } })
      ]) : null,
      tabRow
    ]);
  }

  function render(world) {
    rootEl.replaceChild(setupPanel(world), rootEl.firstChild);
    L.clear(bodyEl);
    var g = TABS.filter(function (t) { return t.v === st.tab; })[0].g, im = MK.imported();
    if (g !== 'alerts' && !im) {
      bodyEl.appendChild(UIx.panel(st.sym ? 'No prices for ' + st.sym + ' yet' : 'No prices loaded', { icon: '📄' }, [
        el('p', { class: 'note', text: 'The closing prices Lumen collects are too coarse for these tests, which need full candles. Bring your own:' }),
        el('ol', { class: 'steps' }, [
          el('li', { text: 'Open the chart' + (st.sym ? ' for ' + st.sym : '') + ' on TradingView and pick a timeframe.' }),
          el('li', { text: 'Open the menu next to the layout name and choose “Export chart data”. It may need a paid TradingView plan.' }),
          el('li', { text: 'Import the file here. It stays in this browser.' })
        ])
      ]));
      return;
    }
    if (g === 'bt') {
      global.SEC_BACKTEST.configure({ sym: im.sym, tf: im.tf });
      global.SEC_BACKTEST.render(bodyEl, world, st.tab);
    } else {
      if (im) global.SEC_SIGNALS.configure({ sym: im.sym, tf: im.tf });
      global.SEC_SIGNALS.invalidate();
      global.SEC_SIGNALS.render(bodyEl, world, st.tab);
    }
  }

  UIx.register('analysis', { mount: mount });
})(window);
