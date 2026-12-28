// Builds the website from content.json into the ./public folder.
// Run it with:  node build.mjs
// Cloudflare runs this automatically every time a change is saved.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";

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
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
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

// ---------- Shared pieces ----------
const head = (title, description, path) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="https://www.kinoramedical.com${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="https://www.kinoramedical.com/assets/dr-clarke.jpg">
<link rel="icon" href="/assets/logo.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/styles.css">
<script defer src="/assets/tracking.js"></script>
<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org", "@type": "MedicalClinic", name: P.name,
  telephone: P.phone, url: "https://www.kinoramedical.com",
  address: { "@type": "PostalAddress", streetAddress: "126 S Assembly St", addressLocality: "Columbia", addressRegion: "SC", postalCode: "29201" },
  areaServed: c.cities.map((x) => x.name + ", SC"),
})}</script>
</head>`;

// landing = true on ad landing pages: no menu links, so the only choices are "book" or "call".
const headerFor = (landing = false) => `<div class="topbar">Now welcoming ${M("members", "patients")} across South Carolina. <a href="${landing ? "#pricing" : "/#pricing"}">See plans</a></div>
<header class="site"><div class="nav">
<a class="logo" href="/"><img src="/assets/logo.png" alt="Kinora Medical Group" width="363" height="130"></a>
${landing ? "" : `<nav aria-label="Main"><a href="/#benefits">Why Kinora</a><a href="/#pricing">Pricing</a><a href="/#cities">Locations</a><a href="/shop/">Shop</a><a href="/#faq">FAQ</a></nav>`}
<div class="right"><a class="phone" href="${P.phoneLink}" data-track="call"><span class="phone-num">${esc(P.phone)}</span><span class="phone-short" aria-hidden="true">Call</span></a>
<a class="btn btn-cta" href="${L.firstVisit}" data-track="book_first_visit">Book first visit</a></div>
</div></header>`;
const header = headerFor();

const footer = `<footer class="site"><div class="wrap">
<div><div class="name">${esc(P.name)}</div>${esc(P.address)}</div>
<div>${esc(P.hoursWeekday)}<br>${esc(P.hoursSaturday)}</div>
<div><a href="${P.phoneLink}" data-track="call">${esc(P.phone)}</a>${ready(P.email) ? "<br>" + esc(P.email) : ""}</div>
<div>Also offered: <a href="/stemwave/">StemWave pain therapy</a><br><a href="/shop/">Shop</a></div>
</div></footer>
<a class="btn btn-cta mobile-cta" href="${L.firstVisit}" data-track="book_first_visit">Book your first visit for ${esc($.firstVisit)}</a>
</body></html>`;

// Price anchor: only shown once the real monthly price is filled in and is below the
// national DPC average (about $98.64 a month, State of DPC 2026 survey).
const monthly = Number(String($.individualMonthly).replace(/[^0-9.]/g, ""));
const belowAverage = ready($.individualMonthly) && monthly > 0 && monthly < 98;
const pricingSection = `<section id="pricing" class="section"><div class="wrap">
<h2 class="center">Try Dr. Clarke for less. Stay because it works.</h2>
<p class="lead center" style="max-width:640px;margin:12px auto 0">${M("Your first visit and first month are discounted, so it's easy to see if Kinora is right for you.", "Your first visit is discounted, so it's easy to see if Kinora is right for you. Every visit is by phone or in person.")}</p>
<div class="offer"><div><strong>New patient offer:</strong> your first visit is ${esc($.firstVisit)} <s>${esc($.regularVisit)}</s></div>
<a class="btn btn-cta" href="${L.firstVisit}" data-track="book_first_visit">Claim my ${esc($.firstVisit)} visit</a></div>
<div class="grid">
<div class="card price"><h3>First visit</h3><div><span class="amt">${esc($.firstVisit)}</span> <span class="small">one time</span></div>
<div class="then">Then ${esc($.regularVisit)} per visit${M(", or join below", "")}</div>
<p class="muted">Meet Dr. Clarke, talk through your health, and leave with a plan.</p>
<a class="btn btn-green" href="${L.firstVisit}" data-track="book_first_visit">Book my first visit</a></div>
${M(`<div class="card price best"><span class="badge">Most popular</span><h3>Individual membership</h3><div><span class="amt">${esc($.individualFirstMonth)}</span> <span class="small">first month</span></div>
<div class="then">Then ${esc($.individualMonthly)} / month</div>
<p class="muted">Unlimited visits, direct texting with Dr. Clarke, minor procedures included.</p>
<a class="btn btn-cta" href="${L.joinIndividual}" data-track="join_membership">Join as an individual</a></div>
<div class="card price"><h3>Family membership</h3><div><span class="amt">${esc($.familyFirstMonth)}</span> <span class="small">first month</span></div>
<div class="then">Then ${esc($.familyMonthly)} / month</div>
<p class="muted">Two adults plus kids under 18, all with the same doctor.</p>
<a class="btn btn-green" href="${L.joinFamily}" data-track="join_membership">Join as a family</a></div>`, `<div class="card price best"><span class="badge">After your first visit</span><h3>Every visit after</h3><div><span class="amt">${esc($.regularVisit)}</span> <span class="small">per visit</span></div>
<div class="then">By phone or in person</div>
<p class="muted">Same doctor every time. No insurance, no copays, no surprise bills.</p>
<a class="btn btn-cta" href="${L.firstVisit}" data-track="book_visit">Book a visit</a></div>
<div class="card price"><h3>Monthly membership</h3><div><span class="amt" style="font-size:32px">Coming soon</span></div>
<div class="then">Unlimited visits for one monthly fee</div>
<p class="muted">Want to be first to hear when it opens? Ask Dr. Clarke at your visit, or give us a call.</p>
<a class="btn btn-green" href="${P.phoneLink}" data-track="call">Call ${esc(P.phone)}</a></div>`)}
</div>
${belowAverage ? `<p class="center muted" style="margin-top:24px">That's less than the national average for direct primary care, about $99 a month.</p>` : ""}
${M(`<p class="center small" style="margin-top:12px;max-width:720px;margin-inline:auto">Not covered by membership: emergency room visits, hospital stays, specialist visits and prescriptions.</p>`, "")}
</div></section>`;

const realReviews = c.reviews.filter((r) => ready(r.quote) && ready(r.name));
const reviewsSection = (title) => !realReviews.length ? "" : `<section class="section" style="padding-top:40px"><div class="wrap">
<h2 style="margin-bottom:32px">${esc(title)}</h2>
<div class="grid">${realReviews.map((r) => `<figure class="card" style="margin:0"><blockquote>"${esc(r.quote)}"</blockquote><figcaption class="small">${esc(r.name)}${ready(r.city) ? ", " + esc(r.city) : ""}</figcaption></figure>`).join("")}</div>
</div></section>`;

const faqSection = `<section id="faq" class="section" style="padding-top:40px"><div class="wrap" style="max-width:860px">
<h2 style="margin-bottom:24px">Questions, answered</h2>
${c.faq.filter((f) => ready(f.q) && ready(f.a) && (memberReady || !f.membership)).map((f, i) => `<details${i === 0 ? " open" : ""}><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("\n")}
</div></section>`;

const finalCta = (line) => `<section class="final"><div class="wrap section" style="max-width:1000px">
<h2>${esc(line)}</h2>
<p class="lead muted" style="margin:16px 0 32px">First visit ${esc($.firstVisit)}. ${M("Membership from " + esc($.individualMonthly) + " a month.", "Then " + esc($.regularVisit) + " per visit.")}</p>
<a class="btn btn-cta btn-lg" href="${L.firstVisit}" data-track="book_first_visit">Claim my ${esc($.firstVisit)} first visit</a>
</div></section>`;

const cityCards = c.cities.map((x) => `<a class="city${x.home ? " home" : ""}" href="/${x.slug}/"><b>${esc(x.name)}</b><span>${esc(x.home ? "Home office" : x.region)}</span></a>`).join("\n");

// ---------- Homepage ----------
out("index.html", `${head(
  "Kinora Medical Group | Direct primary care for all of South Carolina",
  M("Your own doctor, by text and in person. Same-day visits and one flat monthly fee with Dr. Marlon Clarke. Serving members across South Carolina.", `Your own doctor, by phone or in person. First visit ${$.firstVisit}, then ${$.regularVisit} a visit with Dr. Marlon Clarke. No insurance needed. Serving patients across South Carolina.`),
  "/"
)}
<body data-city="statewide">
${header}
<main>
<section class="hero"><div class="wrap row">
<div>
<div class="hero-byline"><img src="/assets/dr-clarke.jpg" alt="" width="48" height="48"><span><b>Dr. Marlon Clarke, MD</b><br>Your doctor at Kinora</span></div>
<span class="pill">Direct primary care for all of South Carolina</span>
<h1>${M("Your own doctor. Text them anytime. One flat monthly fee.", "Your own doctor. By phone or in person. No insurance needed.")}</h1>
<p class="lead">${M("Dr. Marlon Clarke gives his members same-day visits, his direct number, and no surprise bills.", "Dr. Marlon Clarke sees his patients by phone or in person, with upfront prices and no surprise bills.")} No insurance required. Patients from Greenville to Charleston already trust him.</p>
<div class="cta-row"><a class="btn btn-cta btn-lg" href="${L.firstVisit}" data-track="book_first_visit">Book your first visit for ${esc($.firstVisit)}</a><a href="#how" style="font-weight:600">How it works</a></div>
<p class="small" style="margin-top:16px">No insurance needed. Book online in minutes, or call ${esc(P.phone)}.</p>
</div>
<div class="hero-photo"><img class="photo" src="/assets/dr-clarke.jpg" alt="Dr. Marlon Clarke" width="704" height="701" fetchpriority="high">
${M(`<div class="msg" aria-hidden="true"><div class="small">Example member message</div><div class="bubble">Saw your labs, everything looks good. Swing by at 4 if you want to talk through it.</div></div>`, "")}</div>
</div></section>

<section class="trust"><div class="wrap"><span>Led by ${esc(P.doctor)}, former ICU physician</span><span>Open Mon to Fri 9 to 6, Sat 9 to 2</span><span>In person in Columbia, virtual statewide</span>${ready(P.googleRating) ? `<span>${esc(P.googleRating)}</span>` : ""}</div></section>

<section class="section"><div class="wrap row">
<img class="photo" src="/assets/exam-room.jpg" alt="Kinora exam room in Columbia" style="aspect-ratio:1/1;max-width:460px" loading="lazy">
<div><div class="eyebrow">Meet your doctor</div>
<h2 style="margin:10px 0 16px">${esc(P.doctor)}</h2>
<p class="lead" style="margin-bottom:16px">In the ICU, Dr. Clarke saw what happens when small problems go untreated. He founded Kinora so patients could reach a doctor early, easily, and without insurance getting in the way.</p>
<p class="lead">When you choose Kinora, he's your doctor. Not a rotating cast.</p></div>
</div></section>

<section id="benefits" class="section" style="padding-top:40px"><div class="wrap">
<h2 style="max-width:760px">Healthcare that works on your schedule, not the system's.</h2>
<p class="lead" style="margin:12px 0 44px">${M("One membership covers the care most people need all year.", "One doctor who knows you, at an upfront price.")}</p>
<div class="grid">
<div class="card"><h3>Same-day or next-day visits</h3><p class="muted">Sick today? Get seen today. No waiting weeks for an opening.</p></div>
${M(`<div class="card"><h3>Text your doctor directly</h3><p class="muted">Reach Dr. Clarke by secure message or phone. No call centers, no runaround.</p></div>`, `<div class="card"><h3>Talk to your doctor directly</h3><p class="muted">Visits with Dr. Clarke by phone or in person. No call centers, no runaround.</p></div>`)}
${M(`<div class="card"><h3>Unlimited office visits</h3><p class="muted">Come in as often as you need. No copays, no per-visit bills.</p></div>`, `<div class="card"><h3>Upfront prices</h3><p class="muted">${esc($.firstVisit)} for your first visit, then ${esc($.regularVisit)} a visit. No copays, no surprise bills.</p></div>`)}
<div class="card"><h3>Urgent care without the ER bill</h3><p class="muted">Priority scheduling for sudden illness and injuries.</p></div>
${M(`<div class="card"><h3>Minor procedures included</h3><p class="muted">Joint injections and minor stitches are part of your membership.</p></div>`, `<div class="card"><h3>Minor procedures in office</h3><p class="muted">Joint injections and minor stitches at our Columbia office.</p></div>`)}
<div class="card"><h3>Referrals and imaging handled</h3><p class="muted">We coordinate specialists and tests so you don't have to.</p></div>
</div></div></section>

<section><div class="wrap"><div class="dark row" style="gap:40px">
<div style="flex:1 1 300px"><h2 style="font-size:38px;margin-bottom:12px">${M("The difference a membership makes", "The difference your own doctor makes")}</h2><p class="muted">You pay us, not an insurance company, so your doctor's time goes to you.</p></div>
<div class="table-box" style="flex:2 1 520px"><table class="compare">
<thead><tr><th></th><th>Typical clinic</th><th class="us">Kinora</th></tr></thead>
<tbody>
<tr><td>Getting an appointment</td><td>Often weeks out</td><td>Same or next day</td></tr>
<tr><td>Time with your doctor</td><td>Rushed</td><td>Unhurried visits</td></tr>
<tr><td>Reaching your doctor</td><td>Phone tree, voicemail</td><td>${M("Text or call directly", "Call your own doctor")}</td></tr>
<tr><td>What you pay</td><td>Copays and surprise bills</td><td>${M("One flat monthly fee", "One upfront price")}</td></tr>
</tbody></table></div>
</div></div></section>

${pricingSection}

<section id="how" style="background:#fff;border-block:1px solid var(--line)"><div class="wrap section">
<h2 style="margin-bottom:40px">${M("Join in three steps", "How it works")}</h2>
<div class="grid">
${M(`<div><div class="step-n">1</div><h3>Pick your plan</h3><p class="muted">Individual or family, one monthly price.</p></div>
<div><div class="step-n">2</div><h3>Enroll online</h3><p class="muted">A short secure form. No insurance paperwork.</p></div>
<div><div class="step-n">3</div><h3>Meet your doctor</h3><p class="muted">Book your first visit and get Dr. Clarke's direct line.</p></div>`, `<div><div class="step-n">1</div><h3>Book online</h3><p class="muted">Pick a time for your ${esc($.firstVisit)} first visit. No insurance paperwork.</p></div>
<div><div class="step-n">2</div><h3>Talk by phone or come in</h3><p class="muted">Dr. Clarke calls you, or you visit our Columbia office.</p></div>
<div><div class="step-n">3</div><h3>Keep your doctor</h3><p class="muted">Book again whenever you need him, at ${esc($.regularVisit)} a visit.</p></div>`)}
</div></div></section>

<section id="cities" class="cities"><div class="wrap section">
<div class="row" style="align-items:flex-end;gap:24px 48px">
<div style="flex:1 1 520px"><div class="eyebrow">One doctor, the whole state</div>
<h2 style="margin:10px 0 12px">Dr. Clarke's patients live all over South Carolina</h2>
<p class="lead">From the Upstate to the Lowcountry, ${M("members", "patients")} see him in person in Columbia or by phone from home. Find your city.</p></div>
${ready(c.stats.citiesServed) && ready(c.stats.members) ? `<div class="stats" style="flex:0 1 auto"><div><div class="n">${esc(c.stats.citiesServed)}</div><div class="muted">SC cities served</div></div><div><div class="n">${esc(c.stats.members)}</div><div class="muted">members statewide</div></div></div>` : ""}
</div>
<div class="city-grid">${cityCards}</div>
<p style="margin-top:28px" class="muted">Don't see your town? <a href="#pricing" style="font-weight:600">You can still join from anywhere in SC.</a></p>
</div></section>

${reviewsSection("What members say")}
${faqSection}
${finalCta("Get a doctor who knows your name.")}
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
<main>
<section class="hero"><div class="wrap row">
<div>
<div class="hero-byline"><img src="/assets/dr-clarke.jpg" alt="" width="48" height="48"><span><b>Dr. Marlon Clarke, MD</b><br>Your doctor at Kinora</span></div>
<span class="pill">For ${esc(city.nearby)}</span>
<h1>${esc(city.name)}, meet your new doctor. Your first visit is ${esc($.firstVisit)}.</h1>
<p class="lead">Dr. Marlon Clarke already cares for patients across the ${esc(city.region)}. ${far ? "Talk with him by phone from home" : "See him in our downtown office or talk by phone"}, and ${M("pay one flat monthly fee after your first visit", "pay " + esc($.regularVisit) + " a visit after your first")}.</p>
<div class="cta-row"><a class="btn btn-cta btn-lg" href="${L.firstVisit}" data-track="book_first_visit">Claim my ${esc($.firstVisit)} first visit</a><a href="${P.phoneLink}" data-track="call" style="font-weight:600">or call ${esc(P.phone)}</a></div>
<p class="small" style="margin-top:16px">No insurance needed.</p>
</div>
<div class="hero-photo"><img class="photo" src="/assets/dr-clarke.jpg" alt="Dr. Marlon Clarke" width="704" height="701" fetchpriority="high"></div>
</div></section>

<section class="trust"><div class="wrap" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:32px;padding-block:56px">
<div><h3>${far ? "Care without the drive" : "Right downtown"}</h3><p class="muted">${far ? "Most visits happen by phone from home. Come to Columbia only when you want to." : "Our office is at " + esc(P.address) + ", open six days a week."}</p></div>
<div><h3>A doctor who answers</h3><p class="muted">Message Dr. Clarke directly, not a call center.</p></div>
${M(`<div><h3>One flat fee</h3><p class="muted">After your first visit, membership is ${esc($.individualMonthly)} a month, with your first month at ${esc($.individualFirstMonth)}.</p></div>`, `<div><h3>Upfront prices</h3><p class="muted">Your first visit is ${esc($.firstVisit)}, then ${esc($.regularVisit)} a visit. No insurance needed.</p></div>`)}
</div></section>
${far ? "" : `<section class="section" style="padding-bottom:0"><div class="wrap"><h2 style="margin-bottom:24px">Our downtown Columbia office</h2>
<div class="gallery"><img class="photo" src="/assets/exam-room.jpg" alt="Exam room at Kinora's Columbia office" loading="lazy"><img class="photo" src="/assets/office-1.jpg" alt="Inside Kinora's Columbia office" loading="lazy"><img class="photo" src="/assets/office-2.jpg" alt="Inside Kinora's Columbia office" loading="lazy"></div></div></section>`}

${pricingSection}
${reviewsSection(`What members near ${city.name} say`)}
${faqSection}
${finalCta("Your first visit is " + $.firstVisit + ". Your doctor is " + M("a text away.", "a phone call away."))}
</main>
${footer}`);
}

// ---------- Shop (Shopify Buy Button) ----------
const S = c.shop;
const shopReady = S.shopifyDomain && S.shopifyStorefrontToken && S.collectionId;
out("shop/index.html", `${head("Shop | Kinora Medical Group", S.intro, "/shop/")}
<body data-city="statewide">
${header}
<main class="section"><div class="wrap">
<div class="eyebrow">Kinora shop</div>
<h1 style="margin:10px 0 12px">Shop</h1>
<p class="lead" style="margin-bottom:40px">${esc(S.intro)}</p>
${shopReady ? `<div id="shopify-collection"></div>
<script src="https://sdks.shopifycdn.com/buy-button/latest/buy-button-storefront.min.js"></script>
<script>
ShopifyBuy.UI.onReady(ShopifyBuy.buildClient({ domain: ${JSON.stringify(S.shopifyDomain)}, storefrontAccessToken: ${JSON.stringify(S.shopifyStorefrontToken)} }))
  .then(function (ui) { ui.createComponent("collection", { id: ${JSON.stringify(S.collectionId)}, node: document.getElementById("shopify-collection"),
    options: { product: { styles: { button: { "background-color": "#1D7674", "border-radius": "999px" } } } } }); });
</script>` : `<div class="card shop-slot"><p class="muted">Products will appear here once the Shopify store is connected.<br>(Add the Shopify domain, Storefront token and collection ID in content.json.)</p></div>`}
</div></main>
${footer}`);

// ---------- StemWave ----------
out("stemwave/index.html", `${head("StemWave pain therapy in Columbia, SC | Kinora Medical Group", "Non-invasive shockwave therapy for chronic pain, plantar fasciitis, tendonitis and joint pain.", "/stemwave/")}
<body data-city="statewide">
${header}
<main class="section"><div class="wrap" style="max-width:900px">
<div class="eyebrow">StemWave therapy</div>
<h1 style="margin:10px 0 16px">Relief for chronic pain, without surgery or injections.</h1>
<p class="lead" style="margin-bottom:32px">StemWave uses gentle acoustic shockwaves to increase blood flow and help damaged tissue repair itself. It's used for heel pain and plantar fasciitis, knee and shoulder pain, tendonitis, and overuse injuries.</p>
<div class="grid">
<div class="card price"><h3>Single session</h3><div class="amt">$175</div><p class="muted">Try it on a minor injury.</p></div>
<div class="card price best"><span class="badge">Best value</span><h3>Recovery starter</h3><div class="amt">$470</div><p class="muted">3 sessions to kickstart healing.</p></div>
<div class="card price"><h3>Deep healing</h3><div class="amt">$1,600</div><p class="muted">10 sessions for long-term chronic pain.</p></div>
</div>
<p class="muted" style="margin-top:20px">Members save: $155 per session or $1,450 for 10.</p>
<div class="cta-row" style="margin-top:32px"><a class="btn btn-cta btn-lg" href="${L.firstVisit}" data-track="book_stemwave">Book a StemWave consult</a><a href="${P.phoneLink}" data-track="call" style="font-weight:600">Call ${esc(P.phone)}</a></div>
</div></main>
${footer}`);

// ---------- 404 ----------
out("404.html", `${head("Page not found | Kinora Medical Group", "Page not found", "/404")}
<body>${header}<main class="section center"><div class="wrap"><h1>We couldn't find that page.</h1><p class="lead" style="margin:16px 0 32px">It may have moved when we updated our site.</p><a class="btn btn-cta" href="/">Go to the homepage</a></div></main>${footer}`);

console.log("Built", 4 + c.cities.length, "pages into ./public");
