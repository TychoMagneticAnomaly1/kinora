/* Small page behaviors. The site works without this file. */
(function () {
  // Phone bar: hide it while the main Book button at the top is on screen, so there aren't two at once.
  const bar = document.querySelector(".phone-bar");
  const top = document.querySelector("main .actions");
  if (bar && top && "IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      bar.classList.toggle("is-hidden", entries[0].isIntersecting);
    }).observe(top);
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
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
