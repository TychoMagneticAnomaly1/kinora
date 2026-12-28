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
  ["/#how", "How it works"], ["/#cities", "Cities"], ["/#benefits", "Care"], ["/#pricing", "Prices"],
  ["/stemwave/", "StemWave"], ...(shopReady ? [["/shop/", "Shop"]] : []), ["/#faq", "Questions"],
];
const menuLinks = menu.map(([href, text]) => `<a href="${href}">${text}</a>`).join("");

// landing = true on ad landing pages: no menu, so the only choices are "book" or "call".
const headerFor = (landing = false) => `<a class="skip" href="#main">Skip to content</a>
<header class="site"><div class="wrap bar">
<a class="logo" href="/"><img src="/assets/logo.png" alt="Kinora Medical Group" width="363" height="130"></a>
${landing ? "" : `<nav class="menu-wide" aria-label="Main">${menuLinks}</nav>`}
<div class="bar-actions">${call(P.phone, "phone")}${book("Book first visit")}</div>
${landing ? "" : `<details class="menu-small"><summary>Menu</summary><nav aria-label="Main, small screens">${menuLinks}</nav></details>`}
</div></header>`;
const header = headerFor();

// The closing section and the footer share one navy ground: book, then how to find us.
const closing = (title) => `<section class="visit" id="visit"><div class="wrap split">
<div><h2>${esc(title)}</h2>
<p class="lead">${esc($.firstVisit)} for the first visit, ${M("then membership from " + esc($.individualMonthly) + " a month", "then " + esc($.regularVisit) + " a visit")}. No insurance needed.</p>
<div class="actions">${book("Book your first visit", { style: "light" })}${call()}</div></div>
<dl class="facts">
<div><dt>Office</dt><dd>${esc(P.address)}<br><a href="${directions}">Get directions</a></dd></div>
<div><dt>Hours</dt><dd>${esc(P.hoursWeekday)}<br>${esc(P.hoursSaturday)}</dd></div>
<div><dt>Phone</dt><dd>${call(P.phone)}${ready(P.email) ? `<br><a href="mailto:${esc(P.email)}">${esc(P.email)}</a>` : ""}</dd></div>
</dl>
</div></section>`;

const footerFor = (landing = false) => `<footer class="site"><div class="wrap">
<p>${esc(P.name)}</p>
${landing ? "" : `<nav aria-label="Footer">${menuLinks}</nav>`}
<p>In an emergency, call 911.</p>
</div></footer>
<div class="phone-bar">${call("Call", "btn btn-quiet")}${book("Book first visit")}</div>
</body></html>`;
const footer = footerFor();

const hero = ({ title, text, action }) => `<section class="hero"><div class="wrap">
<div class="hero-text">
<h1>${esc(title)}</h1>
<p class="lead">${esc(text)}</p>
<div class="actions">${book(action)}${call()}</div>
</div>
<figure class="hero-photo"><img src="/assets/${portrait.file}" alt="${portrait.alt}" width="${portrait.width}" height="${portrait.height}" fetchpriority="high">
<figcaption><b>${esc(P.doctor)}</b><span>Former ICU physician, founder of Kinora</span></figcaption></figure>
</div></section>`;

// ---------- Map of South Carolina ----------
// Each line runs from the Columbia office to a city, like a phone call.
// The map repeats the city list next to it, so it is hidden from screen readers and the Tab key.
const [homeX, homeY] = toMap(home.lat, home.lon);
const scMap = (only) => {
  const shown = c.cities.filter((x) => !only || x.home || x.slug === only.slug);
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
    const cls = `pin${x.home ? " pin-home" : ""}${only && x.slug === only.slug ? " pin-here" : ""}`;
    return only ? `<g class="${cls}">${inner}</g>` : `<a class="${cls}" data-city="${x.slug}" href="/${x.slug}/" tabindex="-1">${inner}</a>`;
  }).join("");
  return `<svg class="map${only ? " map-one" : ""}" viewBox="0 0 ${mapWidth + 80} ${mapHeight + 10}" aria-hidden="true" focusable="false">
<path class="land" d="${outline}"/><path class="counties" d="${counties}"/>${lines}${pins}</svg>`;
};

// ---------- Prices ----------
// Price anchor: only shown once the real monthly price is filled in and is below the
// national DPC average (about $98.64 a month, State of DPC 2026 survey).
const monthly = Number(String($.individualMonthly).replace(/[^0-9.]/g, ""));
const belowAverage = ready($.individualMonthly) && monthly > 0 && monthly < 98;
const priceRow = (name, price, unit, note, action) => `<li><div class="price-head"><h3>${esc(name)}</h3><p class="price"><b>${esc(price)}</b>${unit ? ` ${esc(unit)}` : ""}</p></div><p>${esc(note)}</p>${action}</li>`;
const join = (text, href) => `<a class="link" href="${href}" data-track="join_membership">${esc(text)}</a>`;
const pricingSection = `<section id="pricing" class="section"><div class="wrap">
<h2>What a visit costs</h2>
<div class="prices">
<div class="first-visit"><h3>First visit</h3>
<p class="price"><b>${esc($.firstVisit)}</b> <span>instead of ${esc($.regularVisit)}</span></p>
<p>Meet Dr. Clarke, talk through your health, and leave with a plan.</p>
${book("Book your first visit", { style: "light" })}</div>
<ul class="price-list">
${priceRow("Every visit after", $.regularVisit, "a visit", "The same doctor each time, by phone or in person. No copays and no surprise bills.", `<a class="link" href="${L.firstVisit}" data-track="book_visit">Book a visit</a>`)}
${M(
  priceRow("Individual membership", $.individualMonthly, "a month", `Your first month is ${$.individualFirstMonth}. Unlimited visits, direct texting with Dr. Clarke, minor procedures included.`, join("Join as an individual", L.joinIndividual)) +
  priceRow("Family membership", $.familyMonthly, "a month", `Your first month is ${$.familyFirstMonth}. Two adults plus kids under 18, all with the same doctor.`, join("Join as a family", L.joinFamily)),
  priceRow("Monthly membership", "Coming soon", "", "Unlimited visits for one monthly fee. Call us to hear when it opens.", call()))}
</ul></div>
${belowAverage ? `<p class="note">The individual price is below the national average for direct primary care, about $99 a month.</p>` : ""}
${M(`<p class="note">Not covered by membership: emergency room visits, hospital stays, specialist visits and prescriptions.</p>`, "")}
</div></section>`;

const realReviews = c.reviews.filter((r) => ready(r.quote) && ready(r.name));
const reviewsSection = (title) => !realReviews.length ? "" : `<section class="section"><div class="wrap">
<h2>${esc(title)}</h2>
<div class="reviews">${realReviews.map((r) => `<figure><blockquote>"${esc(r.quote)}"</blockquote><figcaption>${esc(r.name)}${ready(r.city) ? ", " + esc(r.city) : ""}</figcaption></figure>`).join("")}</div>
${ready(P.googleRating) ? `<p class="note">${esc(P.googleRating)}</p>` : ""}
</div></section>`;

const faqSection = `<section id="faq" class="section"><div class="wrap split split-narrow">
<h2>Questions people ask first</h2>
<div class="faq">
${c.faq.filter((f) => ready(f.q) && ready(f.a) && (memberReady || !f.membership)).map((f, i) => `<details${i === 0 ? " open" : ""}><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("\n")}
</div>
</div></section>`;

const howSection = `<section id="how" class="section"><div class="wrap split">
<figure class="room"><img src="/assets/exam-room.jpg" alt="Exam room at the Kinora office in Columbia" width="900" height="900" loading="lazy"><figcaption>The exam room at our Columbia office</figcaption></figure>
<div><h2>By phone or in person, you choose</h2>
<ol class="steps">
${M(`<li><h3>Pick your plan</h3><p>Individual or family, one monthly price.</p></li>
<li><h3>Enroll online</h3><p>A short secure form. No insurance paperwork.</p></li>
<li><h3>Meet your doctor</h3><p>Book your first visit and get Dr. Clarke's direct line.</p></li>`, `<li><h3>Pick a time online</h3><p>Booking is on Zocdoc. There is no insurance paperwork.</p></li>
<li><h3>Talk by phone, or come in</h3><p>Dr. Clarke calls you at home, or you visit him in downtown Columbia.</p></li>
<li><h3>Keep the same doctor</h3><p>Book again whenever you need him. You see Dr. Clarke every time.</p></li>`)}
</ol></div>
</div></section>`;

const care = [
  ["Same-day or next-day visits", "When you're sick, you're seen today or tomorrow, not weeks from now."],
  ["Urgent care", "Sudden illness and injuries get priority scheduling, without the ER bill."],
  M(["Text your doctor", "Reach Dr. Clarke by secure message or phone. There is no call center."], ["Talk to your doctor", "Your visit is with Dr. Clarke himself, by phone or in person. There is no call center."]),
  M(["Minor procedures", "Joint injections and minor stitches are part of your membership."], ["Minor procedures", "Joint injections and minor stitches, done at our Columbia office."]),
  ["Referrals and imaging", "We coordinate specialists and tests so you don't have to."],
];

// ---------- Homepage ----------
out("index.html", `${head(
  "Kinora Medical Group | Direct primary care for all of South Carolina",
  M("Your own doctor, by text and in person. Same-day visits and one flat monthly fee with Dr. Marlon Clarke. Serving members across South Carolina.", `Your own doctor, by phone or in person. First visit ${$.firstVisit}, then ${$.regularVisit} a visit with Dr. Marlon Clarke. No insurance needed. Serving patients across South Carolina.`),
  "/"
)}
<body data-city="statewide">
${header}
<main id="main">
${hero({
  title: "Your own doctor, anywhere in South Carolina",
  text: M(`See Dr. Clarke by phone, by text or in Columbia for one flat monthly fee. First visit ${$.firstVisit}, no insurance needed.`, `See Dr. Clarke by phone, or in person in Columbia. Your first visit is ${$.firstVisit}, and you don't need insurance.`),
  action: "Book your first visit",
})}

<section class="story"><div class="wrap">
<p class="statement">In the ICU, Dr. Clarke saw what happens when small problems go untreated.</p>
<p class="lead">He founded Kinora so patients could reach a doctor early, easily, and without insurance getting in the way. You pay us, not an insurance company, so his time goes to you.</p>
</div></section>

${howSection}

<section id="cities" class="cities"><div class="wrap">
<div class="cities-text"><h2>Dr. Clarke’s patients live all over the state</h2>
<p class="lead">See him by phone from home, or at the office in Columbia. Find your city.</p>
<ul class="city-list">${c.cities.map((x) => `<li><a href="/${x.slug}/" data-city="${x.slug}">${esc(x.name)}</a></li>`).join("")}</ul>
<p class="note">Not on the list? <a href="#pricing">Anyone in South Carolina can be a patient.</a></p></div>
${scMap()}
</div></section>

<section id="benefits" class="section"><div class="wrap split split-narrow">
<h2>What Dr. Clarke can help with</h2>
<dl class="care">${care.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join("")}</dl>
</div></section>

${pricingSection}
${reviewsSection(M("What members say", "What patients say"))}
${faqSection}
${closing("Get a doctor who knows your name")}
</main>
${footer}`);

// ---------- City landing pages (for ads) ----------
for (const city of c.cities) {
  const far = !city.home;
  out(`${city.slug}/index.html`, `${head(
    `Direct primary care in ${city.name}, SC | Kinora Medical Group`,
    `Dr. Marlon Clarke cares for patients in ${city.nearby}. First visit ${$.firstVisit}, then ${M("one flat monthly fee", $.regularVisit + " a visit")}. No insurance needed.`,
    `/${city.slug}/`
  )}
<body data-city="${esc(city.slug)}">
${headerFor(true)}
<main id="main">
${hero({
  title: far ? `Your own doctor, by phone from ${city.name}` : "Your own doctor in downtown Columbia",
  text: far ? `Dr. Clarke cares for patients in ${city.nearby}. Your first visit is ${$.firstVisit}, and you don't need insurance.` : `See Dr. Clarke at the office or talk by phone. Your first visit is ${$.firstVisit}, and you don't need insurance.`,
  action: "Book your first visit",
})}

${far ? `<section class="cities cities-one"><div class="wrap">
<div class="cities-text"><h2>You stay in ${esc(city.name)}. He calls you.</h2>
<p class="lead">Most visits happen by phone from home. Come to the Columbia office only when you want to.</p></div>
${scMap(city)}
</div></section>` : `<section class="section"><div class="wrap">
<h2>The office on Assembly Street</h2>
<div class="office-photos"><img src="/assets/exam-room.jpg" alt="Exam room with an exam table and wood floor" width="900" height="900" loading="lazy"><img src="/assets/office-1.jpg" alt="Treatment room with a StemWave machine" width="800" height="800" loading="lazy"></div>
<p class="lead">${esc(P.address)}. Open six days a week. <a href="${directions}">Get directions</a></p>
</div></section>`}

${far ? howSection : ""}
${pricingSection}
${reviewsSection(`What ${M("members", "patients")} near ${city.name} say`)}
${faqSection}
${closing(far ? "Your doctor is a phone call away" : "Get a doctor who knows your name")}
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
<section class="hero hero-room"><div class="wrap">
<div class="hero-text">
<h1>Relief for chronic pain, without surgery or injections</h1>
<p class="lead">StemWave uses gentle acoustic shockwaves to increase blood flow and help damaged tissue repair itself.</p>
<div class="actions">${book("Book a StemWave consult", { track: "book_stemwave" })}${call()}</div>
</div>
<figure class="hero-photo"><img src="/assets/office-1.jpg" alt="StemWave machine beside the exam table at the Kinora office" width="800" height="800" fetchpriority="high">
<figcaption><b>The StemWave machine</b><span>At our Columbia office</span></figcaption></figure>
</div></section>
<section class="section"><div class="wrap split split-narrow">
<h2>What it’s used for</h2>
<ul class="uses"><li>Heel pain and plantar fasciitis</li><li>Knee and shoulder pain</li><li>Tendonitis</li><li>Overuse injuries</li></ul>
</div></section>
<section class="section"><div class="wrap split split-narrow">
<h2>What it costs</h2>
<div><ul class="price-list">${SW.prices.map((x) => `<li><div class="price-head"><h3>${esc(x.name)}</h3><p class="price"><b>${esc(x.price)}</b></p></div><p>${esc(x.note)}</p></li>`).join("")}</ul>
${M(`<p class="note">${esc(SW.memberNote)}</p>`, "")}</div>
</div></section>
<section class="visit" id="visit"><div class="wrap split">
<div><h2>Ask Dr. Clarke if it fits your pain</h2><div class="actions">${book("Book a StemWave consult", { style: "light", track: "book_stemwave" })}${call()}</div></div>
<dl class="facts"><div><dt>Office</dt><dd>${esc(P.address)}<br><a href="${directions}">Get directions</a></dd></div><div><dt>Hours</dt><dd>${esc(P.hoursWeekday)}<br>${esc(P.hoursSaturday)}</dd></div></dl>
</div></section>
</main>
${footer}`);

// ---------- 404 ----------
out("404.html", `${head("Page not found | Kinora Medical Group", "Page not found", "/404", { noindex: true })}
<body data-city="statewide">${header}<main id="main"><section class="section plain"><div class="wrap"><h1>We couldn’t find that page</h1><p class="lead">It may have moved when we updated our site.</p><div class="actions"><a class="btn btn-primary" href="/">Go to the homepage</a>${call()}</div></div></section></main>${footer}`);

console.log("Built", 4 + c.cities.length, "pages into ./public");
