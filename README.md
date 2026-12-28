# Kinora Medical Group website

A plain HTML/CSS website hosted on Cloudflare.

## Everyday edits
Change **`content.json`** (prices, hours, cities, reviews, FAQ, links). Text in `[brackets]` is a placeholder.
Saving a change to this repository makes Cloudflare rebuild and publish the site in about a minute.

## How it's put together
- `content.json`: all the words and numbers that change.
- `build.mjs`: turns `content.json` into the web pages in `public/` (one homepage, one page per city, shop, StemWave, 404).
- `sc-map.mjs`: the outline of South Carolina for the map. Cities are placed on it from `lat` and `lon` in `content.json`; `label` says which side of the dot the name sits on (`left`, `right`, `right-high`, `right-low`).
- `public/assets/styles.css`: colors, font and layout. Everything you might restyle is in the first block.
- `public/assets/site.js`: small behaviors (phone menu, the Call and Book bar on phones, the map lines). The site works without it.
- `public/assets/figtree.woff2`: the font, served from our own site instead of Google. Free license in `figtree-LICENSE.txt`.
- `public/assets/tracking.js`: Google Analytics and Meta pixel. Paste your IDs at the top.
- `public/_redirects`: sends old Wix addresses to the new pages.
- `wrangler.jsonc`: Cloudflare settings.

## Things that switch on by themselves
- **Membership prices** show once the `[brackets]` around them in `content.json` are removed.
- **Reviews** show once a real quote and name are filled in.
- **The Shop link** shows once the Shopify details are filled in.

## Run it on your own computer
    npm run preview      # builds, then serves at http://localhost:8787

## Cloudflare build settings
- Build command: `node build.mjs`
- Deploy command: `npx wrangler deploy`

## Ad landing pages
Each city has its own page, e.g. `/charleston/`. Point each city's ads at its page and add UTM tags,
e.g. `https://www.kinoramedical.com/charleston/?utm_source=facebook&utm_campaign=charleston-winter`.

## How the homepage works

- **The sentence at the top** is two real dropdowns laid over big words. `public/assets/site.js` keeps the words, the photo and the small map in step. The choice is saved in the web address (`?city=charleston&visit=person`), so you can link to it.
- **The cities it cycles through** on the homepage are in `data-rotate` in `build.mjs`. It stops as soon as someone touches the page.
- **Opening hours** come from `practice.hours` in `content.json` (24-hour numbers, so 18 is 6 PM). A day without `open` shows as closed.
- **The visit cost counter** uses `firstVisit` and `regularVisit` from `content.json`.
- **City pages** use the same sections as the homepage, without the links to other cities.
- Everything still reads correctly with JavaScript off, and nothing moves for people who turned motion off on their device.
