/* The feeds the scan reads every 15 minutes.
 *
 * Every entry was fetched and parsed successfully before being added. Rules for adding one:
 *   biz   the feed is a business/economy feed, so an item is kept unless it is plainly noise.
 *         General news feeds have to earn their place: an item is kept only when its headline
 *         is about something that moves money.
 *   home  country to fall back on when an item names no country, which local outlets often
 *         don't ("Retail sales jump in November"). Only set it for outlets that cover one country.
 *   prefix headlines start with the country ("Nigeria: ..."), which is used and then removed.
 *   outlet groups feeds from one publisher, so BBC Business and BBC World carrying the same
 *         story count as one source, not two.
 *
 * Tried and left out: CNBC refuses automated readers. GDELT allows one request per five seconds
 * per address, and cloud servers share addresses, so a scan that relied on it would often fail. */
export const SOURCES = [
  { id: 'bbc-business', outlet: 'BBC News', biz: true, url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
  { id: 'bbc-world', outlet: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { id: 'bbc-asia', outlet: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/asia/rss.xml' },
  { id: 'bbc-africa', outlet: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml' },
  { id: 'bbc-latam', outlet: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/latin_america/rss.xml' },
  { id: 'bbc-mideast', outlet: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml' },
  { id: 'bbc-europe', outlet: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/europe/rss.xml' },
  { id: 'nyt-business', outlet: 'New York Times', biz: true, home: 'US', url: 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml' },
  { id: 'nyt-world', outlet: 'New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' },
  { id: 'aljazeera', outlet: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
  { id: 'dw-business', outlet: 'DW', biz: true, url: 'https://rss.dw.com/rdf/rss-en-bus' },
  { id: 'dw-world', outlet: 'DW', url: 'https://rss.dw.com/rdf/rss-en-world' },
  { id: 'f24-business', outlet: 'France 24', biz: true, url: 'https://www.france24.com/en/business-tech/rss' },
  { id: 'f24-africa', outlet: 'France 24', url: 'https://www.france24.com/en/africa/rss' },
  { id: 'abc-au', outlet: 'ABC Australia', biz: true, home: 'AU', url: 'https://www.abc.net.au/news/feed/51892/rss.xml' },
  { id: 'nikkei', outlet: 'Nikkei Asia', url: 'https://asia.nikkei.com/rss/feed/nar' },
  { id: 'japantimes', outlet: 'Japan Times', home: 'JP', url: 'https://www.japantimes.co.jp/feed/' },
  { id: 'scmp-business', outlet: 'South China Morning Post', biz: true, url: 'https://www.scmp.com/rss/92/feed' },
  { id: 'scmp-economy', outlet: 'South China Morning Post', biz: true, home: 'CN', url: 'https://www.scmp.com/rss/318421/feed' },
  { id: 'yonhap', outlet: 'Yonhap', biz: true, home: 'KR', url: 'https://en.yna.co.kr/RSS/economy-finance.xml' },
  { id: 'cbc-business', outlet: 'CBC', biz: true, home: 'CA', url: 'https://www.cbc.ca/webfeed/rss/rss-business' },
  { id: 'mercopress', outlet: 'MercoPress', url: 'https://en.mercopress.com/rss/' },
  { id: 'allafrica', outlet: 'allAfrica', biz: true, prefix: true, url: 'https://allafrica.com/tools/headlines/rdf/business/headlines.rdf' },
  { id: 'oilprice', outlet: 'OilPrice.com', biz: true, url: 'https://oilprice.com/rss/main' },
  { id: 'fed', outlet: 'US Federal Reserve', biz: true, official: true, home: 'US', url: 'https://www.federalreserve.gov/feeds/press_all.xml' },
  { id: 'ecb', outlet: 'European Central Bank', biz: true, official: true, home: 'EU', url: 'https://www.ecb.europa.eu/rss/press.html' },
  { id: 'rba', outlet: 'Reserve Bank of Australia', biz: true, official: true, home: 'AU', url: 'https://www.rba.gov.au/rss/rss-cb-media-releases.xml' }
];
