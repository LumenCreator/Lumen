/* One scan: read every feed, keep what belongs, merge repeats of the same story, and fold the
 * result into what earlier scans saved. Storage is passed in, so the same code runs as a Netlify
 * scheduled function, in the local server and in the tests. */
import { createHash } from 'node:crypto';
import { SOURCES } from './sources.mjs';
import { FX_URL, parseEcb, fxSummary, CURRENCY } from './fx.mjs';
import { leads, logIdeas, FUNDS } from './leads.mjs';
import { refreshPrices, wanted, quotes } from './prices.mjs';
import { COMPANIES } from './gazetteer.mjs';
import { classify, findCountries, RISING, FALLING } from './classify.mjs';

const HOUR = 3600e3, DAY = 24 * HOUR;
export const SCAN_MINUTES = 15;
const KEEP_DAYS = 30, MAX_STORIES = 6000, MERGE_WINDOW = 48 * HOUR;
/* A country needs a few days of our own history before "more than usual" means anything. */
export const BASELINE_DAYS = 3;

/* ---------- parsing ---------- */
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', eacute: 'é', pound: '£', euro: '€' };
function decode(s) {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
    if (e[0] !== '#') return NAMED[e.toLowerCase()] ?? m;
    const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
}
function clean(s) {
  const raw = String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  /* decode, strip tags, then decode once more: some feeds escape their HTML twice */
  return decode(decode(raw).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}
function tag(xml, name) {
  const m = xml.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i'));
  return m ? m[1] : '';
}
function safeUrl(s) {
  try {
    const u = new URL(clean(s));
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|at_|smid|ref$|cmp$)/i.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch { return null; }
}
export function parseFeed(xml, now) {
  const items = [];
  for (const m of String(xml).matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const title = clean(tag(m[0], 'title')), url = safeUrl(tag(m[0], 'link')) || safeUrl(tag(m[0], 'guid'));
    if (!title || !url) continue;
    const when = Date.parse(clean(tag(m[0], 'pubDate') || tag(m[0], 'dc:date')));
    /* a feed with no date, or one in the future, is timed from when we first saw it */
    const dated = Number.isFinite(when) && when <= now + 5 * 60e3;
    let summary = clean(tag(m[0], 'description'));
    if (summary.length > 240) summary = summary.slice(0, 237).replace(/\s\S*$/, '') + '…';
    items.push({ title, url, t: dated ? when : now, dated, summary: summary === title ? '' : summary });
  }
  return items;
}

/* Wire-service labels say how a story was filed, not what it is about. */
function tidy(item, source) {
  let title = item.title.replace(/^\((?:URGENT|LEAD|\d\w\w LD|News Focus|Yonhap[^)]*|EDITORIAL[^)]*)\)\s*/i, '').replace(/^(?:Watch|Video|Live|Update \d+)\s*[:|]\s*/i, '');
  let home;
  if (source.prefix) {
    const m = title.match(/^([A-Z][\p{L} .'-]{2,30}):\s+(.+)$/u);
    const c = m && findCountries(m[1]);
    if (m && (c.length || m[1] === 'Africa')) { title = m[2]; home = c[0]; }
  }
  return { ...item, title, home };
}

/* ---------- same-story detection ---------- */
const STOP = new Set('a an and are as at be been but by for from has have he her his how in into is it its more new no not of off on or our over says said say she than that the their them they this to up us was were what when where who why will with after amid about against could may might would can could first day week year years'.split(' '));
function words(title) {
  return new Set(title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’']s\b/g, '')
    .split(/[^a-z0-9]+/).filter((w) => (w.length > 2 || /^\d+$/.test(w)) && !STOP.has(w))
    .map((w) => (w.length > 4 ? w.replace(/(?:ies)$/, 'y').replace(/(?:es|s)$/, '') : w)));
}
function overlap(a, b) {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n >= 3 && (n / (a.size + b.size - n) >= 0.4 || (n >= 4 && n / Math.min(a.size, b.size) >= 0.5));
}
const direction = (h) => (RISING.test(h) ? 1 : 0) - (FALLING.test(h) ? 1 : 0);
/* a, b: { h, src, t, countries } */
export function sameStory(a, b) {
  const gap = Math.abs(a.t - b.t);
  if (gap > MERGE_WINDOW) return false;
  /* "Seoul shares end higher" and "Seoul shares end lower" are nearly the same words and
     opposite stories; and one outlet's daily market report is a new story each day */
  if (direction(a.h) * direction(b.h) < 0) return false;
  if (a.src === b.src && gap > 12 * HOUR) return false;
  if (a.countries.length && b.countries.length && !a.countries.some((c) => b.countries.includes(c))) return false;
  return overlap(a.w || words(a.h), b.w || words(b.h));
}

const id = (s) => createHash('sha1').update(s).digest('hex').slice(0, 14);

/* ---------- fetch ---------- */
async function fetchFeed(source, fetchImpl, timeout, now) {
  const started = Date.now(), out = { id: source.id, outlet: source.outlet, ok: false, items: 0, kept: 0 };
  try {
    const get = () => fetchImpl(source.url, {
      signal: AbortSignal.timeout(timeout), redirect: 'follow',
      headers: { 'user-agent': 'LumenNewsScan/1.0', accept: 'application/rss+xml, application/xml, text/xml, */*;q=0.5' }
    });
    /* one more try when the connection dropped; never for a timeout or a refusal */
    const res = await get().catch((e) => { if (e.name === 'TimeoutError') throw e; return get(); });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    out.list = parseFeed(await res.text(), now);
    if (!out.list.length) throw new Error('feed was empty or unreadable');
    out.ok = true;
    out.items = out.list.length;
  } catch (e) {
    out.error = e.name === 'TimeoutError' ? 'timed out' : String((e.cause && e.cause.code) || e.message).slice(0, 120);
  }
  out.ms = Date.now() - started;
  return out;
}

/* Exchange rates change once a day, so asking every few hours is plenty. When the bank does not
   answer, the last good rates stay, with their own date on them. */
async function refreshFx(old, fetchImpl, timeout, now) {
  if (old && now - old.fetchedAt < 3 * HOUR) return old;
  try {
    const res = await fetchImpl(FX_URL, { signal: AbortSignal.timeout(timeout), headers: { 'user-agent': 'LumenNewsScan/1.0' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return { ...parseEcb(await res.text()), fetchedAt: now };
  } catch (e) {
    console.warn('exchange rates not updated:', e.message);
    return old || null;
  }
}

/* ---------- merge ---------- */
export function mergeItems(stories, incoming, now) {
  const byUrl = new Map(), recent = [];
  for (const s of stories) {
    for (const o of s.outlets) byUrl.set(o.url, s);
    if (s.updated > now - MERGE_WINDOW) recent.push(s);
  }
  let added = 0;
  /* compare with every headline already merged into a story, not only the first */
  const wcache = new Map();
  const wordsOf = (h) => wcache.get(h) || (wcache.set(h, words(h)), wcache.get(h));
  for (const { item, source } of incoming.sort((a, b) => a.item.t - b.item.t)) {
    if (item.t < now - KEEP_DAYS * DAY || byUrl.has(item.url)) continue;
    const c = classify(item.title, item.summary, source.home || !item.home ? source : { ...source, home: item.home });
    if (!c) continue;
    source.kept++;
    const me = { h: item.title, src: source.outlet, t: item.t, countries: c.countries, w: wordsOf(item.title) }, outlet = { src: source.outlet, url: item.url, t: item.t, h: item.title };
    const s0 = recent.find((r) => r.outlets.some((o) => sameStory(me, { ...o, countries: r.countries, w: wordsOf(o.h) })));
    if (s0) {
      const s = s0;
      s.outlets.push(outlet);
      s.updated = Math.max(s.updated, item.t);
      if (!s.summary) s.summary = item.summary;
      for (const k of ['countries', 'sectors', 'tickers']) for (const v of c[k]) if (!s[k].includes(v) && s[k].length < 6) s[k].push(v);
      if (!s.choke) s.choke = c.choke;
      s.base = Math.max(s.base, c.imp);
      s.imp = impact(s);
      byUrl.set(item.url, s);
      continue;
    }
    const s = {
      id: id(item.url), h: item.title, summary: item.summary, src: source.outlet, url: item.url,
      t: item.t, dated: item.dated, seen: now, updated: item.t, outlets: [outlet],
      k: c.k, countries: c.countries, sectors: c.sectors, tickers: c.tickers, f: c.f, choke: c.choke, base: c.imp, imp: c.imp
    };
    stories.push(s);
    recent.push(s);
    byUrl.set(item.url, s);
    added++;
  }
  return added;
}
export function outletCount(s) { return new Set(s.outlets.map((o) => o.src)).size; }
function impact(s) {
  const n = outletCount(s);
  return Math.min(n >= 2 ? 5 : 4, s.base + (n >= 2 ? 1 : 0) + (n >= 4 ? 1 : 0));
}

/* ---------- what is unusual ----------
   Raw counts always put the US and China on top. Comparing each country with its own daily
   average answers the better question: who is suddenly in the news? */
export function countryActivity(stories, startedAt, now) {
  const days = Math.min(KEEP_DAYS, (now - startedAt) / DAY - 1);   /* full days before the last 24h */
  const out = {};
  for (const s of stories) {
    for (const c of s.countries) {
      const e = out[c] || (out[c] = { n24: 0, before: 0 });
      if (s.t > now - DAY) e.n24++;
      else if (s.t > startedAt) e.before++;
    }
  }
  for (const e of Object.values(out)) {
    if (days >= BASELINE_DAYS) {
      e.avg = +(e.before / days).toFixed(2);
      e.ratio = +((e.n24 + 1) / (e.avg + 1)).toFixed(2);           /* +1 so 0 → 2 stories isn't "infinite" */
      e.unusual = e.n24 >= 4 && e.ratio >= 2;
    }
    delete e.before;
  }
  return out;
}

/* ---------- the scan ---------- */
export async function runScan(store, opts = {}) {
  const now = opts.now || Date.now(), fetchImpl = opts.fetch || fetch;
  const results = await Promise.all((opts.sources || SOURCES).map(async (s) => ({ s, r: await fetchFeed(s, fetchImpl, opts.timeout || 8000, now) })));
  if (!results.some((x) => x.r.ok)) {
    /* Never let a failed scan look like a fresh one: leave the saved time where it was. */
    throw new Error('Every feed failed. First error: ' + results[0].r.error);
  }

  const { data, etag } = await store.read();
  const fx = await refreshFx(data && data.fx, fetchImpl, opts.timeout || 8000, now);
  const state = data || { startedAt: now, stories: [] };
  const incoming = [];
  for (const { s, r } of results) {
    const source = Object.assign({ kept: 0 }, s);
    r.source = source;
    for (const item of r.list || []) incoming.push({ item: tidy(item, s), source });
    delete r.list;
  }
  const added = mergeItems(state.stories, incoming, now);

  state.stories = state.stories.filter((s) => s.t > now - KEEP_DAYS * DAY).sort((a, b) => b.t - a.t).slice(0, MAX_STORIES);
  state.scannedAt = now;
  state.fx = fx;
  state.ideas = logIdeas(state.ideas || [], leads(state.stories, fx, now), now);
  state.added = added;
  state.sources = results.map(({ r }) => { const { source, ...rest } = r; rest.kept = source.kept; return rest; });
  const saved = await store.write(state, etag);
  return { saved, added, total: state.stories.length, ok: state.sources.filter((x) => x.ok).length, of: state.sources.length, failed: state.sources.filter((x) => !x.ok).map((x) => x.id + ': ' + x.error) };
}

/* Closing prices, kept apart from the news so neither scan can undo the other. */
export async function scanPrices(newsStore, priceStore, opts) {
  const now = opts.now || Date.now(), { data: news } = await newsStore.read(), { data, etag } = await priceStore.read();
  if (!news) return { asked: 0, got: 0, error: null };
  const want = wanted(leads(news.stories, news.fx, now, { prices: data }), news.ideas || [], FUNDS,
    countryActivity(news.stories, news.startedAt, now), Object.keys(COMPANIES), now);
  const { state, asked, got } = await refreshPrices(data, want, { ...opts, now });
  if (asked || state.error || !data) await priceStore.write(state, etag);
  return { asked, got, error: state.error };
}

/* What the page asks for. `prices` is null unless whoever is asking may see them. */
export function view(state, days, now = Date.now(), { prices = null, why = 'nokey', locked = false } = {}) {
  if (!state) return null;
  const q = prices ? quotes(prices) : {};
  return {
    startedAt: state.startedAt, scannedAt: state.scannedAt, everyMinutes: SCAN_MINUTES,
    baselineDays: BASELINE_DAYS, days, sources: state.sources,
    countries: countryActivity(state.stories, state.startedAt, now),
    leads: leads(state.stories, state.fx, now, { prices, log: state.ideas || [] }), funds: FUNDS,
    prices: q, locked,
    priceStatus: prices ? { on: true, count: Object.keys(q).length, updatedAt: prices.updatedAt || null, limit: prices.limit, used: prices.used, error: prices.error || null } : { on: !why, why: why || null, count: 0 },
    fx: state.fx ? { date: state.fx.dates.at(-1), dates: state.fx.dates, byCountry: CURRENCY, currencies: fxSummary(state.fx) } : null,
    stories: state.stories.filter((s) => s.t > now - days * DAY).map(({ base, seen, ...s }) => s)
  };
}
