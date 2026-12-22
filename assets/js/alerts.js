/* Lumen Terminal — alert rules.
 * Checked against the latest news each time a new scan arrives. A rule that has fired stays
 * quiet for its cooldown. Alerts reach the user only while this tab is open. */
(function (global) {
  'use strict';
  var L = global.Lumen, M = L.M, F = L.F;

  var KEY = 'lumen.alerts.v2';
  var LOGKEY = 'lumen.alertlog.v2';

  var KINDS = {
    news: {
      n: 'Major story', icon: '📡',
      d: 'Fires when a story of the chosen class lands at or above an importance level.',
      defaults: { cls: 'conflict', imp: 4 },
      fields: [
        { k: 'cls', n: 'Class', type: 'pick', opts: ['any', 'conflict', 'energy', 'monetary', 'trade', 'supplychain', 'policy', 'sovereign', 'climate', 'economy', 'corporate', 'flows'] },
        { k: 'imp', n: 'Min importance', type: 'num', min: 1, max: 5, step: 1 }
      ]
    },
    disaster: {
      n: 'Disaster response trigger', icon: '🌊',
      d: 'Fires on a natural-disaster story in a chosen country, and opens the matching response playbook with the companies to research.',
      defaults: { country: 'AU', imp: 3 },
      fields: [
        { k: 'country', n: 'Country', type: 'country' },
        { k: 'imp', n: 'Min importance', type: 'num', min: 1, max: 5, step: 1 }
      ]
    }
  };

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.length) return raw;
    } catch (e) { /* fall through to defaults */ }
    return defaults();
  }
  function defaults() {
    return [
      { id: L.uid('a'), kind: 'news', enabled: true, cooldownH: 6, cls: 'any', imp: 5 },
      { id: L.uid('a'), kind: 'disaster', enabled: true, cooldownH: 24, country: 'AU', imp: 3 }
    ];
  }
  var rules = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(rules)); } catch (e) { /* private mode */ } }

  function loadLog() {
    try { return JSON.parse(localStorage.getItem(LOGKEY)) || []; } catch (e) { return []; }
  }
  var log = loadLog();
  function saveLog() {
    try { localStorage.setItem(LOGKEY, JSON.stringify(log.slice(0, 120))); } catch (e) { /* private mode */ }
  }

  function add(kind) {
    var spec = KINDS[kind];
    if (!spec) return null;
    var r = Object.assign({ id: L.uid('a'), kind: kind, enabled: true, cooldownH: 12, sym: 'SPY' }, spec.defaults);
    rules.push(r); save();
    return r;
  }
  function remove(id) { rules = rules.filter(function (r) { return r.id !== id; }); save(); }
  function update(id, patch) {
    rules.forEach(function (r) { if (r.id === id) Object.assign(r, patch); });
    save();
  }
  function all() { return rules; }
  function history() { return log; }
  function clearLog() { log = []; saveLog(); L.bus.emit('alerts'); }

  /* ---------- evaluation ---------- */
  function evaluate(world, opts) {
    opts = opts || {};
    var fired = [];
    var now = Date.now();

    rules.forEach(function (r) {
      if (!r.enabled) return;
      var cool = (r.cooldownH || 12) * 3600e3;
      if (r.lastFired && now - r.lastFired < cool) return;
      var hit = null;
      try { hit = testRule(r, world); } catch (e) { hit = null; }
      if (!hit) return;
      r.lastFired = now;
      var entry = {
        id: L.uid('f'), ruleId: r.id, kind: r.kind, t: now,
        title: hit.title, body: hit.body, tone: hit.tone || 'warn',
        sym: r.sym || null, action: hit.action || null, data: hit.data || null
      };
      fired.push(entry);
      log.unshift(entry);
    });

    if (fired.length) {
      save(); saveLog();
      L.bus.emit('alerts', fired);
      if (!opts.silent) fired.forEach(notify);
    }
    return fired;
  }

  function testRule(r, world) {
    return testStoryRule(r, world);
  }

  function testStoryRule(r, world) {
    var since = Date.now() - 12 * 3600e3;
    var stories = ((world && world.stories) || []).filter(function (s) { return s.t >= since; });
    if (r.kind === 'news') {
      var m = stories.filter(function (s) {
        return s.imp >= (r.imp || 4) && (r.cls === 'any' || !r.cls || s.k === r.cls);
      });
      if (!m.length) return null;
      return {
        title: m[0].h,
        body: m[0].src + ' · importance ' + m[0].imp + '/5' + (m.length > 1 ? ' · ' + (m.length - 1) + ' more in the last 12h' : ''),
        tone: m[0].imp >= 5 ? 'down' : 'warn',
        action: { view: 'desk' }, data: { storyId: m[0].id }
      };
    }
    /* disaster */
    var country = r.country || 'AU';
    var hit = stories.filter(function (s) {
      return s.imp >= (r.imp || 4) && (s.countries || []).indexOf(country) >= 0 &&
        s.k === 'climate';
    })[0];
    if (!hit) return null;
    var pbId = guessDisaster(hit.h);
    return {
      title: 'Response trigger — ' + ((global.UNIVERSE.COUNTRIES[country] || {}).n || country),
      body: hit.h + ' — opening the ' + pbId + ' response playbook.',
      tone: 'down',
      action: { view: 'flows', tab: 'disaster', playbook: pbId, country: country },
      data: { storyId: hit.id }
    };
  }

  function guessDisaster(text) {
    var t = String(text).toLowerCase();
    if (/\b(?:earth)?quakes?\b|tsunami|seismic|tremor/.test(t)) return 'quake';
    if (/\b(?:bush|wild)?fires?\b|\bblazes?\b/.test(t)) return 'bushfire';
    if (/cyclone|hurricane|typhoon|\bstorms?\b|\bhail/.test(t)) return 'cyclone';
    if (/drought|heat ?wave|water restriction/.test(t)) return 'drought';
    return 'flood';
  }

  /* ---------- browser notifications (opt-in) ---------- */
  var notifyEnabled = false;
  function setNotify(on) {
    if (!on) { notifyEnabled = false; return Promise.resolve(false); }
    if (typeof Notification === 'undefined') return Promise.resolve(false);
    return Notification.requestPermission().then(function (p) {
      notifyEnabled = p === 'granted';
      return notifyEnabled;
    }).catch(function () { return false; });
  }
  function canNotify() { return notifyEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted'; }
  function notify(entry) {
    if (!canNotify()) return;
    try { new Notification('Lumen — ' + entry.title, { body: entry.body, tag: entry.ruleId }); }
    catch (e) { /* some browsers require a service worker; in-app alert still shows */ }
  }

  global.ALERTS = {
    KINDS: KINDS, all: all, add: add, remove: remove, update: update,
    evaluate: evaluate, history: history, clearLog: clearLog,
    setNotify: setNotify, canNotify: canNotify, guessDisaster: guessDisaster,
    reset: function () { rules = defaults(); save(); }
  };
})(window);
