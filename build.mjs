// Builds the website from content.json into the ./public folder.
// Run it with:  node build.mjs
// Cloudflare runs this automatically every time a change is saved.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { mapWidth, mapHeight, toMap, outline, counties } from "./sc-map.mjs";

// Photos: copied once from the old Wix site if they aren't in public/assets yet.
// To change a photo, just replace the file in public/assets (same name).
const W = "https://static.wixstatic.com/media/";
const photos = {
  "logo.png": "5b411f_69aca711a50a470b93b20b6d85dc5906~mv2.png/v1/fit/w_480,h_480,q_90/logo.png",
  "dr-clarke.jpg": "5b411f_d8dc5d2941374b96bc39580661fe6d62~mv2.jpg/v1/fill/w_704,h_880,al_t,q_80/dr.jpg",
  "exam-room.jpg": "5b411f_4fbab909e3174269ac3499904b5a5ffe~mv2.jpg/v1/fill/w_900,h_900,al_c,q_75/room.jpg",
};
for (const [file, src] of Object.entries(photos)) {
  const dest = new URL("./public/assets/" + file, import.meta.url);
  if (existsSync(dest)) continue;
  try {
    const r = await fetch(W + src);
    if (!r.ok) throw new Error("HTTP " + r.status);
    writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
    console.log("Downloaded", file);
  } catch (e) { console.warn("Could not download", file, "-", e.message); }
}

const c = JSON.parse(readFileSync(new URL("./content.json", import.meta.url), "utf8"));
const P = c.practice, L = c.links, $ = c.pricing;

// Makes text safe to put inside HTML.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#8217;" })[ch]);
// True when a value has been filled in (no [bracketed] placeholder left).
// Sections that rely on real data (reviews, star rating, member counts) stay hidden until then,
// so the live site never shows "[XX]" to a visitor.
const ready = (s) => s != null && String(s).trim() !== "" && !/\[/.test(String(s));
// Membership shows only once its prices are filled in. Until then the site leads with per-visit pricing.
const memberReady = ready($.individualMonthly) && ready($.individualFirstMonth);
const M = (withMembership, perVisit) => (memberReady ? withMembership : perVisit);
const out = (path, html) => {
  const full = new URL("./public/" + path, import.meta.url);
  mkdirSync(new URL(".", full), { recursive: true });
  writeFileSync(full, html);
};

const S = c.shop;
// The Shop link appears in the menu only once a Shopify store is connected in content.json.
const shopReady = Boolean(S.shopifyDomain && S.shopifyStorefrontToken && S.collectionId);
const home = c.cities.find((x) => x.home);
// Dr. Clarke's picture at the top of the homepage and city pages, and in shared links.
// This one is AI-made. The real headshot is still in public/assets as dr-clarke.jpg (704 x 701);
// to go back to it, change the file name, size and description here.
const portrait = { file: "dr-clarke-coat.jpg", width: 1200, height: 1200, alt: "Dr. Marlon Clarke, smiling, in a white coat and navy scrubs with a stethoscope" };
const directions = "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(P.name + ", " + P.address);

// ---------- Shared pieces ----------
const head = (title, description, path, { noindex = false } = {}) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? `<meta name="robots" content="noindex">` : `<link rel="canonical" href="https://www.kinoramedical.com${path}">`}
<meta name="theme-color" content="#13325A">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="https://www.kinoramedical.com/assets/${portrait.file}">
<link rel="icon" href="/assets/logo.png">
<link rel="preload" href="/assets/figtree.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/styles.css">
<script>document.documentElement.className = "js";</script>
<script defer src="/assets/tracking.js"></script>
<script defer src="/assets/site.js"></script>
<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org", "@type": "MedicalClinic", name: P.name,
  telephone: P.phone, url: "https://www.kinoramedical.com",
  address: { "@type": "PostalAddress", streetAddress: "126 S Assembly St", addressLocality: "Columbia", addressRegion: "SC", postalCode: "29201" },
  areaServed: c.cities.map((x) => x.name + ", SC"),
})}</script>
</head>`;

// Buttons and links that book or call. The data-track names feed the ad tracking, so keep them.
const book = (text, { style = "primary", track = "book_first_visit" } = {}) =>
  `<a class="btn btn-${style}" href="${L.firstVisit}" data-track="${track}">${esc(text)}</a>`;
const call = (text = "Call " + P.phone, cls = "link") => `<a class="${cls}" href="${P.phoneLink}" data-track="call">${esc(text)}</a>`;

const menu = [
  ["/#benefits", "Services"], ["/#cities", "Cities"], ["/#pricing", "Prices"],
  ["/stemwave/", "StemWave"], ...(shopReady ? [["/shop/", "Shop"]] : []), ["/#faq", "Questions"],
];
const menuLinks = menu.map(([href, text]) => `<a href="${href}">${text}</a>`).join("");

// landing = true on ad landing pages: no menu, so the only choices are "book" or "call".
const headerFor = (landing = false) => `<a class="skip" href="#main">Skip to content</a>
<header class="site"><div class="wrap bar">
<a class="logo" href="/"><img src="/assets/logo.png" alt="Kinora Medical Group" width="363" height="130"></a>
${landing ? "" : `<nav class="menu-wide" aria-label="Main">${menuLinks}</nav>`}
<div class="bar-actions">${book("Book a first visit")}${call(P.phone, "phone")}</div>
${landing ? "" : `<details class="menu-small"><summary>Menu</summary><nav aria-label="Main, small screens">${menuLinks}</nav></details>`}
</div></header>`;
const header = headerFor();

// Opening hours as a week of bars, with the address beside it. site.js marks today and says if the office is open.
const [dayStart, dayEnd] = [8, 19];
const clock = (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
const officeSection = `<section id="how" class="section office"><div class="wrap">
<div class="office-head"><h2>Office hours</h2><p class="open-now" aria-live="polite"></p></div>
<ul class="week">${P.hours.map((d) => `<li data-day="${d.day}" data-open="${d.open ?? ""}" data-close="${d.close ?? ""}"><span>${d.day}</span><i aria-hidden="true">${d.open ? `<b style="left:${((d.open - dayStart) / (dayEnd - dayStart)) * 100}%;width:${((d.close - d.open) / (dayEnd - dayStart)) * 100}%"></b>` : ""}</i><span>${d.open ? `${clock(d.open)} to ${clock(d.close)}` : "Closed"}</span></li>`).join("")}</ul>
<div class="place"><p>${esc(P.address)}</p><a class="link" href="${directions}">Get directions</a>${ready(P.email) ? `<a class="link" href="mailto:${esc(P.email)}">${esc(P.email)}</a>` : ""}</div>
</div></section>`;

// Dr. Clarke's history closes each page. The words brighten as you scroll (styles.css, .history).
const words = (s) => s.split(" ").map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(" ");
const historySection = `<section class="history"><div class="wrap">
<h2>${words("In the ICU, Dr. Clarke saw what happens when small problems go untreated.")}</h2>
<p class="lead">He founded Kinora so patients could reach a doctor early, without insurance getting in the way.</p>
</div></section>`;

const footerFor = (landing = false) => `<footer class="site"><div class="wrap">
<p>${esc(P.name)}</p>
${landing ? "" : `<nav aria-label="Footer">${menuLinks}</nav>`}
<p>In an emergency, call 911.</p>
</div></footer>
<div class="phone-bar">${call("Call", "btn btn-quiet")}${book("Book a first visit")}</div>
</body></html>`;
const footer = footerFor();

// The sentence at the top. Each blank is a real dropdown lying over the big word; site.js keeps the two in step,
// swaps the photo, and draws the line on the small map.
const blank = (id, label, value, options) => `<label class="blank"><span class="blank-word" aria-hidden="true"><span>${esc(value)}</span></span><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 7l6 6 6-6"/></svg><select id="${id}" aria-label="${label}">${options}</select></label>`;
const hero = (city, title) => `<section class="hero"><div class="hero-text">
<h1 class="sr">${esc(title)}</h1>
<p class="sentence">I live in<br>${blank("city", "Your city", city.name, [...c.cities].sort((a, b) => a.name.localeCompare(b.name)).map((x) => {
  const [px, py] = toMap(x.lat, x.lon);
  return `<option value="${x.slug}" data-x="${px}" data-y="${py}"${x === city ? " selected" : ""}>${esc(x.name)}</option>`;
}).join(""))}<br>and want to see<br>Dr.&nbsp;Clarke ${blank("visit", "Type of visit", "by phone", `<option value="phone">by phone</option><option value="person">in person</option>`)}</p>
<div class="actions">${book("Book a first visit")}</div>
</div>
<div class="stage" data-visit="phone">
<img class="stage-doctor" src="/assets/${portrait.file}" alt="${portrait.alt}" width="${portrait.width}" height="${portrait.height}" fetchpriority="high">
<img class="stage-room" src="/assets/exam-room.jpg" alt="Exam room at the Kinora office in Columbia" width="900" height="900">
<svg class="mini-map" viewBox="-20 -20 850 684" aria-hidden="true"><path class="land" d="${outline}"/><path class="call-line" pathLength="1" d=""/><circle class="from" cx="${homeX}" cy="${homeY}" r="17"/><circle class="to" r="17"/></svg>
</div></section>`;

// ---------- Map of South Carolina ----------
// Each line runs from the Columbia office to a city, like a phone call.
// The map repeats the city list next to it, so it is hidden from screen readers and the Tab key.
const [homeX, homeY] = toMap(home.lat, home.lon);
const scMap = () => {
  const shown = c.cities;
  const labelAt = { right: [16, 7, "start"], "right-high": [16, 2, "start"], "right-low": [14, 24, "start"], left: [-16, 7, "end"] };
  const lines = shown.filter((x) => !x.home).map((x) => {
    const [px, py] = toMap(x.lat, x.lon);
    const bend = Math.hypot(px - homeX, py - homeY) * 0.22;
    return `<path class="line" data-city="${x.slug}" pathLength="1" d="M${homeX} ${homeY}Q${Math.round((px + homeX) / 2)} ${Math.round((py + homeY) / 2 - bend)} ${px} ${py}"/>`;
  }).join("");
  const pins = shown.map((x) => {
    const [px, py] = toMap(x.lat, x.lon);
    const [dx, dy, anchor] = labelAt[x.label] ?? labelAt.right;
    const inner = `<circle class="hit" cx="${px}" cy="${py}" r="20"/><circle class="dot" cx="${px}" cy="${py}" r="${x.home ? 10 : 6}"/><text x="${px + dx}" y="${py + dy}" text-anchor="${anchor}">${esc(x.name)}</text>`;
    const cls = `pin${x.home ? " pin-home" : ""}`;
    return `<a class="${cls}" data-city="${x.slug}" href="/${x.slug}/" tabindex="-1">${inner}</a>`;
  }).join("");
  return `<svg class="map" viewBox="0 0 ${mapWidth + 80} ${mapHeight + 10}" aria-hidden="true" focusable="false">
<path class="land" d="${outline}"/><path class="counties" d="${counties}"/>${lines}${pins}</svg>`;
};

// ---------- Prices ----------
// Price anchor: only shown once the real monthly price is filled in and is below the
// national DPC average (about $98.64 a month, State of DPC 2026 survey).
const monthly = Number(String($.individualMonthly).replace(/[^0-9.]/g, ""));
const belowAverage = ready($.individualMonthly) && monthly > 0 && monthly < 98;
const priceRow = (name, price, unit, note, action) => `<li><div class="price-head"><h3>${esc(name)}</h3><p class="price"><b>${esc(price)}</b>${unit ? ` ${esc(unit)}` : ""}</p></div><p>${esc(note)}</p>${action}</li>`;
// Visit cost counter: first visit at one price, every visit after at the other.
const dollars = (s) => Number(String(s).replace(/[^0-9.]/g, ""));
const [first, after] = [dollars($.firstVisit), dollars($.regularVisit)];
const startVisits = 3;
const counter = `<div class="counter" data-first="${first}" data-after="${after}">
<p id="visits-label">Visits this year</p>
<div class="stepper" role="group" aria-labelledby="visits-label"><button type="button" data-step="-1" aria-label="One visit fewer">&minus;</button><output class="visits">${startVisits}</output><button type="button" data-step="1" aria-label="One visit more">+</button></div>
<output class="total">$${(first + after * (startVisits - 1)).toLocaleString("en-US")}</output>
</div>`;
const join = (text, href) => `<a class="link" href="${href}" data-track="join_membership">${esc(text)}</a>`;
const pricingSection = `<section id="pricing" class="section"><div class="wrap">
<h2>Prices</h2>
<div class="prices">
<div><dl class="rates"><div><dt>First visit</dt><dd>${esc($.firstVisit)}</dd></div><div><dt>Each visit after</dt><dd>${esc($.regularVisit)}</dd></div></dl>
${M(`<ul class="price-list">
${priceRow("Individual membership", $.individualMonthly, "a month", `Your first month is ${$.individualFirstMonth}. Unlimited visits, direct texting with Dr. Clarke, minor procedures included.`, join("Join as an individual", L.joinIndividual))}
${priceRow("Family membership", $.familyMonthly, "a month", `Your first month is ${$.familyFirstMonth}. Two adults plus kids under 18, all with the same doctor.`, join("Join as a family", L.joinFamily))}
</ul>
${belowAverage ? `<p class="note">The individual price is below the national average for direct primary care, about $99 a month.</p>` : ""}
<p class="note">Not covered by membership: emergency room visits, hospital stays, specialist visits and prescriptions.</p>`, "")}</div>
${counter}
</div>
</div></section>`;

const realReviews = c.reviews.filter((r) => ready(r.quote) && ready(r.name));
const reviewsSection = (title) => !realReviews.length ? "" : `<section class="section"><div class="wrap">
<h2>${esc(title)}</h2>
<div class="reviews">${realReviews.map((r) => `<figure><blockquote>"${esc(r.quote)}"</blockquote><figcaption>${esc(r.name)}${ready(r.city) ? ", " + esc(r.city) : ""}</figcaption></figure>`).join("")}</div>
${ready(P.googleRating) ? `<p class="note">${esc(P.googleRating)}</p>` : ""}
</div></section>`;

const faqSection = `<section id="faq" class="section"><div class="wrap split">
<h2>Questions</h2>
<div class="faq">
${c.faq.filter((f) => ready(f.q) && ready(f.a) && (memberReady || !f.membership)).map((f, i) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("\n")}
</div>
</div></section>`;

// Services as a row of photos. One is open at a time; the photo position picks which part of the room shows.
const services = [
  ["Same-day visits", "When you're sick, you're seen today or tomorrow.", "exam-room.jpg", "36% 50%"],
  ["Urgent care", "Sudden illness and injuries go to the front of the schedule.", "office-1.jpg", "8% 60%"],
  ["Minor procedures", M("Joint injections and minor stitches, included in your membership.", "Joint injections and minor stitches, done at the office."), "exam-room.jpg", "88% 50%"],
  ["Referrals and imaging", "We coordinate specialists and tests for you.", "office-2.jpg", "82% 20%"],
  ["StemWave", "Shockwave therapy for chronic pain.", "office-1.jpg", "66% 60%", "/stemwave/"],
];
const servicesSection = `<section id="benefits" class="section"><div class="wrap">
<h2>Services</h2>
<ul class="gallery">${services.map(([name, text, photo, at, href], i) => `<li${i === 0 ? ` class="is-open"` : ""}>
<img src="/assets/${photo}" alt="" width="800" height="800" loading="lazy" style="object-position:${at}">
<h3><button type="button" aria-expanded="${i === 0}">${esc(name)}</button></h3>
<div class="more"><p>${esc(text)}${href ? ` <a href="${href}">See StemWave prices</a>` : ""}</p></div></li>`).join("")}</ul>
</div></section>`;

const citiesSection = `<section id="cities" class="cities"><div class="wrap">
<div class="cities-text"><h2>Dr. Clarke’s patients live all over the state</h2>
<ul class="city-list">${c.cities.map((x) => `<li><a href="/${x.slug}/" data-city="${x.slug}">${esc(x.name)}</a></li>`).join("")}</ul></div>
${scMap()}
</div></section>`;

// The homepage and the city pages share the same sections. City pages are for ads, so they leave out the links to other cities.
const sections = (city) => `${servicesSection}
${city ? "" : citiesSection}
${pricingSection}
${reviewsSection(M("What members say", "What patients say"))}
${officeSection}
${faqSection}
${historySection}`;

// ---------- Homepage ----------
out("index.html", `${head(
  "Kinora Medical Group | Direct primary care for all of South Carolina",
  M("Your own doctor, by text and in person. Same-day visits and one flat monthly fee with Dr. Marlon Clarke. Serving members across South Carolina.", `Your own doctor, by phone or in person. First visit ${$.firstVisit}, then ${$.regularVisit} a visit with Dr. Marlon Clarke. No insurance needed. Serving patients across South Carolina.`),
  "/"
)}
<body data-city="statewide" data-rotate="greenville,myrtle-beach,charleston,columbia">
${header}
<main id="main">
${hero(home, "Primary care with Dr. Marlon Clarke for all of South Carolina")}
${sections()}
</main>
${footer}`);

// ---------- City landing pages (for ads) ----------
for (const city of c.cities) {
  out(`${city.slug}/index.html`, `${head(
    `Direct primary care in ${city.name}, SC | Kinora Medical Group`,
    `Dr. Marlon Clarke cares for patients in ${city.nearby}. First visit ${$.firstVisit}, then ${M("one flat monthly fee", $.regularVisit + " a visit")}. No insurance needed.`,
    `/${city.slug}/`
  )}
<body data-city="${esc(city.slug)}">
${headerFor(true)}
<main id="main">
${hero(city, `Primary care with Dr. Marlon Clarke in ${city.name}, SC`)}
${sections(city)}
</main>
${footerFor(true)}`);
}

// ---------- Shop (Shopify Buy Button) ----------
out("shop/index.html", `${head("Shop | Kinora Medical Group", S.intro, "/shop/", { noindex: !shopReady })}
<body data-city="statewide">
${header}
<main id="main">
<section class="section plain"><div class="wrap">
${shopReady ? `<h1>Shop</h1>
<p class="lead">${esc(S.intro)}</p>
<div id="shopify-collection"></div>
<script src="https://sdks.shopifycdn.com/buy-button/latest/buy-button-storefront.min.js"></script>
<script>
ShopifyBuy.UI.onReady(ShopifyBuy.buildClient({ domain: ${JSON.stringify(S.shopifyDomain)}, storefrontAccessToken: ${JSON.stringify(S.shopifyStorefrontToken)} }))
  .then(function (ui) { ui.createComponent("collection", { id: ${JSON.stringify(S.collectionId)}, node: document.getElementById("shopify-collection"),
    options: { product: { styles: { button: { "background-color": "#1D7674", "border-radius": "10px" } } } } }); });
</script>` : `<h1>The shop isn’t open yet</h1>
<p class="lead">Products recommended by Dr. Clarke will be sold here. Until then, you can book a visit or call the office.</p>
<div class="actions">${book("Book your first visit")}${call()}</div>`}
</div></section>
</main>
${footer}`);

// ---------- StemWave ----------
const SW = c.stemwave;
out("stemwave/index.html", `${head("StemWave pain therapy in Columbia, SC | Kinora Medical Group", "Non-invasive shockwave therapy for chronic pain, plantar fasciitis, tendonitis and joint pain.", "/stemwave/")}
<body data-city="statewide">
${header}
<main id="main">
<section class="hero">
<div class="hero-text">
<h1>Relief for chronic pain, without surgery or injections</h1>
<p class="lead">StemWave uses gentle acoustic shockwaves to increase blood flow and help damaged tissue repair itself.</p>
<div class="actions">${book("Book a StemWave consult", { track: "book_stemwave" })}</div>
</div>
<div class="stage"><img src="/assets/office-1.jpg" alt="StemWave machine beside the exam table at the Kinora office" width="800" height="800" fetchpriority="high"></div>
</section>
<section class="section"><div class="wrap split">
<h2>What it’s used for</h2>
<ul class="uses"><li>Heel pain and plantar fasciitis</li><li>Knee and shoulder pain</li><li>Tendonitis</li><li>Overuse injuries</li></ul>
</div></section>
<section class="section"><div class="wrap split">
<h2>What it costs</h2>
<div><ul class="price-list">${SW.prices.map((x) => `<li><div class="price-head"><h3>${esc(x.name)}</h3><p class="price"><b>${esc(x.price)}</b></p></div><p>${esc(x.note)}</p></li>`).join("")}</ul>
${M(`<p class="note">${esc(SW.memberNote)}</p>`, "")}</div>
</div></section>
${officeSection}
</main>
${footer}`);

// ---------- 404 ----------
out("404.html", `${head("Page not found | Kinora Medical Group", "Page not found", "/404", { noindex: true })}
<body data-city="statewide">${header}<main id="main"><section class="section plain"><div class="wrap"><h1>We couldn’t find that page</h1><p class="lead">It may have moved when we updated our site.</p><div class="actions"><a class="btn btn-primary" href="/">Go to the homepage</a>${call()}</div></div></section></main>${footer}`);

console.log("Built", 4 + c.cities.length, "pages into ./public");
