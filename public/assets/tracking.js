/*
  Ad tracking for kinoramedical.com
  ---------------------------------
  1. Paste your IDs below (leave blank to turn a tracker off).
  2. Any link or button with data-track="something" sends an event
     to Google Analytics and the Meta (Facebook/Instagram) pixel when clicked.
  3. UTM tags from your ads (?utm_source=...) are remembered and added to
     the signup and booking links, so you can see which ads bring patients.
*/
const GA4_ID = "";        // e.g. "G-XXXXXXXXXX"  (Google Analytics 4)
const META_PIXEL_ID = ""; // e.g. "123456789012345"

(function () {
  if (GA4_ID) {
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA4_ID;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag("js", new Date());
    gtag("config", GA4_ID);
  }
  if (META_PIXEL_ID) {
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
    n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
    document,'script','https://connect.facebook.net/en_US/fbevents.js');
    fbq("init", META_PIXEL_ID);
    fbq("track", "PageView");
  }

  // Remember ad campaign tags for this visit.
  const params = new URLSearchParams(location.search);
  const utm = {};
  for (const [k, v] of params) if (k.startsWith("utm_")) utm[k] = v;
  if (Object.keys(utm).length) sessionStorage.setItem("kinora_utm", JSON.stringify(utm));
  const saved = JSON.parse(sessionStorage.getItem("kinora_utm") || "{}");

  document.addEventListener("click", function (e) {
    const el = e.target.closest("[data-track]");
    if (!el) return;
    const name = el.getAttribute("data-track");
    const city = document.body.dataset.city || "statewide";
    if (window.gtag) gtag("event", name, { city: city, ...saved });
    if (window.fbq) fbq("trackCustom", name, { city: city });
    if (window.fbq && name === "join_membership") fbq("track", "Lead", { city: city });
    if (window.fbq && name === "book_first_visit") fbq("track", "Schedule", { city: city });
  });

  // Add campaign tags to outgoing signup/booking links.
  if (Object.keys(saved).length) {
    document.querySelectorAll("a[data-track][href^='http']").forEach(function (a) {
      const u = new URL(a.href);
      for (const k in saved) u.searchParams.set(k, saved[k]);
      a.href = u.toString();
    });
  }
})();
