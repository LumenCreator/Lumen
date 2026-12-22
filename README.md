# Lumen

Real world news that moves money, sorted by country, rescanned every 15 minutes.

A server job reads 27 feeds from 17 outlets and central banks, keeps the finance-related stories,
merges the same story from different outlets, and saves 30 days of them. The page shows the
result on a world map and in country folders. **Nothing in the app is simulated.** Where real
data is missing, it says so.

## Put it online (Netlify)

1. In Netlify choose **Add new project → Import an existing project**, and pick this repository.
2. Set the branch to deploy. Leave every other setting alone; `netlify.toml` has them.
3. Deploy, then open the site. The first visit runs the first scan and takes about 5 seconds.

After that it scans by itself every 15 minutes, with nothing open. There are no keys to set up.
Scheduled scans run only on the published site, not on preview deploys.

## Run it on your own computer

Needs [Node.js](https://nodejs.org) 20 or newer.

    npm install
    npm start

Then open http://localhost:8899. It scans while that window stays open.

Opening `index.html` directly shows no news, because there is no scanner behind it.

## What works today

| | |
|---|---|
| **Desk** | Country folders, map, industries in the news, feed health. Press Enter in the search box to search 30 days of saved stories plus GDELT's public three-month archive when it answers. |
| **Country pages** | Each page opens with one answer: is there anything here worth acting on? Ideas found in the news go through six checks, and the ones that fail stay visible with the reason. Includes 90 days of the currency where the European Central Bank publishes it. |
| **Unusual countries** | After four days of scans, each country is compared with its own normal day, and the unusually busy ones move to the top. |
| **Analysis** | Behaviour, gap and strategy tests on a price history you export from TradingView. |
| **Money Flows** | Who collects each household bill, and which companies are involved after a disaster. Reference lists, not live data. |

Not built yet: share prices, AI reading of
stories, phone alerts.

## Limits worth knowing

- **Sorting is by keyword rules.** They read words, not meaning, so some stories land under the
  wrong country, topic or importance. Open the article before acting on a headline.
- **It covers what these feeds publish.** Countries without a local feed appear only when an
  international outlet writes about them. All sources are in English.
- **15 minutes is slow for markets.** Prices react to big headlines in seconds.
- **No idea can be called an opportunity yet.** Two of the six checks need share prices: has it
  already moved, and did similar news pay off before? Until prices are connected they show as
  “not checked”, and the best an idea can reach is “check the price”.
- **Ideas come from a dozen fixed patterns** in `scanner/leads.mjs`, such as a rate cut, a new
  tariff or a mine closing. News that fits none of them is never flagged.
- **Exchange rates are daily**, not live.
- **Knock-on effects are assumptions.** The percentages are written into `assets/js/cascade.js`;
  they are not measured or forecast.
- **Company lists are kept by hand** and go out of date when companies are taken over.
- It is not financial advice, and it cannot place trades.

## How it fits together

    scanner/sources.mjs     the feeds, and the rules for adding one
    scanner/gazetteer.mjs   country and company names
    scanner/classify.mjs    what a headline is about, and whether it belongs
    scanner/leads.mjs       which stories are ideas, and the six checks
    scanner/fx.mjs          daily exchange rates
    scanner/scan.mjs        fetch, merge repeats, save, compare with normal
    scanner/*-store.mjs     storage: Netlify Blobs online, a file locally
    netlify/functions/      scan-news (every 15 minutes), news (GET /api/news)
    tools/serve-local.mjs   the local server
    tests/                  npm test
    index.html, assets/     the page: plain scripts, no build step
    build-single-file.js    one-file copy with saved news inside it
    tools/build-world.js    regenerates the map outlines

A scan where every feed fails saves nothing, so the "last updated" time is always the time of a
scan that worked.
