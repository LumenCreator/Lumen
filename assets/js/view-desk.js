/* Lumen Terminal — Desk: world map, news wire, and what is unusual today. */
(function (global) {
  'use strict';
  var L = global.Lumen, U = global.UNIVERSE, UIx = global.UI, N = global.NEWS, MK = global.MARKET, el = L.el, F = L.F, M = L.M;

  var state = {
    hours: 72, focus: null, overlay: 'news', query: '', open: {}, openCountry: {},
    search: null              /* {q, own, older, note, loading} */
  };
  var map = null;

  function mount(world, params) {
    if (params.focus) state.focus = params.focus;
    if (params.newsQuery !== undefined) state.query = params.newsQuery || '';
    var root = el('div', { class: 'desk' });

    var left = el('div', { class: 'desk-l' });
    var mid = el('div', { class: 'desk-m' });
    var right = el('div', { class: 'desk-r' });
    root.appendChild(left); root.appendChild(mid); root.appendChild(right);

    left.appendChild(wirePanel(world));
    mid.appendChild(mapPanel(world));
    mid.appendChild(focusPanel(world));
    right.appendChild(railHost(world));

    if (params.sector) setTimeout(function () { showSector(params.sector, world); }, 30);
    return root;
  }

  /* ---------- filtering ---------- */
  function filtered(world) {
    var cutoff = L.clock() - state.hours * 3600e3, ts = N.terms(state.query);
    return world.stories.filter(function (s) { return s.t >= cutoff && N.matches(s, ts); });
  }

  /* ---------- news wire ---------- */
  /* Stories live inside their country. Countries that are busier than usual come first; the
     rest are ordered by how much is happening there. */
  function groupsFor(stories, world, isArchive) {
    var by = {};
    stories.forEach(function (s) {
      var iso = (s.countries || []).filter(function (c) { return U.COUNTRIES[c]; })[0] || '__';
      var g = by[iso] || (by[iso] = { iso: iso, items: [], score: 0, last: 0, maxImp: 0, act: world.countries[iso] || {}, archive: isArchive, per: {} });
      g.items.push(s);
      /* each further story from the same outlet counts for less, so one prolific local feed
         cannot push its country to the top on volume alone */
      var n = g.per[s.src] = (g.per[s.src] || 0) + 1;
      g.score += outlets(s).length * (s.imp / 5) * (L.clock() - s.t < 24 * 3600e3 ? 1.8 : 1) / n;
      g.last = Math.max(g.last, s.t);
      g.maxImp = Math.max(g.maxImp, s.imp);
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) {
      var ua = !isArchive && a.act.unusual ? a.act.ratio : 0, ub = !isArchive && b.act.unusual ? b.act.ratio : 0;
      return (ub - ua) || ((a.iso === '__') - (b.iso === '__')) || (b.score - a.score) || (b.last - a.last);
    }).map(function (g) { g.items.sort(function (a, b) { return b.t - a.t; }); return g; });
  }

  function statusLine(world) {
    var age = N.ageMinutes(world), every = world.everyMinutes || 15;
    if (age === null) return el('div', { class: 'wire-status bad' }, [world.error || 'Connecting to the news scanner…']);
    var ok = world.sources.filter(function (x) { return x.ok; }).length;
    var when = age < 1 ? 'just now' : F.ago(world.scannedAt) + ' ago';
    if (world.mode === 'snapshot') {
      return el('div', { class: 'wire-status old' }, ['Saved copy from ' + new Date(world.scannedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) + '. It does not update.']);
    }
    var late = age > every * 2 + 5;
    return el('div', { class: 'wire-status' + (late || world.error ? ' old' : ''), title: 'The server scans every ' + every + ' minutes' }, [
      (late ? 'Out of date: last scan ' : 'Updated ') + when + ' · ' + ok + ' of ' + world.sources.length + ' feeds' +
      (world.error ? ' · could not refresh: ' + world.error : '')
    ]);
  }

  function wirePanel(world) {
    var listHost = el('div', { class: 'wire' }), status = el('div', {});

    function render() {
      var keep = listHost.scrollTop;
      L.clear(status);
      status.appendChild(statusLine(world));
      L.clear(listHost);

      if (state.search) {
        var a = state.search, all = a.own.concat(a.older);
        listHost.appendChild(el('div', { class: 'arch-head' }, [
          el('b', { text: 'Search: “' + a.q + '”' }),
          el('span', { class: a.loading ? 'arch-load' : '', text: a.loading ? 'searching…'
            : a.own.length + ' from the last 30 days' + (a.older.length ? ' · ' + a.older.length + ' older' : '') }),
          el('button', { class: 'mini', text: 'clear', onclick: function () { state.search = null; render(); } })
        ]));
        if (a.note) listHost.appendChild(el('div', { class: 'arch-note', text: a.note }));
        if (!a.loading && !all.length) listHost.appendChild(UIx.empty('No stories found', 'Try fewer or different words.'));
        groupsFor(all, world, true).forEach(function (g) { listHost.appendChild(countryGroup(g, world)); });
        listHost.appendChild(el('div', { class: 'arch-div', text: 'latest news' }));
      }

      var items = filtered(world);
      if (items.length) groupsFor(items, world, false).forEach(function (g) { listHost.appendChild(countryGroup(g, world)); });
      else if (!world.stories.length) {
        listHost.appendChild(UIx.empty(world.error ? 'No news to show' : 'Loading the latest news…', world.error ? 'Lumen only shows real stories, so this stays empty until the scanner answers.' : ''));
      } else listHost.appendChild(UIx.empty('Nothing matches in this time range', state.query ? 'Press Enter to search the last 30 days and older.' : 'Pick a longer range.'));
      listHost.scrollTop = keep;
    }

    var search = el('input', {
      class: 'wire-s', type: 'search', placeholder: 'Filter, or press Enter to search older news', value: state.query,
      oninput: L.debounce(function (e) { state.query = e.target.value; render(); }, 200)
    });
    search.addEventListener('keydown', function (e) {
      var q = search.value.trim();
      if (e.key !== 'Enter' || !q) return;
      var mine = state.search = { q: q, own: [], older: [], loading: true };
      render();
      N.search(world, q).then(function (r) {
        if (state.search !== mine) return;          /* cleared, or a newer search was started */
        state.search = r;
        state.query = search.value = '';            /* the results are listed; stop filtering the rest */
        render();
      });
    });

    var ranges = UIx.toggleRow([{ v: 24, n: '24h' }, { v: 72, n: '3d' }, { v: 168, n: '7d' }, { v: 720, n: '30d' }], state.hours, function (v) {
      state.hours = +v;
      L.$$('.seg-b', ranges).forEach(function (b, i) { b.classList.toggle('on', [24, 72, 168, 720][i] === state.hours); });
      refreshAll(world);
      if (state.hours > 168) N.load(world, 30).then(function () { refreshAll(world); });
    });
    var p = UIx.panel('', { class: 'p-wire bare', actions: [ranges] }, [search, status, listHost]);
    p._render = render;
    p._status = function () { L.clear(status); status.appendChild(statusLine(world)); };
    render();
    return p;
  }

  function countryGroup(g, world) {
    var meta = U.COUNTRIES[g.iso];
    var name = meta ? meta.n : 'Global';
    var open = !!state.openCountry[g.iso + (g.archive ? ':a' : '')];
    var key = g.iso + (g.archive ? ':a' : '');

    var wrap = el('section', { class: 'cgrp' + (open ? ' open' : ''), 'data-iso': g.iso });
    var head = el('div', { class: 'cgrp-h' }, [
      el('i', { class: 'cgrp-caret', text: '▸' }),
      el('b', { class: 'cgrp-n', text: name }),
      !g.archive && g.act.unusual ? el('span', { class: 'cgrp-up', text: g.act.ratio.toFixed(1) + '× usual',
        title: g.act.n24 + ' stories in the last 24 hours, against ' + g.act.avg + ' on a normal day' }) : null,
      el('span', { class: 'cgrp-c', text: String(g.items.length) }),
      el('span', { class: 'cgrp-t', text: F.ago(g.last) })
    ]);
    var body = el('div', { class: 'cgrp-b' });
    var hasIdea = !g.archive && meta && global.COUNTRY.leadsFor(world, g.iso).some(function (l) { return l.c === g.iso && global.COUNTRY.live(l); });
    if (hasIdea) head.insertBefore(el('span', { class: 'cgrp-up idea-tag', text: 'idea' }), head.querySelector('.cgrp-c'));
    function fill() {
      if (meta && !g.archive) body.appendChild(el('button', { class: 'cgrp-go', text: 'Open the ' + name + ' page →', onclick: function () { global.APP.go('country', { c: g.iso }); } }));
      g.items.forEach(function (item) { body.appendChild(storyRow(item, world)); });
    }

    head.addEventListener('click', function () {
      var nowOpen = !state.openCountry[key];
      state.openCountry[key] = nowOpen;
      wrap.classList.toggle('open', nowOpen);
      if (nowOpen && !body.childNodes.length) fill();
      if (nowOpen && meta) {
        state.focus = g.iso;
        if (map) map.highlight([g.iso]);
        var fp = L.$('.p-focus');
        if (fp && fp._render) fp._render();
      }
    });
    if (open) fill();

    wrap.appendChild(head);
    wrap.appendChild(body);
    return wrap;
  }

  function storyRow(s, world) {
    var row = el('article', { class: 'st k-' + s.k + (s.imp >= 5 ? ' hot' : '') });
    row.appendChild(el('div', { class: 'st-line' }, [el('h4', { class: 'st-h', text: s.h })]));
    row.appendChild(el('div', { class: 'st-foot' }, [
      el('span', { class: 'st-src', text: s.src + (outlets(s).length > 1 ? ' +' + (outlets(s).length - 1) + ' more' : '') }),
      el('span', { class: 'st-ago', text: s.archive ? F.date(new Date(s.t)) : (s.dated === false ? 'seen ' : '') + F.ago(s.t), title: s.dated === false ? 'This feed gives no publish time, so this is when Lumen first saw it' : '' }),
      el('i', { class: 'st-caret', text: '▾' })
    ]));

    var panel = el('div', { class: 'st-roll' });
    row.appendChild(panel);

    row.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target.closest('.chip') || e.target.closest('button') || e.target.closest('a')) return;
      var isOpen = row.classList.toggle('open');
      state.open[s.id] = isOpen;
      if (isOpen && !panel.childNodes.length) buildRoll(panel, s, world);
    });
    if (state.open[s.id]) {
      row.classList.add('open');
      buildRoll(panel, s, world);
    }
    return row;
  }

  /* one entry per news organisation, in the order they published */
  function outlets(s) {
    var seen = {};
    return (s.outlets || []).slice().sort(function (a, b) { return a.t - b.t; })
      .filter(function (o) { if (seen[o.src]) return false; seen[o.src] = 1; return true; });
  }
  function sourceList(s) {
    var os = outlets(s);
    return el('section', { class: 'roll-sec' }, [
      el('h5', { text: os.length > 1 ? 'Reported by ' + os.length + ' outlets' : 'Read the article' }),
      el('ul', { class: 'src-list' }, os.map(function (o) {
        return el('li', {}, [el('a', { href: o.url, target: '_blank', rel: 'noopener noreferrer', text: o.src }), el('span', { text: o.h })]);
      }))
    ]);
  }

  /* Everything about a story lives in the roll-down: what it touches, the cascade it implies,
     and what it connects to. Nothing opens a separate window. */
  function buildRoll(panel, s, world) {
    L.clear(panel);

    /* --- what it touches --- */
    var tags = el('div', { class: 'st-tags' });
    (s.countries || []).forEach(function (c) {
      if (!U.COUNTRIES[c]) return;
      tags.appendChild(UIx.countryChip(c, function (iso) { setFocus(iso, world); }));
    });
    (s.sectors || []).forEach(function (sec) {
      var chip = UIx.sectorChip(sec, function (id) { showSector(id, world); });
      if (chip) tags.appendChild(chip);
    });
    (s.tickers || []).slice(0, 4).forEach(function (t) {
      var e = U.findEntity(t);
      tags.appendChild(el('span', { class: 'chip tick', title: t, text: e ? e.n + ' ' + t : t }));
    });
    if (s.choke) {
      var cp = U.CHOKEPOINTS.filter(function (x) { return x.id === s.choke; })[0];
      if (cp) tags.appendChild(el('span', { class: 'chip choke', text: '⚓ ' + cp.n, title: cp.flow }));
    }
    panel.appendChild(el('div', { class: 'roll-meta' }, [
      el('span', { class: 'st-k', text: s.k }),
      s.archive ? null : el('span', { text: 'importance ' + s.imp + '/5' }),
      el('span', { text: (s.dated === false ? 'first seen ' : '') + new Date(s.t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) })
    ]));
    if (s.summary) panel.appendChild(el('p', { class: 'roll-sum', text: s.summary }));
    panel.appendChild(tags);
    panel.appendChild(sourceList(s));

    /* Most real stories set off no chain and link no two companies. Then these add nothing. */
    var c = cascadeBlock(s, world), l = linkBlock(s, world);
    if (c) panel.appendChild(c);
    if (l) panel.appendChild(l);
  }

  function cascadeBlock(s, world) {
    var C = global.CASCADE;
    var seeds = C.seedsForStory(s);
    var seedId = seeds[0] ? seeds[0].id : null;
    if (!seedId) return null;
    var sev = M.clamp(0.35 + (s.imp / 5) * 0.5, 0.2, 0.95);
    var run = C.propagate(seedId, sev, { maxDepth: 5, minP: 0.12 });
    var ex = C.expressions(run);

    /* the strongest consumer-facing route, as a compact chain */
    var prefer = ['s_energy', 'pump_prices', 'cpi_up', 'cost_of_living', 'discretionary_down',
      'rates_higher', 'elec_bills', 'battery_demand', 's_battery', 's_semis', 's_defense', 's_mining'];
    var target = null;
    for (var i = prefer.length - 1; i >= 0; i--) if (run.byId[prefer[i]]) { target = prefer[i]; break; }
    if (!target) {
      var deep = run.nodes.filter(function (n) { return n.depth > 0; }).sort(function (a, b) { return b.depth - a.depth; })[0];
      target = deep ? deep.id : seedId;
    }
    var chain = C.chainTo(run, target);

    var wrap = el('section', { class: 'roll-sec' });
    wrap.appendChild(el('h5', {}, [
      'Possible knock-on effects',
      el('button', { class: 'mini', text: 'full cascade →', onclick: function (e) {
        e.stopPropagation(); global.APP.go('cascade', { seed: seedId, sev: sev });
      } })
    ]));
    wrap.appendChild(el('div', { class: 'mini-chain' }, chain.map(function (c, i) {
      return el('span', { class: 'mc-seg', title: c.edge ? c.edge.why : '' }, [
        el('b', { text: c.n }),
        i > 0 ? el('i', { text: Math.round(c.stepP * 100) + '%' }) : null,
        i < chain.length - 1 ? el('u', { text: '→' }) : null
      ]);
    })));
    var w = ex.winners.slice(0, 3), l = ex.losers.slice(0, 3);
    wrap.appendChild(el('div', { class: 'mini-wl' }, [
      w.length ? el('div', { class: 'mw up' }, [
        el('span', { class: 'mw-l', text: 'Gains' }),
        el('div', {}, w.map(function (x) {
          return el('span', { class: 'mw-s', title: x.n }, [
            el('b', { text: x.n.split(' —')[0] }),
            el('em', { text: x.leaders.slice(0, 3).map(function (y) { return y.t; }).join(' ') })
          ]);
        }))
      ]) : null,
      l.length ? el('div', { class: 'mw down' }, [
        el('span', { class: 'mw-l', text: 'Hurts' }),
        el('div', {}, l.map(function (x) {
          return el('span', { class: 'mw-s', title: x.n }, [
            el('b', { text: x.n.split(' —')[0] }),
            el('em', { text: x.leaders.slice(0, 3).map(function (y) { return y.t; }).join(' ') })
          ]);
        }))
      ]) : null
    ]));
    wrap.appendChild(el('p', { class: 'roll-sum', text: 'A what-if built from fixed assumptions, not a forecast. The percentages are guesses written into the model.' }));
    return wrap;
  }

  function linkBlock(s, world) {
    var LK = global.LINKER;
    /* only when the story itself names two things worth comparing */
    var ts = (s.tickers || []).filter(function (t) { return U.findEntity(t); });
    var home = ts[0] && (U.findEntity(ts[0]) || {}).c;
    var a = ts[0], b = ts[1] || (s.countries || []).filter(function (c) { return c !== home; })[0];
    if (!a || !b) return null;

    var r;
    try { r = LK.analyse(a, b, { world: world, days: 90 }); } catch (e) { r = null; }
    if (!r || r.error || !r.paths[0]) return null;

    var wrap = el('section', { class: 'roll-sec' });
    wrap.appendChild(el('h5', {}, [
      'How these connect',
      el('button', { class: 'mini', text: 'full analysis →', onclick: function (e) {
        e.stopPropagation(); global.APP.go('links', { a: a, b: b });
      } })
    ]));
    var tone = r.strength >= 62 ? 'up' : r.strength >= 38 ? 'warn' : 'n';
    wrap.appendChild(el('div', { class: 'mini-link' }, [
      el('span', { class: 'ml-score t-' + tone, text: String(r.strength) }),
      el('div', { class: 'ml-b' }, [
        el('b', { text: r.a.n + ' ↔ ' + r.b.n }),
        el('span', { text: r.verdict.toLowerCase() + ' · ' + r.agreement + ' of ' + r.channels + ' checks agree' })
      ])
    ]));
    if (r.paths[0]) {
      wrap.appendChild(el('div', { class: 'mini-path' }, r.paths[0].nodes.map(function (n, i) {
        return el('span', {}, [
          el('b', { text: n.n }),
          i < r.paths[0].nodes.length - 1 ? el('u', { text: '→' }) : null
        ]);
      })));
    }
    if (r.read && r.read[0]) wrap.appendChild(el('p', { class: 'roll-sum', text: r.read[0] }));
    return wrap;
  }

  /* ---------- story detail ---------- */
  function showStory(s, world) {
    var seeds = global.CASCADE.seedsForStory(s);
    var body = [
      el('div', { class: 'sd-head' }, [
        UIx.impactDots(s.imp),
        el('span', { class: 'st-k', text: s.k }),
        el('span', { class: 'st-src', text: s.src }),
        el('span', { class: 'st-ago', text: new Date(s.t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) })
      ]),
      el('h3', { text: s.h }),
      s.summary ? el('p', { class: 'note', text: s.summary }) : null,
      el('div', { class: 'sd-tags' }, [].concat(
        (s.countries || []).map(function (c) { return UIx.countryChip(c, function (iso) { setFocus(iso, world); closeModals(); }); }),
        (s.sectors || []).map(function (x) { return UIx.sectorChip(x, function (id) { closeModals(); showSector(id, world); }); }),
        (s.tickers || []).map(function (t) { return UIx.tickerChip(t, function (x) { closeModals(); global.APP.execute('chart ' + x); }); })
      ))
    ];

    /* implied factor pressure */
    var fkeys = Object.keys(s.f || {}).filter(function (k) { return Math.abs(s.f[k]) > 0.05; });
    if (fkeys.length) {
      body.push(el('h4', { class: 'sd-sub', text: 'Implied factor pressure' }));
      body.push(UIx.canvasBox('', 22 * fkeys.length + 10, function (cv) {
        global.CHART.hbars(cv, fkeys.map(function (k) {
          return { k: global.LINKER.FACTOR_NAMES[k] || k, v: s.f[k] };
        }), { fmt: function (v) { return v.toFixed(2); }, labelW: 120 });
      }));
    }

    if (seeds.length) body.push(el('h4', { class: 'sd-sub', text: 'Run this as a scenario' }));
    body.push(el('div', { class: 'sd-seeds' }, seeds.map(function (sd) {
      var node = global.CASCADE.NODE_BY_ID[sd.id];
      return el('button', {
        class: 'btn', onclick: function () { closeModals(); global.APP.go('cascade', { seed: sd.id, sev: M.clamp(0.35 + (s.imp / 5) * 0.5, 0.2, 0.95) }); }
      }, ['→ ' + node.n + '  ', UIx.badge('match ' + Math.round(sd.w * 100) + '%', 'i')]);
    })));

    body.push(sourceList(s));
    UIx.modal(s.k.toUpperCase() + ' · ' + ((U.COUNTRIES[(s.countries || [])[0]] || {}).n || 'Global'), body, { class: 'wide' });
  }

  function closeModals() { L.$$('.modal-back').forEach(function (m) { m.remove(); }); }

  /* ---------- map ---------- */
  function mapPanel(world) {
    var host = el('div', { class: 'map-host' });
    var legend = el('div', { class: 'map-legend' });

    var actions = [
      UIx.toggleRow([
        { v: 'news', n: 'Attention' }, { v: 'conflict', n: 'Conflict' }, { v: 'energy', n: 'Energy' }, { v: 'trade', n: 'Trade' }
      ], state.overlay, function (v) {
        state.overlay = v;
        L.$$('.p-map .seg-b').forEach(function (b, i) { b.classList.toggle('on', ['news', 'conflict', 'energy', 'trade'][i] === v); });
        paint(world);
      }),
      el('button', { class: 'mini', text: 'reset view', onclick: function () { if (map) map.reset(); } })
    ];

    var p = UIx.panel('Global Situation Map', { icon: '🌐', class: 'p-map', actions: actions, bodyClass: 'nopad' }, [host, legend]);

    setTimeout(function () {
      map = new global.WORLDMAP.MapView(host);
      map.onCountry = function (iso) { setFocus(iso, world); };
      map.onPin = function (pin) {
        if (pin.data && pin.data.h) showStory(pin.data, world);
        else if (pin.data && pin.data.flow) showChoke(pin.data, world);
      };
      host.addEventListener('mousemove', function (e) { map.moveTip(e); });
      paint(world);
    }, 0);

    L.clear(legend);
    legend.appendChild(el('div', { class: 'lg-scale' }, [
      el('span', { text: 'quiet' }),
      el('i', { class: 'lg-grad' }),
      el('span', { text: 'active' })
    ]));
    ['conflict', 'event', 'choke'].forEach(function (k) {
      legend.appendChild(el('span', { class: 'lg-k' }, [el('i', { class: 'lg-pin lm-pin-' + k }), k === 'choke' ? 'chokepoint' : k]));
    });
    legend.appendChild(el('span', { class: 'lg-note', text: 'scroll to zoom · drag to pan · click a country to focus everything on it' }));
    return p;
  }

  L.bus.on('projection', function (v) { if (map && L.$('.map-host')) { map.setProjection(v); paint(global.APP.world); } });

  function paint(world, keepView) {
    if (!map) return;
    var kindFilter = state.overlay === 'news' ? null : function (s) {
      if (state.overlay === 'conflict') return s.k === 'conflict' || (s.f && s.f.war > 0.2);
      if (state.overlay === 'energy') return s.k === 'energy' || (s.f && Math.abs(s.f.oil || 0) > 0.2);
      if (state.overlay === 'trade') return s.k === 'trade' || s.k === 'supplychain';
      return true;
    };
    var stories = world.stories;
    map.setHeat(global.WORLDMAP.heatFromStories(stories, state.hours, kindFilter));
    map.setPins(global.WORLDMAP.pinsFromStories(stories.filter(function (s) { return !kindFilter || kindFilter(s); }), state.hours, 24));
    map.setArcs(global.WORLDMAP.arcsFromStories(stories.filter(function (s) { return !kindFilter || kindFilter(s); }), state.hours, 16));
    map.highlight(state.focus ? [state.focus] : null);
    if (state.focus && !keepView) map.focusCountry(state.focus);
  }

  function setFocus(iso, world) {
    if (!L.$('.desk')) { global.APP.go('country', { c: iso }); return; }
    var same = state.focus === iso;
    state.focus = same ? null : iso;
    /* opening a country on the map opens the same country's group in the wire */
    if (!same) {
      state.openCountry[iso] = true;
      refreshAll(world);
      setTimeout(function () {
        var g = L.$('.cgrp[data-iso="' + iso + '"]');
        if (g && g.scrollIntoView) g.scrollIntoView({ block: 'nearest' });
      }, 30);
    } else {
      state.openCountry[iso] = false;
      refreshAll(world);
    }
    if (map) {
      map.highlight(state.focus ? [state.focus] : null);
      if (state.focus) map.focusCountry(state.focus); else map.reset();
    }
  }

  function refreshAll(world, keepView) {
    ['.p-wire', '.p-focus', '.rail'].forEach(function (c) { var n = L.$(c); if (n && n._render) n._render(); });
    paint(world, keepView);
  }
  /* new stories arrived while the Desk is open: redraw without moving the reader or the map */
  L.bus.on('news', function (world) { if (L.$('.desk')) refreshAll(world, true); });

  function showChoke(cp, world) {
    UIx.modal(cp.n, [
      el('p', { class: 'note', text: cp.flow }),
      el('div', { class: 'sd-tags' }, cp.at.map(function (c) { return UIx.countryChip(c, function (iso) { closeModals(); setFocus(iso, world); }); })),
      el('button', { class: 'btn primary', text: 'Run the disruption scenario', onclick: function () {
        closeModals();
        var seedMap = { hormuz: 'me_conflict', suez: 'me_conflict', taiwan: 'taiwan_crisis', malacca: 'taiwan_crisis', bosphorus: 'russia_escalation' };
        global.APP.go('cascade', { seed: seedMap[cp.id] || 'me_conflict', sev: 0.75 });
      } })
    ]);
  }

  /* ---------- focus / country panel ---------- */
  function focusPanel(world) {
    var host = el('div', { class: 'focus-b' });
    var p = UIx.panel('Ideas to check', { icon: '🔎', class: 'p-focus' }, [host]);
    p._render = function () {
      L.clear(host);
      var title = p.querySelector('.pnl-t span:nth-child(2)');
      if (!state.focus) {
        if (title) title.textContent = 'Ideas to check, all countries';
        host.appendChild(globalBrief(world));
        return;
      }
      var meta = U.COUNTRIES[state.focus];
      if (title) title.textContent = (meta ? meta.n : state.focus);
      host.appendChild(countryBrief(state.focus, world));
    };
    p._render();
    return p;
  }

  /* The short version. The country's own page has the checks, the currency and all its news. */
  function countryBrief(iso, world) {
    var C = global.COUNTRY, a = C.answer(world, iso), ls = C.leadsFor(world, iso);
    return el('div', { class: 'brief' }, [
      el('div', { class: 'cty-ans small t-' + a.tone }, [
        el('div', {}, [el('h2', { text: a.h }), a.p ? el('p', { text: a.p }) : null]),
        el('button', { class: 'btn primary', text: 'Open the ' + C.name(iso) + ' page', onclick: function () { global.APP.go('country', { c: iso }); } })
      ]),
      ls.length ? leadTable(ls, false) : null
    ]);
  }
  function leadTable(ls, showCountry) {
    var C = global.COUNTRY;
    return UIx.table((showCountry ? [{ t: 'Country' }] : []).concat([{ t: 'Idea' }, { t: '', align: 'r' }]), ls.map(function (l) {
      return { _class: 'clk', _click: function () { global.APP.go('country', { c: l.c }); }, cells: (showCountry ? [C.name(l.c)] : []).concat([C.title(l), { node: C.badge(l), align: 'r' }]) };
    }));
  }
  /* No country picked: the ideas from every country, best first. */
  function globalBrief(world) {
    var C = global.COUNTRY, good = world.leads.filter(function (l) { return C.live(l) || l.verdict === 'risk'; }), rest = world.leads.filter(function (l) { return good.indexOf(l) < 0; });
    if (!world.scannedAt) return UIx.empty(world.error ? 'No news to judge' : 'Connecting…');
    return el('div', { class: 'p-leads' }, [
      good.length ? leadTable(good, true) : UIx.empty('Nothing worth acting on right now', rest.length ? 'Every idea in the news failed at least one check.' : 'None of the news is the kind that usually moves a price.'),
      rest.length ? el('details', { open: state.ruledOut ? 'open' : null, ontoggle: function (e) { state.ruledOut = e.target.open; } }, [el('summary', { text: rest.length + ' ruled out, and why' }), leadTable(rest, true)]) : null
    ]);
  }

  /* ---------- sector modal ---------- */
  function showSector(id, world) {
    var ind = U.findIndustry(id);
    if (!ind) { UIx.toast('Unknown sector: ' + id, 'warn'); return; }
    var rows = ind.leaders.map(function (l) {
      return [l.t, l.n, (U.COUNTRIES[l.c] || {}).n || l.c, { t: String(mentions(world, l.t)), align: 'r' }, l.note];
    });
    var recent = world.stories.filter(function (s) { return (s.sectors || []).indexOf(id) >= 0; }).slice(0, 8);
    var expKeys = Object.keys(ind.exp);
    UIx.modal(ind.icon + ' ' + ind.n, [
      el('h4', { class: 'sd-sub', text: 'Latest stories' }),
      recent.length ? el('div', { class: 'wire compact' }, recent.map(function (s) { return storyRow(s, world); })) : UIx.empty('No recent stories'),
      el('h4', { class: 'sd-sub', text: 'Major companies' }),
      UIx.table([{ t: 'Ticker' }, { t: 'Company' }, { t: 'Country' }, { t: 'Stories, 7 days', align: 'r' }, { t: 'Why it matters' }], rows),
      el('h4', { class: 'sd-sub', text: 'Assumed sensitivity to world events' }),
      UIx.canvasBox('', expKeys.length * 20 + 10, function (cv) {
        global.CHART.hbars(cv, expKeys.map(function (k) { return { k: global.LINKER.FACTOR_NAMES[k] || k, v: ind.exp[k] }; }),
          { fmt: function (v) { return v.toFixed(2); }, labelW: 120 });
      })
    ], { class: 'wide' });
  }

  /* ---------- right rail ---------- */
  function mentions(world, t) {
    var from = L.clock() - 7 * 86400e3;
    return world.stories.filter(function (s) { return s.t > from && (s.tickers || []).indexOf(t) >= 0; }).length;
  }
  function railHost(world) {
    var host = el('div', { class: 'rail' });
    host._render = function () {
      L.clear(host);
      [busyPanel, industryPanel, watchPanel, feedsPanel].forEach(function (f) { var p = f(world); if (p) host.appendChild(p); });
    };
    host._render();
    return host;
  }

  function busyPanel(world) {
    var rows = Object.keys(world.countries).filter(function (c) { return U.COUNTRIES[c]; })
      .map(function (c) { return { c: c, a: world.countries[c] }; });
    var learnt = rows.some(function (r) { return r.a.ratio !== undefined; });
    rows = learnt ? rows.filter(function (r) { return r.a.n24 >= 3; }).sort(function (a, b) { return b.a.ratio - a.a.ratio; })
      : rows.filter(function (r) { return r.a.n24; }).sort(function (a, b) { return b.a.n24 - a.a.n24; });
    var need = (world.baselineDays || 3) + 1, day = world.startedAt ? Math.min(need, Math.floor((L.clock() - world.startedAt) / 86400e3) + 1) : 1;
    return UIx.panel(learnt ? 'Busier than usual' : 'Most covered today', { icon: '📈', class: 'p-busy' }, [
      learnt || !rows.length ? null : el('p', { class: 'note small', text: 'Learning what a normal day looks like for each country: day ' + day + ' of ' + need + '. After that, this shows who is unusually busy.' }),
      rows.length ? UIx.table([{ t: 'Country' }, { t: '24h', align: 'r' }].concat(learnt ? [{ t: 'Usual', align: 'r' }, { t: '', align: 'r' }] : []),
        rows.slice(0, 8).map(function (r) {
          return { _class: 'clk', _click: function () { setFocus(r.c, world); }, cells: [U.COUNTRIES[r.c].n, { t: String(r.a.n24), align: 'r' }].concat(
            learnt ? [{ t: String(r.a.avg), align: 'r' }, { t: r.a.ratio.toFixed(1) + '×', align: 'r', class: r.a.unusual ? 'warn' : '' }] : []) };
        })) : UIx.empty('No stories yet')
    ]);
  }

  function industryPanel(world) {
    var from = L.clock() - state.hours * 3600e3, n = {};
    world.stories.forEach(function (s) { if (s.t > from) (s.sectors || []).forEach(function (x) { n[x] = (n[x] || 0) + 1; }); });
    var rows = U.INDUSTRIES.filter(function (i) { return n[i.id]; }).sort(function (a, b) { return n[b.id] - n[a.id]; });
    return UIx.panel('Industries in the news', { icon: '🏭', class: 'p-ind' }, [
      rows.length ? UIx.table([{ t: 'Industry' }, { t: 'Stories', align: 'r' }], rows.map(function (i) {
        return { _class: 'clk', _click: function () { showSector(i.id, world); }, cells: [
          { node: el('span', {}, [el('i', { class: 'dot', style: { background: i.color } }), ' ' + i.n.split(' —')[0]]) }, { t: String(n[i.id]), align: 'r' }] };
      })) : UIx.empty('No stories yet')
    ]);
  }

  function watchPanel(world) {
    var wl = L.state.settings.watchlist;
    return UIx.panel('Watchlist', { icon: '👁', class: 'p-watch' }, [
      wl.length ? UIx.table([{ t: 'Name' }, { t: 'Close', align: 'r' }, { t: 'Day', align: 'r' }, { t: 'Stories', align: 'r' }], wl.map(function (t) {
        var q = MK.quote(t);
        return { _class: 'clk', _click: function () { var e = U.findEntity(t); state.query = e ? e.n.split(/[ (]/)[0] : t; global.APP.go('desk'); },
          cells: [{ node: el('span', {}, [t + ' ', el('small', { class: 'dimt', text: (U.findEntity(t) || {}).n || '' })]) }, { t: q ? MK.money(q) : '—', align: 'r', title: q ? 'Closing price, ' + MK.day(q.date) : 'No price saved' },
            { t: q ? MK.pct(q.day) : '—', align: 'r', class: q ? MK.tone(q.day) : '' }, { t: String(mentions(world, t)), align: 'r' }] };
      })) : UIx.empty('Watchlist empty', 'Type: watch NVDA'),
      el('p', { class: 'note small', text: MK.note() })
    ]);
  }

  function feedsPanel(world) {
    var bad = world.sources.filter(function (x) { return !x.ok; }), ok = world.sources.length - bad.length;
    return UIx.panel('News feeds', { icon: '📡', class: 'p-feeds' }, [
      world.sources.length ? el('details', {}, [
        el('summary', { text: ok + ' of ' + world.sources.length + ' working' + (bad.length ? ' · failed: ' + bad.map(function (x) { return x.outlet; }).join(', ') : '') }),
        UIx.table([{ t: 'Feed' }, { t: 'Read', align: 'r' }, { t: 'Kept', align: 'r' }], world.sources.map(function (x) {
          return [x.outlet + ' (' + x.id + ')', { t: x.ok ? String(x.items) : 'failed', align: 'r', class: x.ok ? '' : 'down', title: x.error || '' }, { t: x.ok ? String(x.kept) : '', align: 'r' }];
        })),
        el('p', { class: 'note small', text: '“Kept” counts new finance-related stories from the latest scan. Everything else is dropped.' })
      ]) : UIx.empty('Not connected')
    ]);
  }

  global.DESK = { storyRow: storyRow };
  UIx.register('desk', { mount: mount });
})(window);
