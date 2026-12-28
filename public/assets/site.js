/* Small page behaviors. The site works without this file. */
(function () {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = function (s, el) { return (el || document).querySelector(s); };
  const $$ = function (s, el) { return Array.from((el || document).querySelectorAll(s)); };

  // The Book button in the header, and the bar on phones, show only once the main Book button is off screen.
  const bar = $(".phone-bar"), header = $("header.site"), top = $("main .actions");
  if (top) {
    new IntersectionObserver(function (entries) {
      bar.classList.toggle("is-hidden", entries[0].isIntersecting);
      header.classList.toggle("is-quiet", entries[0].isIntersecting);
    }).observe(top);
  }

  // ---- The sentence: "I live in [city] and want to see Dr. Clarke [by phone]" ----
  const city = $("#city"), visit = $("#visit"), stage = $(".stage");
  if (city) {
    const mini = $(".mini-map"), line = $(".call-line"), to = $(".mini-map .to"), from = $(".mini-map .from");
    const x0 = +from.getAttribute("cx"), y0 = +from.getAttribute("cy");

    // The new word rolls in from below while the old one leaves upward.
    const roll = function (select) {
      const box = select.parentElement.querySelector(".blank-word"), text = select.selectedOptions[0].text;
      const old = box.lastElementChild;
      if (old.textContent === text) return;
      while (box.children.length > 1) box.firstElementChild.remove();
      const word = document.createElement("span");
      word.textContent = text;
      box.append(word);
      if (calm) { old.remove(); return; }
      old.style.position = "absolute"; // it stops taking up space right away
      const ease = "cubic-bezier(.23,1,.32,1)";
      word.animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 420, easing: ease });
      old.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(-60%)", opacity: 0 }], { duration: 200, easing: ease })
        .finished.then(function () { old.remove(); }, function () {});
    };

    const drawCall = function () {
      const o = city.selectedOptions[0], x = +o.dataset.x, y = +o.dataset.y, far = x !== x0 || y !== y0;
      const bend = Math.hypot(x - x0, y - y0) * 0.22;
      mini.classList.toggle("is-away", visit.value === "person");
      line.setAttribute("d", far ? "M" + x0 + " " + y0 + "Q" + (x + x0) / 2 + " " + ((y + y0) / 2 - bend) + " " + x + " " + y : "");
      to.setAttribute("cx", x); to.setAttribute("cy", y);
      if (calm || !far) return;
      line.getAnimations().concat(to.getAnimations()).forEach(function (a) { a.cancel(); });
      line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 700, easing: "cubic-bezier(.77,0,.175,1)" });
      to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 520, fill: "backwards" });
    };

    const show = function () { roll(city); roll(visit); stage.dataset.visit = visit.value; drawCall(); };

    // The choice is kept in the address, so a shared link opens the same way. Ad tags in the address stay.
    const asked = new URLSearchParams(location.search);
    const has = function (select, value) { return value && $$("option", select).some(function (o) { return o.value === value; }); };
    const chosen = has(city, asked.get("city")) || has(visit, asked.get("visit"));
    if (has(city, asked.get("city"))) city.value = asked.get("city");
    if (has(visit, asked.get("visit"))) visit.value = asked.get("visit");

    // On the homepage the city changes a few times by itself, until someone touches the page.
    let timer = 0;
    const stop = function () { clearInterval(timer); timer = 0; };
    const tour = (document.body.dataset.rotate || "").split(",").filter(Boolean);
    if (tour.length && !calm && !chosen) {
      timer = setInterval(function () {
        if (document.hidden) return;
        city.value = tour.shift();
        show();
        if (!tour.length) stop();
      }, 1900);
      ["pointerdown", "keydown", "focusin"].forEach(function (t) { addEventListener(t, stop, { once: true }); });
    }

    [city, visit].forEach(function (select) {
      select.addEventListener("change", function () {
        stop();
        show();
        const u = new URL(location.href);
        u.searchParams.set("city", city.value);
        u.searchParams.set("visit", visit.value);
        history.replaceState(null, "", u);
      });
    });
    show();
  }

  // ---- Services: one photo open at a time ----
  $$(".gallery").forEach(function (gallery) {
    const open = function (item) {
      $$("li", gallery).forEach(function (li) {
        li.classList.toggle("is-open", li === item);
        $("button", li).setAttribute("aria-expanded", String(li === item));
      });
    };
    $$("li", gallery).forEach(function (li) { $("button", li).addEventListener("click", function () { open(li); }); });
  });

  // ---- Prices: visits this year, and what they add up to ----
  const counter = $(".counter");
  if (counter) {
    const first = +counter.dataset.first, after = +counter.dataset.after;
    const shown = $(".visits", counter), total = $(".total", counter), buttons = $$("button", counter);
    let visits = +shown.textContent;
    // Each digit is a strip of 0 to 9 that slides to the right number.
    const strip = "<span>" + Array.from({ length: 10 }, function (_, n) { return "<i>" + n + "</i>"; }).join("") + "</span>";
    const write = function () {
      const text = "$" + (first + after * (visits - 1)).toLocaleString("en-US");
      shown.textContent = visits;
      total.setAttribute("aria-label", text);
      const shape = text.replace(/\d/g, "0");
      if (total.dataset.shape !== shape) {
        total.dataset.shape = shape;
        total.innerHTML = Array.from(text, function (ch) { return /\d/.test(ch) ? '<span class="digit" aria-hidden="true">' + strip + "</span>" : '<span aria-hidden="true">' + ch + "</span>"; }).join("");
      }
      const digits = text.replace(/\D/g, "");
      $$(".digit > span", total).forEach(function (el, i) { el.style.setProperty("--n", digits[i]); });
      buttons[0].disabled = visits <= 1;
      buttons[1].disabled = visits >= 12;
    };
    counter.addEventListener("click", function (e) {
      const b = e.target.closest("[data-step]");
      if (!b) return;
      visits = Math.min(12, Math.max(1, visits + +b.dataset.step));
      write();
    });
    write();
  }

  // ---- Opening hours: today, and open or closed right now in Columbia ----
  const week = $(".week");
  if (week) {
    const parts = {};
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", hour: "numeric", minute: "numeric", hourCycle: "h23" })
      .formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
    const days = $$("li", week), today = days.findIndex(function (d) { return d.dataset.day === parts.weekday; });
    const now = +parts.hour + parts.minute / 60, t = days[today];
    const clock = function (h) { return (h % 12 || 12) + (h < 12 ? " AM" : " PM"); };
    let text;
    if (t.dataset.open && now >= +t.dataset.open && now < +t.dataset.close) text = "Open until " + clock(+t.dataset.close);
    else {
      let n = t.dataset.open && now < +t.dataset.open ? 0 : 1;
      while (!days[(today + n) % 7].dataset.open) n++;
      const next = days[(today + n) % 7];
      text = "Closed, opens " + (n === 0 ? "today" : n === 1 ? "tomorrow" : next.dataset.day) + " at " + clock(+next.dataset.open);
    }
    $(".open-now").textContent = text;
    t.classList.add("is-today");
    days.forEach(function (d, i) { d.style.setProperty("--d", i); });
    if (!calm && week.getBoundingClientRect().top > innerHeight) {
      week.classList.add("is-waiting");
      const seen = new IntersectionObserver(function (e) {
        if (!e[0].isIntersecting) return;
        week.classList.add("is-drawing");
        week.classList.remove("is-waiting");
        seen.disconnect();
      }, { threshold: 0.4 });
      seen.observe(week);
    }
  }

  // Phone menu: close it after a link is tapped, or when Escape is pressed.
  const menu = document.querySelector(".menu-small");
  if (menu) {
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) menu.open = false; });
    menu.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { menu.open = false; menu.querySelector("summary").focus(); }
    });
  }

  const map = document.querySelector(".map");
  if (!map) return;

  // Draw the lines from Columbia the first time the map scrolls into view.
  if (!calm && "IntersectionObserver" in window && map.getBoundingClientRect().top > innerHeight) {
    map.classList.add("is-waiting");
    const seen = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      map.classList.remove("is-waiting");
      map.classList.add("is-drawing");
      seen.disconnect();
    }, { threshold: 0.3 });
    seen.observe(map);
  }

  // Pointing at a city in the list lights up the same city on the map, and the other way around.
  const section = map.closest("section");
  const light = function (e) {
    const el = e.target.closest("[data-city]");
    const city = (e.type === "pointerover" || e.type === "focusin") && el ? el.dataset.city : "";
    section.querySelectorAll("[data-city]").forEach(function (x) {
      x.classList.toggle("is-lit", x.dataset.city === city);
    });
  };
  ["pointerover", "pointerout", "focusin", "focusout"].forEach(function (t) { section.addEventListener(t, light); });
})();
