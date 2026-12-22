/* Lumen Terminal — application shell: world bootstrap, routing, command bar, settings. */
(function (global) {
  'use strict';
  var L = global.Lumen, U = global.UNIVERSE, UIx = global.UI, el = L.el, F = L.F;

  var App = {
    world: null,
    views: ['desk', 'analysis', 'flows'],
    /* cascade and links are still routable (and reached from a story roll-down or the
       command bar) — they just no longer occupy a slot in the top nav. */
    routable: ['cascade', 'links', 'country'],
    viewNames: { desk: 'Desk', analysis: 'Analysis', flows: 'Money Flows', cascade: 'Cascade', links: 'Link Analysis' },
    scenario: null
  };
  global.APP = App;

  /* ---------- world ---------- */
  /* One object for the life of the page, updated in place: open panels hold on to it. */
  App.world = { stories: [], calendar: [], countries: {}, sources: [], leads: [], funds: {}, fx: null, prices: {}, priceStatus: {}, locked: false, scannedAt: null, mode: 'connecting', error: null };
  L.state.world = App.world;
  var REFRESH_MINUTES = 5;

  function refreshNews(announce) {
    var before = App.world.scannedAt;
    return global.NEWS.load(App.world).then(function (w) {
      L.bus.emit('news', w);
      if (w.locked) { askPassword(); return; }
      if (announce) UIx.toast(w.error || (w.scannedAt === before ? 'No newer scan yet' : 'Showing the latest scan'), w.error ? 'warn' : 'i');
      if (w.scannedAt !== before) runAlerts();
    });
  }

  /* Alerts are evaluated here rather than inside the Signals view so they keep running
     whichever view is open. The server scans all the time, but alerts need this tab open. */
  function runAlerts() {
    if (!App.world || !global.ALERTS) return;
    try {
      var fired = global.ALERTS.evaluate(App.world);
      fired.forEach(function (f) {
        UIx.toast(f.title + ' — ' + f.body, f.tone === 'down' ? 'down' : 'warn', 9000);
      });
      updateAlertBadge();
    } catch (e) { console.error('[alerts]', e); }
  }
  function updateAlertBadge() {
    var b = L.$('.nav-b[data-view="analysis"]');
    if (!b || !global.ALERTS) return;
    var recent = global.ALERTS.history().filter(function (h) { return Date.now() - h.t < 6 * 3600e3; });
    var dot = b.querySelector('.nav-dot');
    if (recent.length) {
      if (!dot) { dot = el('i', { class: 'nav-dot' }); b.appendChild(dot); }
      dot.textContent = recent.length > 9 ? '9+' : String(recent.length);
    } else if (dot) dot.remove();
  }
  App.runAlerts = runAlerts;

  /* ---------- routing ---------- */
  /* '#country/JP' ↔ go('country', {c:'JP'}) */
  function route() {
    var h = (location.hash || '').slice(1).split('/'), c = (h[1] || '').toUpperCase();
    if (h[0] === 'country' && global.UNIVERSE.COUNTRIES[c]) go('country', { c: c }, true);
    else go(App.views.indexOf(h[0]) >= 0 ? h[0] : 'desk', {}, true);
  }
  function go(view, params, fromUrl) {
    if (App.views.indexOf(view) < 0 && App.routable.indexOf(view) < 0) view = 'desk';
    if (view === 'country' && !(params && global.UNIVERSE.COUNTRIES[params.c])) view = 'desk';
    L.state.view = view;
    L.$$('.nav-b').forEach(function (b) { b.classList.toggle('on', b.dataset.view === (view === 'country' ? 'desk' : view)); });
    var host = L.$('#view');
    L.clear(host);
    var def = UIx.get(view);
    if (!def) { host.appendChild(UIx.empty('View "' + view + '" not built')); return; }
    host.appendChild(def.mount(App.world, params || {}));
    host.scrollTop = 0;
    /* a real history entry, so the phone's back button returns to the map */
    try { history[fromUrl ? 'replaceState' : 'pushState'](null, '', '#' + view + (view === 'country' ? '/' + params.c : '')); } catch (e) { /* file:// */ }
    L.bus.emit('view', view);
  }
  App.go = go;

  /* ---------- the lock ---------- */
  function askPassword() {
    if (L.$('.lock')) return;
    var input = el('input', { type: 'password', id: 'lock-pw', autocomplete: 'current-password', 'aria-describedby': 'lock-msg' });
    var msg = el('p', { id: 'lock-msg', class: 'lock-msg', role: 'alert' }), btn = el('button', { class: 'btn primary', type: 'submit', text: 'Open' });
    var box = el('form', { class: 'lock-b', onsubmit: function (e) {
      e.preventDefault();
      btn.disabled = true; msg.textContent = '';
      fetch('/api/unlock', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: input.value }) }).then(function (r) {
        if (r.ok) { box.parentNode.remove(); return refreshNews(); }
        msg.textContent = r.status === 429 ? 'Too many tries. Wait a minute, then try again.' : r.status === 401 ? 'That is not the password.' : 'Could not check the password (' + r.status + '). Try again.';
        input.select();
      }).catch(function () { msg.textContent = 'No connection. Try again.'; }).then(function () { btn.disabled = false; });
    } }, [el('h1', { text: 'Lumen is locked' }), el('label', { for: 'lock-pw', text: 'Password' }), input, btn, msg]);
    document.body.appendChild(el('div', { class: 'lock' }, [box]));
    input.focus();
  }

  /* ---------- command execution ---------- */
  function execute(input) {
    var cmd = global.TERMINAL.parse(input);
    if (!cmd) return;
    switch (cmd.k) {
      case 'link': go('links', { a: cmd.a, b: cmd.b }); break;
      case 'scan': go('links', { scan: cmd.a }); break;
      case 'backtest': go('analysis', { sym: cmd.sym, tab: 'gaps' }); break;
      case 'cascade': go('cascade', { seed: cmd.seed, sev: cmd.sev }); break;
      case 'map': {
        var ent = global.LINKER.resolve(cmd.q);
        if (ent && ent.type === 'country') { go('desk', { focus: ent.id }); }
        else UIx.toast('No country matched "' + cmd.q + '"', 'warn');
        break;
      }
      case 'chart': go('analysis', { sym: cmd.sym, tab: 'gaps' }); break;
      case 'watch': {
        var wl = L.state.settings.watchlist;
        if (wl.indexOf(cmd.sym) < 0) { wl.push(cmd.sym); L.saveSettings(); UIx.toast(cmd.sym + ' added to watchlist', 'up'); L.bus.emit('watchlist'); }
        break;
      }
      case 'unwatch': {
        var w2 = L.state.settings.watchlist;
        var i = w2.indexOf(cmd.sym);
        if (i >= 0) { w2.splice(i, 1); L.saveSettings(); UIx.toast(cmd.sym + ' removed', 'n'); L.bus.emit('watchlist'); }
        break;
      }
      case 'sector': go('desk', { sector: cmd.id }); break;
      case 'signals': go('analysis', { sym: cmd.sym, tab: 'read' }); break;
      case 'rebuild': go('flows', { tab: 'disaster', playbook: cmd.playbook, country: cmd.country }); break;
      case 'costs': go('flows', { tab: 'costs', country: cmd.country }); break;
      case 'alerts': go('analysis', { tab: 'alerts' }); break;
      case 'news': go('desk', { newsQuery: cmd.q }); break;
      case 'goto': go(cmd.view); break;
      case 'risk': showRisk(cmd); break;
      case 'entity': {
        if (cmd.ent.type === 'country') go('country', { c: cmd.ent.id });
        else if (cmd.ent.type === 'sector') go('desk', { sector: cmd.ent.id });
        else if (cmd.ent.type === 'event') go('cascade', { seed: cmd.ent.id, sev: 0.65 });
        else go('analysis', { sym: cmd.ent.id, tab: 'gaps' });
        break;
      }
      case 'help': showHelp(); break;
      case 'error': UIx.toast(cmd.msg, 'warn', 6000); break;
    }
  }
  App.execute = execute;

  function showRisk(cmd) {
    var s = L.state.settings.account;
    var plan = global.RISK.plan({
      t: cmd.sym, equity: s.equity, riskPct: s.riskPerTrade,
      entry: cmd.entry, stop: cmd.stop, rr: 2
    });
    if (!plan) { UIx.toast('Entry and stop must differ', 'warn'); return; }
    UIx.modal('Position size — ' + cmd.sym, [
      el('div', { class: 'grid4' }, [
        UIx.stat('Side', plan.side.toUpperCase()),
        UIx.stat('Quantity', F.num(plan.size.qty, 2)),
        UIx.stat('Notional', F.usd(plan.size.notional, 0)),
        UIx.stat('Risk', F.usd(plan.size.riskAmt, 0), { tone: 'down' }),
        UIx.stat('Stop distance', F.pctRaw(plan.size.stopPct)),
        UIx.stat('Leverage', plan.size.leverage.toFixed(2) + '×'),
        UIx.stat('2R target', F.num(plan.size.target2R, 2), { tone: 'up' }),
        UIx.stat('Breakeven win rate', F.pctRaw(plan.breakevenWinRate, 0))
      ]),
      el('p', { class: 'note', text: plan.note })
    ]);
  }

  function showHelp() {
    UIx.modal('Command reference', [
      el('div', { class: 'help-list' }, global.TERMINAL.HELP.map(function (h) {
        return el('div', { class: 'help-row' }, [
          el('code', { text: h.c }),
          el('span', { text: h.d }),
          el('button', { class: 'mini', text: h.ex, onclick: function () { L.$('#cmd').value = h.ex; execute(h.ex); L.$$('.modal-back').forEach(function (m) { m.remove(); }); } })
        ]);
      }))
    ], { class: 'wide' });
  }

  /* ---------- command bar ---------- */
  function mountCommandBar() {
    var input = L.$('#cmd');
    var drop = L.$('#cmd-drop');
    var sel = -1;

    function renderSuggest() {
      var items = global.TERMINAL.suggest(input.value);
      L.clear(drop);
      if (!items.length || document.activeElement !== input) { drop.style.display = 'none'; return; }
      items.forEach(function (it, i) {
        drop.appendChild(el('div', {
          class: 'cmd-s' + (i === sel ? ' on' : ''),
          onmousedown: function (e) { e.preventDefault(); input.value = it.t; run(); }
        }, [
          el('code', { text: it.t }),
          el('span', { text: it.d }),
          UIx.badge(it.k, it.k === 'cmd' ? 'n' : 'i')
        ]));
      });
      drop.style.display = 'block';
    }
    function run() {
      var v = input.value.trim();
      if (!v) return;
      drop.style.display = 'none';
      execute(v);
    }
    input.addEventListener('input', function () { sel = -1; renderSuggest(); });
    input.addEventListener('focus', renderSuggest);
    input.addEventListener('blur', function () { setTimeout(function () { drop.style.display = 'none'; }, 120); });
    input.addEventListener('keydown', function (e) {
      var items = L.$$('.cmd-s', drop);
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); renderSuggest(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(-1, sel - 1); renderSuggest(); }
      else if (e.key === 'Enter') {
        if (sel >= 0 && items[sel]) input.value = items[sel].querySelector('code').textContent;
        run();
      } else if (e.key === 'Escape') { drop.style.display = 'none'; input.blur(); }
    });
    window.addEventListener('keydown', function (e) {
      if ((e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) && document.activeElement !== input) {
        e.preventDefault(); input.focus(); input.select();
      }
    });
  }

  /* ---------- settings ---------- */
  function priceSettings(w) {
    var p = w.priceStatus || {}, off = !p.on || (p.error && p.error.code === 'key');
    return el('div', { class: 'set-sec' }, [
      el('h4', { text: 'Share prices' }),
      el('p', { class: 'note', text: global.MARKET.note() }),
      p.on && p.count ? el('p', { class: 'note', text: p.count + ' prices saved' + (p.updatedAt ? ', last updated ' + F.ago(p.updatedAt) + ' ago' : '') + (p.limit ? '. ' + Math.min(p.used || 0, p.limit) + ' of ' + p.limit.toLocaleString('en-US') + ' daily requests used.' : '.') +
        (p.limit < 1000 ? ' The free plan covers live ideas and country funds. Single companies need a paid plan, unless an idea is about them.' : '') }) : null,
      off && w.mode !== 'snapshot' ? el('ol', { class: 'steps' }, [
        el('li', { text: 'Get a free key at eodhd.com. It needs no card.' }),
        el('li', { text: 'In Netlify, open your project, then Project configuration, then Environment variables.' }),
        el('li', { text: 'Add EODHD_KEY with the key, and LUMEN_PASSWORD with a password of at least 10 characters.' }),
        el('li', { text: 'Deploy again. This page will ask for the password once on each device.' })
      ]) : null,
      off && w.mode !== 'snapshot' ? el('p', { class: 'note small', text: 'The password is needed because EODHD’s terms let you use its prices yourself but not show them to other people.' }) : null
    ]);
  }
  function showSettings() {
    var s = L.state.settings;
    var w = App.world, age = global.NEWS.ageMinutes(w);
    var body = [
      el('div', { class: 'set-sec' }, [
        el('h4', { text: 'News scanner' }),
        el('p', { class: 'note', text: age === null ? (w.error || 'Connecting…')
          : 'Last scan ' + (age < 1 ? 'just now' : F.ago(w.scannedAt) + ' ago') + ', ' + w.sources.filter(function (x) { return x.ok; }).length + ' of ' + w.sources.length + ' feeds answered.' }),
        el('p', { class: 'note', text: 'The server reads the feeds every 15 minutes, day and night, and keeps 30 days of stories. This page checks for a newer scan every ' + REFRESH_MINUTES + ' minutes.' })
      ]),
      priceSettings(w),
      el('div', { class: 'set-sec' }, [
        el('h4', { text: 'Account & risk' }),
        UIx.field('Account equity (USD)', UIx.number(s.account.equity, function (v) { L.setSetting('account.equity', v || 0); }, { min: 0 })),
        UIx.field('Risk per trade (%)', UIx.number(s.account.riskPerTrade, function (v) { L.setSetting('account.riskPerTrade', v || 0); }, { min: 0.05, max: 10, step: 0.05 })),
        UIx.field('Max sector concentration (%)', UIx.number(s.account.maxSectorPct, function (v) { L.setSetting('account.maxSectorPct', v || 0); }, { min: 5, max: 100 }))
      ]),
      el('div', { class: 'set-sec' }, [
        el('h4', { text: 'Map' }),
        UIx.toggleRow([{ v: 'robinson', n: 'Robinson' }, { v: 'equirect', n: 'Equirectangular' }], s.projection, function (v) {
          L.setSetting('projection', v);
          L.bus.emit('projection', v);
        })
      ])
    ];
    UIx.modal('Settings', body, { class: 'wide' });
  }
  App.showSettings = showSettings;

  /* ---------- disclaimer ---------- */
  function maybeDisclaimer() {
    if (L.state.settings.ackedDisclaimer2) return;
    var m = UIx.modal('Read this first', [
      el('p', { text: 'Lumen helps you spot and read world news that moves money. It is not financial advice, and nothing in it is a recommendation to buy or sell.' }),
      el('ul', {}, [
        el('li', { text: 'The news is real: headlines and links from established outlets, collected every 15 minutes. Always open the article before acting on a headline.' }),
        el('li', { text: 'Sorting is done by keyword rules, so a story can land under the wrong country or topic.' }),
        el('li', { text: 'Share prices are closing prices from the last trading day, not live. Where there is no price, the app says so and never makes one up.' }),
        el('li', { text: 'Knock-on effects are what-if chains built from fixed assumptions, not forecasts.' })
      ])
    ], {
      footer: [el('button', { class: 'btn primary', text: 'Understood', onclick: function () { L.setSetting('ackedDisclaimer2', true); m.close(); } })]
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    var nav = L.$('#nav');
    App.views.forEach(function (v) {
      nav.appendChild(el('button', { class: 'nav-b', 'data-view': v, text: App.viewNames[v], onclick: function () { go(v); } }));
    });
    L.$('#btn-settings').addEventListener('click', showSettings);
    L.$('#btn-help').addEventListener('click', showHelp);
    L.$('#btn-refresh').addEventListener('click', function () { refreshNews(true); });
    mountCommandBar();
    setInterval(refreshNews, REFRESH_MINUTES * 60e3);
    /* a laptop waking up should not show hours-old news until the next tick */
    document.addEventListener('visibilitychange', function () {
      var age = global.NEWS.ageMinutes(App.world);
      if (!document.hidden && (age === null || age >= 15)) refreshNews();
    });
    setInterval(function () { var p = L.$('.p-wire'); if (p && p._status) p._status(); }, 60000);
    L.bus.on('alerts', updateAlertBadge);

    route();
    window.addEventListener('popstate', route);
    maybeDisclaimer();
    refreshNews();

    L.bus.on('watchlist', function () { if (L.state.view === 'desk') go('desk'); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
