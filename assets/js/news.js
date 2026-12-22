/* Lumen Terminal — the news connection.
   The server scans the feeds every 15 minutes whether or not anyone is looking; this file only
   collects what it saved. If the server cannot be reached the page says so. It never fills the
   gap with anything else. */
(function (global) {
  'use strict';
  var L = global.Lumen, U = global.UNIVERSE;
  var API = '/api/news';
  var loadedDays = 7;

  function get(url, ms) {
    var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, ms || 45000);
    return fetch(url, { signal: ctrl.signal }).then(function (r) {
      var json = /json/.test(r.headers.get('content-type') || '');
      if (!r.ok || !json) {
        return (json ? r.json() : Promise.resolve({})).then(function (j) {
          var e = new Error(j.error || 'The news scanner did not answer (' + r.status + ').');
          e.locked = !!j.locked;
          throw e;
        });
      }
      return r.json();
    }).finally(function () { clearTimeout(timer); });
  }

  /* Update the world in place: open panels hold a reference to it. */
  function apply(world, data, mode) {
    world.stories = data.stories;
    world.countries = data.countries || {};
    world.sources = data.sources || [];
    world.leads = data.leads || [];
    world.funds = data.funds || {};
    world.fx = data.fx || null;
    world.prices = data.prices || {};
    world.priceStatus = data.priceStatus || {};
    world.locked = false;
    world.scannedAt = data.scannedAt;
    world.startedAt = data.startedAt;
    world.everyMinutes = data.everyMinutes;
    world.baselineDays = data.baselineDays;
    world.mode = mode;
    world.error = null;
    /* A saved copy is read as of when it was taken; "last 24h" of an old copy would be empty. */
    L.clock = mode === 'snapshot' ? function () { return data.scannedAt; } : function () { return Date.now(); };
    return world;
  }

  function load(world, days) {
    if (days) loadedDays = Math.max(loadedDays, days);
    if (global.LUMEN_SNAPSHOT) return Promise.resolve(apply(world, global.LUMEN_SNAPSHOT, 'snapshot'));
    if (location.protocol === 'file:') {
      world.mode = 'offline';
      world.error = 'This page was opened straight from a file, so it has no news scanner behind it.';
      return Promise.resolve(world);
    }
    return get(API + '?days=' + loadedDays).then(function (d) { return apply(world, d, 'live'); })
      .catch(function (e) {
        world.mode = world.scannedAt ? 'live' : 'offline';
        world.locked = !!e.locked;
        world.error = e.name === 'AbortError' ? 'The news scanner took too long to answer.' : e.message;
        return world;
      });
  }

  function ageMinutes(world) { return world.scannedAt ? Math.floor((Date.now() - world.scannedAt) / 60000) : null; }

  /* ---------- search ---------- */
  function terms(q) { return String(q || '').toLowerCase().split(/\s+/).filter(Boolean); }
  function matches(s, ts) {
    if (!ts.length) return true;
    var hay = [s.h, s.summary, s.src, s.k].concat(
      s.sectors || [], s.tickers || [],
      (s.tickers || []).map(function (t) { return (U.findEntity(t) || {}).n; }),
      (s.countries || []).map(function (c) { return (U.COUNTRIES[c] || {}).n; }),
      (s.outlets || []).map(function (o) { return o.h; })).join(' ').toLowerCase();
    return ts.every(function (t) { return hay.indexOf(t) >= 0; });
  }

  /* GDELT's public archive reaches back three months and needs no key, but it limits requests
     and is not always reachable, so it adds to our own 30 days rather than replacing them. */
  function searchGdelt(q) {
    var phrase = q.replace(/["()]/g, '').trim();
    var query = (/\s/.test(phrase) ? '"' + phrase + '"' : phrase) + ' sourcelang:english';
    return get('https://api.gdeltproject.org/api/v2/doc/doc?mode=ArtList&format=json&maxrecords=75&sort=HybridRel&timespan=3months&query=' + encodeURIComponent(query), 20000)
      .then(function (j) {
        var seen = {};
        return (j.articles || []).map(function (a) {
          var m = String(a.seendate || '').match(/(\d{4})(\d\d)(\d\d)T?(\d\d)(\d\d)/);
          if (!m || !/^https?:/.test(a.url || '')) return null;
          var key = String(a.title).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
          if (seen[key]) return null;
          seen[key] = 1;
          var t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
          var text = ' ' + a.title + ' ', named = Object.keys(U.COUNTRIES).filter(function (c) { return text.indexOf(U.COUNTRIES[c].n) >= 0; });
          var home = Object.keys(U.COUNTRIES).filter(function (c) { return U.COUNTRIES[c].n === a.sourcecountry; });
          return { id: 'gd' + L.hash(a.url), h: a.title, src: a.domain, url: a.url, t: t, archive: true, k: 'archive', imp: 1,
            countries: named.length ? named : home, sectors: [], tickers: [], f: {}, outlets: [{ src: a.domain, url: a.url, t: t, h: a.title }] };
        }).filter(Boolean);
      });
  }
  function search(world, q) {
    var ts = terms(q), found = { q: q, own: [], older: [], note: null };
    return load(world, 30).then(function () {
      found.own = world.stories.filter(function (s) { return matches(s, ts); });
      if (world.mode !== 'live') return found;
      return searchGdelt(q).then(function (list) {
        var have = {};
        found.own.forEach(function (s) { s.outlets.forEach(function (o) { have[o.url] = 1; }); });
        found.older = list.filter(function (s) { return !have[s.url]; });
      }).catch(function () {
        found.note = 'The wider three-month archive (GDELT) did not answer, so these are only from this app\u2019s own scans. Try again in a minute.';
      }).then(function () { return found; });
    });
  }

  global.NEWS = { load: load, search: search, matches: matches, terms: terms, ageMinutes: ageMinutes };
})(window);
