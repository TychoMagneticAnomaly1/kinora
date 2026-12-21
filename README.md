# Kinora Medical Group website

A plain HTML/CSS website hosted on Cloudflare.

## Everyday edits
Change **`content.json`** (prices, hours, cities, reviews, FAQ, links). Text in `[brackets]` is a placeholder.
Saving a change to this repository makes Cloudflare rebuild and publish the site in about a minute.

## How it's put together
- `content.json`: all the words and numbers that change.
- `build.mjs`: turns `content.json` into the web pages in `public/` (one homepage, one page per city, shop, StemWave, 404).
- `public/assets/styles.css`: colors and layout. Colors are at the top.
- `public/assets/tracking.js`: Google Analytics and Meta pixel. Paste your IDs at the top.
- `public/_redirects`: sends old Wix addresses to the new pages.
- `wrangler.jsonc`: Cloudflare settings.

## Run it on your own computer
    npm run preview      # builds, then serves at http://localhost:8787

## Cloudflare build settings
- Build command: `node build.mjs`
- Deploy command: `npx wrangler deploy`

## Ad landing pages
Each city has its own page, e.g. `/charleston/`. Point each city's ads at its page and add UTM tags,
e.g. `https://www.kinoramedical.com/charleston/?utm_source=facebook&utm_campaign=charleston-winter`.

## Booking assistant
The `assistant/` folder holds the AI assistant that answers patient texts and emails through Spruce Health
and sends them to the Zocdoc booking link. It runs on Google Cloud, not Cloudflare, because it handles
patient messages. Setup steps are in `assistant/README.md`.
