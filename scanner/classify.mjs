/* Decide what a headline is about: which countries, which topic, which industries and companies,
 * and whether it belongs here at all.
 *
 * This is rule-based. It reads words, not meaning, so it is deliberately conservative: when a
 * headline does not clearly say something, the field is left empty rather than guessed. The
 * direction of a factor (rates up or down) is only set when the words state it. */
import { COUNTRIES, COMPANIES, NOT_A_COUNTRY } from './gazetteer.mjs';

const B = '(?<![\\p{L}\\p{N}])', E = '(?![\\p{L}\\p{N}])';
const strip = new RegExp(B + '(?:' + NOT_A_COUNTRY.join('|') + ')' + E, 'gu');

/* One combined pattern, longest name first, so "South Sudan" is never read as "Sudan" and
 * "Guinea-Bissau" never as "Guinea". */
const countryAlts = Object.entries(COUNTRIES)
  .flatMap(([iso, s]) => splitAlts(s).map((a) => ({ iso, a })))
  .sort((x, y) => plain(y.a).length - plain(x.a).length);
const countryRe = new RegExp(B + '(?:' + countryAlts.map((x, i) => `(?<c${i}>${x.a})`).join('|') + ')(?:[’\']s)?' + E, 'gu');

const companyRes = Object.entries(COMPANIES).map(([t, s]) => [t, new RegExp(B + '(?:' + s + ')' + '(?:[’\']s)?' + E, 'u')]);

function plain(a) { return a.replace(/\(\?[:=!][^)]*\)\??|[\\?+*]/g, ''); }
/* split on | but not inside parentheses */
function splitAlts(s) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === '|' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}

export { UP as RISING, DOWN as FALLING };
export function findCountries(text) {
  const out = [];
  for (const m of String(text || '').replace(strip, ' ').matchAll(countryRe)) {
    const key = Object.keys(m.groups).find((k) => m.groups[k] !== undefined);
    const iso = countryAlts[+key.slice(1)].iso;
    if (!out.includes(iso)) out.push(iso);
  }
  return out;
}

export function findCompanies(text) {
  return companyRes.filter(([, re]) => re.test(text)).map(([t]) => t);
}

const rx = (s) => new RegExp('\\b(?:' + s + ')\\b', 'i');

/* Topics, most specific first. `strong` in a headline is enough on its own; `weak` words only
 * count as support. */
const TOPICS = [
  { k: 'conflict', strong: rx('war|wars|airstrikes?|air strikes?|missiles?|drone (?:attack|strike)s?|invasion|invades?|ceasefire|cease-fire|truce|troops|shelling|bombard\\w*|bombing|blockade|naval|warships?|military (?:action|operation|strikes?|drills?|exercises?|base|buildup)|coup|insurgents?|militants?|nuclear (?:weapons?|program(?:me)?|talks|deal|test)|satellites? to monitor'), weak: rx('attack(?:s|ed)?|defen[cs]e|army|navy|rebels?|soldiers|weapons|conflict|peace') },
  { k: 'climate', strong: rx('earthquakes?|quake|tsunami|cyclones?|hurricanes?|typhoons?|floods?|flooding|bushfires?|wildfires?|droughts?|heatwaves?|heat wave|landslides?|volcan\\w+|eruption|tornado(?:es)?|storm surge|severe storms?'), weak: rx('storms?|evacuat\\w+|disaster|climate|el ni[nñ]o') },
  { k: 'monetary', strong: rx('interest rates?|rate (?:cut|cuts|hike|hikes|rise|rises|decision|path)|cash rate|central bank|monetary policy|inflation|deflation|consumer prices|CPI|bond yields?|treasury yields?|Federal Reserve|the Fed|ECB|RBA|BOJ|Bank of (?:Japan|England|Korea|Canada)|money supply|quantitative'), weak: rx('yields?|policymakers?|hawkish|dovish') },
  { k: 'sovereign', strong: rx('IMF|World Bank|debt (?:crisis|restructuring|default|relief|deal)|sovereign debt|defaults? on|bailout|credit rating|rating (?:cut|downgrade|upgrade)|downgrad\\w+|austerity|currency (?:crisis|plunge\\w*|slid\\w*|devaluation|intervention)|devalu\\w+|capital controls|foreign reserves|bond (?:sale|auction|issue)|budget deficit|national debt|public debt'), weak: rx('debt|bonds?|budget|deficit|currency|peso|lira|naira|rupee|rupiah|baht|ringgit') },
  { k: 'trade', strong: rx('tariffs?|trade (?:war|deal|talks|pact|agreement|deficit|surplus|dispute|tensions?|truce|row)|export (?:controls?|ban|bans|curbs?|restrictions?)|import (?:ban|bans|duty|duties|tax)|anti-dumping|sanctions?|sanctioned|embargo|free trade|WTO|customs dut\\w+|exports|imports|exporters?|Mercosur'), weak: rx('trade|export|import|shipments?') },
  { k: 'energy', strong: rx('crude|oil (?:prices?|output|production|exports?|supply|field|fields|giant|major|majors|market|demand|sands|tankers?|rig|rigs|refiner\\w+|deal|drilling|sector|industry|minister)|OPEC\\+?|natural gas|LNG|gas (?:prices?|field|fields|pipeline|supply|exports?|deal|project)|petrol prices?|fuel (?:prices?|subsid\\w+|shortages?|crisis)|refiner(?:y|ies)|pipelines?|power (?:grid|cuts?|prices?|plants?|outages?)|blackouts?|electricity (?:prices?|bills?|grid)|coal|nuclear (?:power|plants?|reactors?|energy)|uranium|solar (?:power|panels?|farm)|wind (?:farm|farms|power)|renewables?|barrels?'), weak: rx('oil|gas|energy|electricity|petrol|diesel|power') },
  { k: 'supplychain', strong: rx('chipmakers?|semiconductors?|chip (?:exports?|makers?|shortage|plant|industry|stocks?)|rare earths?|critical minerals?|lithium|cobalt|nickel|copper|graphite|supply chains?|shortages?|container (?:rates?|ships?|shipping)|shipping (?:rates?|lanes?|costs?|routes?|line|giant)|freight|ports? (?:strike|congestion|workers|deal)|Suez Canal|Panama Canal|Strait of \\w+|Red Sea|iron ore|steel(?:makers?)?|aluminium|aluminum'), weak: rx('chips?|minerals?|mines?|mining|factory|factories|manufactur\\w+|ports?|shipping|cargo') },
  { k: 'flows', strong: rx('stock ?markets?|stocks|shares (?:rise|fall|jump|drop|surge|slump|plunge|slide|climb|hit|soar|tumble|gain|sink|end|open|close|trade)\\w*|share price|Wall Street|IPOs?|listing|index (?:rises?|falls?|hits?)|sovereign (?:wealth )?fund|wealth fund|hedge funds?|foreign (?:investors?|investment)|gold (?:prices?|hits|falls|rises|rally|reserves?)|bitcoin|crypto\\w*|stablecoins?|markets? (?:rally|rout|sell-?off|crash)|investors?|bull market|bear market|FTSE|Nasdaq|Dow|S&P 500|Nikkei (?:225|index|average|rises|falls|hits|jumps|drops|closes)|Hang Seng|KOSPI|ASX'), weak: rx('markets?|investments?|invest(?:s|ed|ing)?|funds?|equity') },
  { k: 'policy', strong: rx('budget|stimulus|subsid\\w+|tax (?:cut|cuts|hike|rise|reform|bill|break|breaks|plan)|taxes|minimum wage|wage (?:rise|deal|growth)|privati[sz]\\w+|nationali[sz]\\w+|regulators?|antitrust|anti-trust|competition (?:watchdog|tribunal|regulator|commission)|economic (?:plan|reform|reforms|policy|package)|housing (?:market|crisis|prices?|supply)|house prices?|home (?:prices?|sales|loans?)|property (?:market|crisis|prices?|developers?|sector)|mortgages?|pensions?|snap election|general strike|strikes? (?:over pay|action)|capital requirements?|infrastructure'), weak: rx('government|minister|law|bill|reform|election|parliament|president|court|plan') },
  { k: 'economy', strong: rx('econom(?:y|ies|ic growth|ic slowdown|ists?)|GDP|recession|growth (?:forecast|outlook|slows|target)|unemployment|jobless|jobs (?:report|data|market|growth)|payrolls|labou?r market|retail sales|consumer (?:confidence|spending|sentiment)|industrial (?:output|production|profits)|PMI|cost of living|household (?:spending|debt|bills)|business confidence|current account|insolvenc\\w+|bankruptc\\w+'), weak: rx('economic|growth|jobs|consumers?|wages?|spending|workers|sales') },
  { k: 'corporate', strong: rx('mergers?|acqui\\w+|takeover|buyout|profits?|earnings|revenues?|quarterly (?:results|loss|sales)|layoffs?|job cuts|cuts? \\d[\\d,]* jobs|lays off|chief executive|CEO|stake|joint venture|shareholders?|dividend|recalls?|fined|lawsuit|billion|trillion|\\d+ ?bn|\\d+ ?bln|[\\d.]+ ?bln-won|startup|valuation|automakers?|carmakers?|airlines?|retailers?|insurers?|lenders?|banks?'), weak: rx('company|companies|firm|firms|deal|million|business|plant|orders?|launch(?:es)?|sues?|brand') }
];

const NOISE = rx('top headlines|year in review|all of africa today|this week in|what we know|korean history|football|soccer|cricket|rugby|tennis|golf|NBA|NFL|NHL|Olympics?|World Cup|Premier League|Champions League|grand slam|marathon|coach|goalkeeper|celebrit\\w+|actor|actress|singer|rapper|movie|film festival|box office hit|TV show|Netflix series|recipe|horoscope|obituary|dies at \\d+|dead at \\d+|quiz|crossword|podcast|in pictures|photo of the day|royal family|king charles|robbery|burglary|stabbing|stabbed|shooting|shot dead|murder(?:ed|s|er)?|rape[sd]?|kidnap\\w*|serial killer|car crash|bus crash|plane crash|drown\\w*|missing (?:girl|boy|woman|man|dog|teen)|zoo|puppy|museum heist|archaeolog\\w+|fossil(?!s? fuel)|dinosaur|christmas (?:tree|jumper|dinner|market)|gift guide|miss universe|eurovision|obesity tips|dating|wedding|restaurant review|book review|travel guide|sponsored|opinion quiz');
/* Personal-interest pieces that business sections run beside real news. */
const SOFT = rx('how (?:to|I|we)|I (?:was|am|quit|lost|bought|spent)|my (?:boss|job|husband|wife|daughter|son)|what (?:is|are) the best|tips (?:for|to)|here\'s how to|should (?:you|I)|meet the|the art of|why I|a guide to');

const SECTORS = {
  energy: rx('oil|crude|OPEC\\+?|refiner(?:y|ies)|LNG|natural gas|petrol|diesel|barrels?|gas (?:prices?|fields?|pipeline|exports?)|coal'),
  defense: rx('defen[cs]e (?:spending|contractor|contractors|firm|industry|budget|deal|stocks?|exports?|ministry)|missiles?|fighter jets?|munitions|warships?|arms (?:deal|sales?|exports?|makers?)|weapons|rearm\\w*|submarines?'),
  semis: rx('chips?|chipmakers?|semiconductors?|foundry|TSMC|Nvidia|SK Hynix|memory chips?'),
  shipping: rx('shipping|freight|container ships?|tankers?|ports?|Suez|Panama Canal|cargo|logistics|Strait of \\w+'),
  banks: rx('banks?|banking|lenders?|mortgages?|loans?|insurers?|insurance|credit'),
  mining: rx('copper|iron ore|lithium|cobalt|nickel|rare earths?|critical minerals?|miners?|mining|gold|steel|aluminium|aluminum|uranium'),
  agri: rx('wheat|grain|rice|corn|soy(?:beans?)?|fertili[sz]ers?|harvest|crops?|farmers?|food prices?|beef|cocoa|coffee|palm oil|dairy|sugar'),
  autos: rx('carmakers?|automakers?|car (?:sales|exports?|makers?|industry|plant)|EVs?|electric (?:vehicles?|cars?)|auto (?:tariffs?|industry|parts)|vehicles?|BYD|Tesla|Toyota|Volkswagen'),
  consumer: rx('retail(?:ers?)?|consumers?|supermarkets?|shoppers?|household spending|luxury|e-commerce|fast fashion'),
  tech: rx('AI|artificial intelligence|software|cloud|tech (?:giant|giants|stocks?|firms?|company|companies|sector)|data cent(?:er|re)s?|OpenAI|Google|Microsoft|Meta|Apple|Amazon'),
  utilities: rx('electricity|power (?:grid|plants?|prices?|cuts?|outages?)|blackouts?|utilit(?:y|ies)|nuclear (?:power|plants?|reactors?|energy)|water (?:supply|company|utility)'),
  crypto: rx('bitcoin|crypto\\w*|stablecoins?|ethereum|blockchain'),
  health: rx('pharma\\w*|drugmakers?|vaccines?|drug (?:prices?|approval|trial)|hospitals?|weight-loss drugs?|biotech|medicines?'),
  battery: rx('batter(?:y|ies)|solar|renewables?|wind (?:farms?|power|turbines?)|energy storage'),
  airlines: rx('airlines?|aviation|airports?|flights?|jet fuel|tourism|tourists?|travel')
};

const CHOKE = [
  ['hormuz', rx('Hormuz')], ['suez', rx('Suez|Red Sea|Bab[ -]el[ -]Mandeb')], ['malacca', rx('Malacca')],
  ['taiwan', rx('Taiwan Strait')], ['bosphorus', rx('Bosphorus|Bosporus|Dardanelles')], ['panama', rx('Panama Canal')], ['gibraltar', rx('Gibraltar')]
];

const UP = rx('rises?|rose|rising|soars?|surges?|jumps?|climbs?|spikes?|hikes?|raises?|higher|record high|accelerat\\w+|gains?|rall(?:y|ies)');
const DOWN = rx('falls?|fell|falling|drops?|plunges?|slides?|slumps?|tumbles?|cuts?|lowers?|lower|eas(?:es|ing)|cools?|slows?|declines?|retreats?');

/* Direction of a macro factor, only when the headline states one and not both. */
function factors(title) {
  const f = {}, up = UP.test(title), down = DOWN.test(title), dir = up && !down ? 1 : down && !up ? -1 : 0;
  if (dir) {
    if (rx('interest rates?|cash rate|rate (?:hikes?|cuts?|rises?)|yields?').test(title)) f.rates = 0.5 * dir;
    if (rx('crude|oil prices?|brent|WTI|petrol prices?').test(title)) f.oil = 0.5 * dir;
    if (rx('inflation|CPI|consumer prices').test(title)) f.inflation = 0.5 * dir;
    if (rx('dollar').test(title)) f.usd = 0.4 * dir;
    if (rx('retail sales|consumer (?:spending|confidence|sentiment)').test(title)) f.consumer = 0.4 * dir;
  }
  return f;
}

const SEVERE = [
  [2, rx('Hormuz|invasion|invades?|declares? war|blockade|nuclear (?:weapon|test|strike)|defaults? on|bank (?:run|collapse)|market crash|emergency rate|state of emergency|martial law')],
  [1, rx('tariffs?|sanctions?|OPEC\\+?|(?:cuts?|raises?|hikes?|holds?|lifts?) (?:interest |cash |key |benchmark )?rates?|rate (?:cut|hike|decision)|export (?:ban|controls?|curbs?)|airstrikes?|air strikes?|missiles?|ceasefire|recession|bailout|IMF|debt crisis|trade (?:war|deal)|earthquake|cyclone|hurricane|typhoon|takeover|merger|\\$?\\d[\\d.,]* ?(?:billion|bn|trillion)|plunges?|surges?|soars?|record (?:high|low)')]
];

/* Set phrases whose words mean something else entirely. Removed before topics are read. */
const IDIOMS = rx('tug[ -]of[ -]war|(?:trade|price|bidding|turf|culture|talent|chip|tariff) wars?|war chest|war room|star wars|West Bank|food banks?|blood banks?|bank holidays?|power struggle|power broker|in power|to power|power[- ]sharing|gold medal|Premier Oil|social security|stock up|taking stock|laughing stock');
const IDIOMS_G = new RegExp(IDIOMS.source, 'gi');

/* Returns null when the item does not belong on a finance wire. */
export function classify(title, summary, source) {
  const body = title + '. ' + (summary || '');
  if (NOISE.test(title) || SOFT.test(title)) return null;

  /* trade and chip "wars" are still trade stories, so those keep the original wording */
  const plainTitle = title.replace(IDIOMS_G, ' '), plainSum = (summary || '').replace(IDIOMS_G, ' ');
  let best = null;
  for (const t of TOPICS) {
    const a = t.k === 'trade' ? title : plainTitle, b = t.k === 'trade' ? summary || '' : plainSum;
    const s = (t.strong.test(a) ? 4 : 0) + (t.weak.test(a) ? 1 : 0) + (t.strong.test(b) ? 1.5 : 0) + (t.weak.test(b) ? 0.5 : 0);
    if (s > 0 && (!best || s > best.s)) best = { k: t.k, s };
  }
  const companies = findCompanies(body);
  if (source.biz) {
    /* a business feed still runs lifestyle and local pieces: ask for some evidence of money */
    if (companies.length && (!best || best.s < 2)) best = { k: 'corporate', s: 2 };
    if (!best || best.s < 2) return null;
  } else if (!best || best.s < 4) {
    return null;                       /* general news must say it in the headline */
  }

  /* The country the headline names first is the one the story is filed under. */
  const inTitle = findCountries(title.replace(/U\.?S\.?\$/g, '$'));
  const inBody = findCountries((summary || '').replace(/U\.?S\.?\$/g, '$')).filter((c) => !inTitle.includes(c));
  let countries = inTitle.length ? inTitle.concat(inBody) : inBody;
  if (!inTitle.length && source.home) countries = [source.home].concat(inBody.filter((c) => c !== source.home));
  countries = countries.slice(0, 5);

  let imp = 1 + (best.s >= 4 ? 1 : 0);
  for (const [n, re] of SEVERE) if (re.test(title)) { imp += n; break; }
  if (source.official) imp = Math.max(1, imp - 1);

  const f = factors(title);
  if (best.k === 'conflict') f.war = 0.6;
  return {
    k: best.k,
    countries,
    sectors: Object.keys(SECTORS).filter((s) => SECTORS[s].test(plainTitle) || (SECTORS[s].test(plainSum) && best.s < 4)).slice(0, 3),
    tickers: companies.slice(0, 6),
    imp: Math.min(4, imp),             /* 5 is reserved for stories several outlets confirm */
    f,
    choke: (CHOKE.find(([, re]) => re.test(body)) || [null])[0]
  };
}
