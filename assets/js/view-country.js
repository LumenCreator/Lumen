/* Lumen Terminal — a page for one country, built around one question: is there anything here
   worth acting on? The answer comes first, then the checks behind it, then the news. Ideas that
   fail a check stay visible with the reason, because "nothing here" is only useful if you can
   see what was ruled out. */
(function (global) {
  'use strict';
  var L = global.Lumen, U = global.UNIVERSE, UIx = global.UI, MK = global.MARKET, el = L.el, F = L.F;

  var VERDICT = {
    opportunity: { n: 'Opportunity', tone: 'up', d: 'Passed all six checks' },
    check: { n: 'Check the price', tone: 'warn', d: 'Passed what can be tested. Look at a price chart before anything else' },
    weak: { n: 'No track record', tone: 'n', d: 'Similar news has not paid off before' },
    against: { n: 'Market disagrees', tone: 'n', d: 'The price has gone the other way since the news' },
    risk: { n: 'Warning', tone: 'down', d: 'Points to prices falling, so it matters most if you already own this' },
    early: { n: 'Too early', tone: 'n', d: 'Not confirmed yet' },
    late: { n: 'Probably too late', tone: 'n', d: 'The news is old or the price has moved' }
  };
  var MARK = { pass: ['✓', 'Passed'], fail: ['✕', 'Failed'], unknown: ['?', 'Not checked'] };
  var st = { iso: null, open: {}, all: false };

  /* euro countries share the euro area's ideas: one central bank, one currency */
  function leadsFor(world, iso) {
    var euro = iso !== 'EU' && world.fx && world.fx.byCountry[iso] === 'EUR';
    return world.leads.filter(function (l) { return l.c === iso || (euro && l.c === 'EU'); });
  }
  function live(l) { return l.verdict === 'opportunity' || l.verdict === 'check'; }
  function name(iso) { return (U.COUNTRIES[iso] || {}).n || iso; }
  function company(m) { return m.n || (U.findEntity(m.t) || {}).n || m.t; }
  function title(l) {
    if (l.event === 'company_up' || l.event === 'company_down') return l.n.replace('a company', company({ t: l.subject }));
    return l.subject ? l.subject + ': ' + l.n.toLowerCase() : l.n;
  }
  function badge(l) { var v = VERDICT[l.verdict]; return UIx.badge(v.n, v.tone, v.d); }

  /* One sentence that answers the question. */
  function answer(world, iso) {
    if (!world.scannedAt) return { tone: 'n', h: world.error ? 'No news to judge' : 'Connecting…', p: world.error || '' };
    var ls = leadsFor(world, iso), good = ls.filter(function (l) { return l.verdict === 'opportunity'; }), look = ls.filter(function (l) { return l.verdict === 'check'; }),
      risk = ls.filter(function (l) { return l.verdict === 'risk'; }), out = ls.length - good.length - look.length - risk.length;
    var ruled = out ? out + (out === 1 ? ' idea was' : ' ideas were') + ' looked at and ruled out.' : '';
    if (good.length) return { tone: 'up', h: good.length === 1 ? 'One opportunity' : good.length + ' opportunities', p: 'Passed all six checks. ' + ruled };
    if (look.length) return { tone: 'warn', h: look.length === 1 ? 'One idea worth checking' : look.length + ' ideas worth checking', p: (look.every(function (l) { return l.checks.some(function (c) { return c.k === 'early' && c.state === 'pass'; }); })
      ? 'The news holds up and the price had not moved much at the last close. There are not enough past cases to say whether news like this pays off, so check a live price first. '
      : 'The news holds up. Whether the price has already moved can’t be tested here yet, so look at a price chart first. ') + ruled };
    if (risk.length) return { tone: 'down', h: 'Nothing to buy, but a warning', p: 'The news points to prices falling. ' + ruled };
    return { tone: 'n', h: 'Nothing to act on right now', p: ruled || 'None of the news from the last five days is the kind that usually moves a price.' };
  }

  function mount(world, params) {
    st.iso = U.COUNTRIES[params.c] ? params.c : 'US';
    st.all = false;
    var root = el('div', { class: 'cty' });
    root._render = function () { L.clear(root); build(root, world); };
    root._render();
    return root;
  }
  L.bus.on('news', function () {
    var r = L.$('.cty'), v = L.$('#view');
    if (r && r._render) { var y = v.scrollTop; r._render(); v.scrollTop = y; }
  });

  function build(root, world) {
    var iso = st.iso, ls = leadsFor(world, iso), a = answer(world, iso), act = world.countries[iso] || {};
    var stories = world.stories.filter(function (s) { return (s.countries || []).indexOf(iso) >= 0; });

    root.appendChild(el('header', { class: 'cty-h' }, [
      el('button', { class: 'btn', text: '← World map', onclick: function () { global.APP.go('desk', { focus: iso }); } }),
      el('h1', { text: name(iso) }),
      el('span', { class: 'cty-act', text: !world.scannedAt ? '' : (act.n24 || 0) + ' stor' + (act.n24 === 1 ? 'y' : 'ies') + ' in 24 hours' +
        (act.ratio !== undefined ? ', ' + act.ratio.toFixed(1) + '× a normal day' : '') + ' · ' + scanned(world) }),
      picker(world, iso)
    ]));
    root.appendChild(el('div', { class: 'cty-ans t-' + a.tone }, [el('h2', { text: a.h }), a.p ? el('p', { text: a.p }) : null]));

    var main = el('div', { class: 'cty-m' }), side = el('div', { class: 'cty-s' });
    if (ls.length) main.appendChild(UIx.panel('Ideas from the news', { icon: '🔎', class: 'p-ideas', count: ls.length }, [
      el('div', { class: 'ideas' }, ls.map(function (l) { return idea(l, world, ls); })),
      el('p', { class: 'note small', text: 'Ideas are found by keyword rules, not by a person or AI. They are a starting point for your own research, not advice.' })
    ]));
    main.appendChild(newsPanel(stories, world));
    [marketPanel(world, iso, ls), currencyPanel(world, iso, ls), companyPanel(world, iso), factsPanel(iso)].forEach(function (p) { if (p) side.appendChild(p); });
    root.appendChild(el('div', { class: 'cty-cols' }, [main, side]));
  }

  function scanned(world) {
    if (world.mode === 'snapshot') return 'saved copy from ' + new Date(world.scannedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    var age = global.NEWS.ageMinutes(world);
    return (age > 35 ? 'out of date: last scan ' : 'scanned ') + (age < 1 ? 'just now' : F.ago(world.scannedAt) + ' ago');
  }

  function picker(world, iso) {
    var rank = {};
    world.stories.forEach(function (s) { (s.countries || []).forEach(function (c) { rank[c] = (rank[c] || 0) + 1; }); });
    var all = Object.keys(U.COUNTRIES).sort(function (a, b) { return name(a) < name(b) ? -1 : 1; });
    var sel = el('select', { class: 'cty-pick', 'aria-label': 'Go to another country', onchange: function () { global.APP.go('country', { c: sel.value }); } });
    [['With ideas', all.filter(function (c) { return world.leads.some(function (l) { return l.c === c; }); })],
      ['In the news', all.filter(function (c) { return rank[c]; })], ['All countries', all]].forEach(function (g) {
      if (g[1].length) sel.appendChild(el('optgroup', { label: g[0] }, g[1].map(function (c) { return el('option', { value: c, text: name(c) + (g[0] === 'In the news' ? ' (' + rank[c] + ')' : '') }); })));
    });
    sel.value = iso;
    return sel;
  }

  /* ---------- one idea ---------- */
  function idea(l, world, ls) {
    var open = st.open[l.id] !== undefined ? st.open[l.id] : (live(l) && l === ls[0]);
    var box = el('article', { class: 'idea v-' + l.verdict + (open ? ' open' : '') });
    /* the check that decided the verdict, in plain words */
    var decides = { late: ['fresh', 'early'], early: ['happened', 'confirmed'], against: ['early'], weak: ['history'] }[l.verdict] || [];
    var why = l.checks.filter(function (c) { return c.state === 'fail' && decides.indexOf(c.k) >= 0; }).map(function (c) { return c.text; })[0];
    var btn = el('button', { class: 'idea-h', 'aria-expanded': String(open), onclick: function () {
      var o = box.classList.toggle('open'); st.open[l.id] = o; btn.setAttribute('aria-expanded', String(o));
    } }, [
      el('span', { class: 'idea-t' }, [el('b', { text: title(l) + (l.c !== st.iso ? ' (' + name(l.c) + ')' : '') }), el('small', { text: why || VERDICT[l.verdict].d })]),
      badge(l), el('i', { class: 'st-caret', text: '▾' })
    ]);
    box.appendChild(btn);
    var stories = l.stories.map(function (id) { return world.stories.filter(function (s) { return s.id === id; })[0]; }).filter(Boolean);
    box.appendChild(el('div', { class: 'idea-b' }, [
      el('p', { class: 'idea-why', text: l.why }),
      el('div', { class: 'idea-mv' }, [moves(l, 1), moves(l, -1)]),
      el('h4', { text: 'The six checks' }),
      el('ul', { class: 'checks' }, l.checks.map(function (c) {
        return el('li', { class: 'c-' + c.state }, [el('i', { text: MARK[c.state][0], role: 'img', 'aria-label': MARK[c.state][1] }), el('span', { text: c.text })]);
      })),
      el('h4', { text: 'What would prove this wrong' }),
      el('ul', { class: 'wrongs' }, l.wrong.map(function (w) { return el('li', { text: w }); })),
      stories.length ? el('h4', { text: stories.length === 1 ? 'The story behind it' : 'The stories behind it' }) : null,
      stories.length ? el('div', { class: 'wire compact' }, stories.map(function (s) { return global.DESK.storyRow(s, world); })) : null
    ]));
    return box;
  }
  function moves(l, dir) {
    var ms = l.moves.filter(function (m) { return m.dir === dir; });
    if (!ms.length) return null;
    return el('div', { class: 'mvs ' + (dir > 0 ? 'up' : 'down') }, [
      el('h4', { text: dir > 0 ? '▲ Tends to rise' : '▼ Tends to fall' }),
      el('ul', {}, ms.map(function (m) {
        var n = m.kind === 'currency' ? currencyName(m.code) : m.kind === 'fund' && m.n === 'Share market fund' ? name(l.c) + ' share market' : company(m);
        var how = m.kind === 'currency' ? (m.t ? 'US fund ' + m.t : 'no simple fund') : m.asx ? 'US fund ' + m.t + ', ASX fund ' + m.asx.replace('.AX', '') : m.kind === 'fund' ? 'US fund ' + m.t : m.t;
        return el('li', {}, [el('b', { text: n }), el('span', { text: how }), m.since ? el('em', { class: MK.tone(m.since.change), text: MK.pct(m.since.change) + ' since the news', title: 'Up to the close on ' + MK.day(m.since.to) }) : null]);
      }))
    ]);
  }
  function currencyName(code) { var w = global.APP.world.fx; return w && w.currencies[code] ? w.currencies[code].n : code; }

  /* ---------- news ---------- */
  function newsPanel(stories, world) {
    var n = st.all ? stories.length : 12;
    return UIx.panel('Latest news', { icon: '📰', class: 'p-ctynews', count: stories.length }, [
      stories.length ? el('div', { class: 'wire compact' }, stories.slice(0, n).map(function (s) { return global.DESK.storyRow(s, world); }))
        : UIx.empty(world.scannedAt ? 'No finance news in the last 7 days' : 'No news to show', world.scannedAt ? 'Countries without a local feed only appear when an international outlet writes about them.' : world.error || ''),
      stories.length > n ? el('button', { class: 'btn more', text: 'Show all ' + stories.length, onclick: function () { st.all = true; L.$('.cty')._render(); } }) : null
    ]);
  }

  /* ---------- currency ---------- */
  function pct(x) { return (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x * 100).toFixed(1) + '%'; }
  function currencyPanel(world, iso, ls) {
    if (!world.fx) return world.scannedAt ? UIx.panel('Currency', { icon: '💱' }, [UIx.empty('No exchange rates right now', 'The European Central Bank did not answer the last scan.')]) : null;
    var code = world.fx.byCountry[iso], c = code && world.fx.currencies[code];
    if (!c) return UIx.panel('Currency', { icon: '💱' }, [UIx.empty('No free daily rate for this currency', 'The European Central Bank publishes about 30 currencies, and this is not one of them.')]);
    var lead = ls.filter(function (l) { return l.moves.some(function (m) { return m.code === code; }); })[0];
    return UIx.panel(c.n, { icon: '💱', class: 'p-fx' }, [
      el('div', { class: 'grid3' }, [
        UIx.stat('Past week', pct(c.week)), UIx.stat('Past month', pct(c.month)), UIx.stat('Usual day', '±' + (c.typical * 100).toFixed(1) + '%')
      ]),
      chart({ n: c.n, v: c.points, dates: world.fx.dates, since: lead && lead.first, fmt: rate, at: function (d) { return Date.parse(d + 'T13:15:00Z'); } }),
      c.pegged ? el('p', { class: 'note small', text: 'This currency is deliberately held close to ' + c.pegged + ', so it hardly reacts to news.' }) : null,
      el('p', { class: 'note small', text: 'What one unit is worth in ' + (c.vs === 'euro' ? 'euros' : 'US dollars') + '. Set once each working day by the European Central Bank, last on ' + nice(world.fx.date) + '. Not a live price.' })
    ]);
  }
  function nice(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString([], { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function rate(v) { return v >= 100 ? v.toFixed(1) : v >= 0.1 ? v.toFixed(3) : v.toPrecision(3); }

  /* one line over time, with the day the news broke marked */
  function chart(o) {
    var dates = o.dates, since = o.since, rate = o.fmt;
    var host = el('div', { class: 'fxc' }), NS = 'http://www.w3.org/2000/svg', H = 132, T = 18, B = 18, R = 20 + rate(o.v[o.v.length - 1]).length * 6.6;
    function s(tag, at, text) { var n = document.createElementNS(NS, tag); Object.keys(at).forEach(function (k) { n.setAttribute(k, at[k]); }); if (text !== undefined) n.textContent = text; return n; }
    function draw() {
      var W = host.clientWidth; if (!W || W === host._w) return; host._w = W; L.clear(host);
      var p = o.v, n = p.length, lo = Math.min.apply(null, p), hi = Math.max.apply(null, p), pad = (hi - lo) * 0.08 || hi * 0.01; lo -= pad; hi += pad;
      var x = function (i) { return 4 + i / (n - 1) * (W - R - 4); }, y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
      var svg = s('svg', { width: W, height: H, role: 'img', 'aria-label': o.n + ' from ' + rate(p[0]) + ' on ' + nice(dates[0]) + ' to ' + rate(p[n - 1]) + ' on ' + nice(dates[n - 1]) });
      svg.appendChild(s('line', { x1: 4, x2: W - R, y1: H - B, y2: H - B, class: 'fx-base' }));
      svg.appendChild(s('text', { x: 4, y: H - 4, class: 'fx-l' }, nice(dates[0])));
      svg.appendChild(s('text', { x: W - R, y: H - 4, class: 'fx-l', 'text-anchor': 'end' }, nice(dates[n - 1])));
      if (since) {
        var i = 0; while (i < n - 1 && o.at(dates[i + 1]) < since) i++;
        svg.appendChild(s('line', { x1: x(i), x2: x(i), y1: T - 4, y2: H - B, class: 'fx-news' }));
        svg.appendChild(s('text', { x: x(i) - 4, y: 11, class: 'fx-l', 'text-anchor': 'end' }, 'news broke'));
      }
      svg.appendChild(s('path', { d: p.map(function (v, k) { return (k ? 'L' : 'M') + x(k).toFixed(1) + ' ' + y(v).toFixed(1); }).join(''), class: 'fx-line' }));
      svg.appendChild(s('circle', { cx: x(n - 1), cy: y(p[n - 1]), r: 4, class: 'fx-dot' }));
      svg.appendChild(s('text', { x: x(n - 1) + 8, y: y(p[n - 1]) + 4, class: 'fx-v' }, rate(p[n - 1])));
      var hair = s('line', { y1: T, y2: H - B, class: 'fx-hair', visibility: 'hidden' }), tip = el('div', { class: 'fx-tip', hidden: 'hidden' });
      svg.appendChild(hair); host.appendChild(svg); host.appendChild(tip);
      svg.addEventListener('pointermove', function (e) {
        var k = L.M.clamp(Math.round((e.clientX - svg.getBoundingClientRect().left - 4) / (W - R - 4) * (n - 1)), 0, n - 1);
        hair.setAttribute('x1', x(k)); hair.setAttribute('x2', x(k)); hair.setAttribute('visibility', 'visible');
        tip.hidden = false; tip.textContent = nice(dates[k]) + '  ' + rate(p[k]); tip.style.left = L.M.clamp(x(k) - 45, 0, W - 95) + 'px';
      });
      svg.addEventListener('pointerleave', function () { hair.setAttribute('visibility', 'hidden'); tip.hidden = true; });
    }
    setTimeout(draw, 0);
    if (global.ResizeObserver) new ResizeObserver(draw).observe(host);
    return host;
  }

  /* ---------- reference ---------- */
  function marketPanel(world, iso, ls) {
    var f = world.funds[iso];
    if (!world.scannedAt) return null;
    if (!f) return UIx.panel('Share market', { icon: '📊' }, [UIx.empty('No simple fund for this country', 'Its share market is hard to reach from an ordinary broker.')]);
    var q = MK.quote(f.us), names = el('div', { class: 'kv' }, [el('b', { text: 'Fund that follows it:' }), el('span', { text: f.us + ' (US)' + (f.asx ? ', ' + f.asx.replace('.AX', '') + ' (ASX)' : '') })]);
    if (!q) return UIx.panel('Share market', { icon: '📊' }, [names, el('p', { class: 'note small', text: world.priceStatus.on && world.priceStatus.count ? 'This price has not been collected yet. The free plan fetches a few each day, busiest countries first.' : MK.note() })]);
    var lead = ls.filter(function (l) { return l.moves.some(function (m) { return m.t === f.us; }); })[0], host = el('div', { class: 'fxc' });
    MK.series(f.us).then(function (h) {
      if (!h || !host.parentNode) return;
      var k = Math.max(0, h.v.length - 64), scale = q.last / h.v[h.v.length - 1];       /* past dividends taken out, so the end matches the real price */
      host.replaceWith(chart({ n: f.us, v: h.v.slice(k).map(function (x) { return x * scale; }), dates: h.dates.slice(k), since: lead && lead.first,
        fmt: function (x) { return x.toFixed(2); }, at: function (d) { return Date.parse(d + 'T20:30:00Z'); } }));
    });
    return UIx.panel('Share market', { icon: '📊', class: 'p-fx p-mkt' }, [
      el('div', { class: 'mkt-q' }, [el('b', { text: MK.money(q) }), el('span', { text: f.us + ' at the close on ' + MK.day(q.date) })]),
      el('div', { class: 'grid3' }, [UIx.stat('Last day', MK.pct(q.day)), UIx.stat('Past week', MK.pct(q.week)), UIx.stat('Past month', MK.pct(q.month))]),
      host, names, el('p', { class: 'note small', text: MK.note() })
    ]);
  }
  function companyPanel(world, iso) {
    var from = L.clock() - 7 * 86400e3, ls = U.allLeaders().filter(function (l) { return l.c === iso; }), seen = {};
    ls = ls.filter(function (l) { if (seen[l.t]) return false; seen[l.t] = 1; return true; }).map(function (l) {
      return { l: l, q: MK.quote(l.t), n: world.stories.filter(function (s) { return s.t > from && (s.tickers || []).indexOf(l.t) >= 0; }).length };
    }).sort(function (a, b) { return b.n - a.n; });
    if (!ls.length) return null;
    var priced = ls.some(function (x) { return x.q; });
    return UIx.panel('Big companies here', { icon: '🏢' }, [UIx.table([{ t: 'Company' }].concat(priced ? [{ t: 'Close', align: 'r' }, { t: 'Week', align: 'r' }] : [], [{ t: 'Stories, 7 days', align: 'r' }]), ls.slice(0, 10).map(function (x) {
      var q = x.q;
      return [{ node: el('span', {}, [x.l.n + ' ', el('small', { class: 'dimt', text: x.l.t })]) }].concat(
        priced ? [{ t: q ? MK.money(q) : '—', align: 'r', title: q ? MK.day(q.date) : 'No price saved' }, { t: q ? MK.pct(q.week) : '—', align: 'r', class: q ? MK.tone(q.week) : '' }] : [], [{ t: String(x.n), align: 'r' }]);
    }))]);
  }
  function factsPanel(iso) {
    var m = U.COUNTRIES[iso], ch = U.CHOKEPOINTS.filter(function (c) { return c.at.indexOf(iso) >= 0; });
    if (!(m.ex || []).length && !ch.length) return null;
    return UIx.panel('What it is known for', { icon: '🌐' }, [
      (m.ex || []).length ? el('div', { class: 'kv' }, [el('b', { text: 'Matters for:' }), el('span', { text: m.ex.join(', ') })]) : null,
      ch.length ? el('div', { class: 'kv' }, [el('b', { text: 'Shipping routes:' }), el('span', { text: ch.map(function (c) { return c.n; }).join(', ') })]) : null
    ]);
  }

  global.COUNTRY = { leadsFor: leadsFor, answer: answer, title: title, badge: badge, live: live, name: name };
  UIx.register('country', { mount: mount });
})(window);
