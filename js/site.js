/* ============================================================
   site.js — shared helpers used by every page.
   Exposes window.Site with: lenis smooth scroll, reveal-on-scroll,
   a reusable lightbox, and small render utilities.
   ============================================================ */
(function () {
  "use strict";

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Gallery movement is smoothed by its camera. Other document pages
  // initialize the scroll controller before this script.
  var lenis = window.__lenis || null;
  function scrollToTarget(el) {
    if (lenis) lenis.scrollTo(el, { duration: 1.2 });
    else el.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  }
  // in-page anchor links
  document.querySelectorAll('a[data-scroll]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      var id = a.getAttribute("href");
      if (!id || id[0] !== "#") return;
      var el = id === "#top" ? document.body : document.querySelector(id);
      if (!el) return;
      e.preventDefault();
      scrollToTarget(el);
    });
  });

  // Preserve the scroll position of the index when returning from a
  // section. New locations use ordinary navigation and native transitions.
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest("a[href]");
    if (!a || a.target || a.hasAttribute("download") || a.origin !== location.origin) return;
    if (a.pathname === location.pathname || a.hash) return;
    const back = a.href === document.referrer && history.length > 1;
    if (back) e.preventDefault();
    const go = () => back ? history.back() : location.assign(a.href);
    const root = document.documentElement;
    if (root.classList.contains("pt")) {
      e.preventDefault();
      root.classList.remove("pt-in");
      setTimeout(go, 185);
      setTimeout(() => root.classList.add("pt-in"), 1800);
    } else if (back) go();
  });

  /* ---------- reveal on scroll ---------- */
  function reveal(nodes) {
    nodes = [].slice.call(nodes);
    if (!("IntersectionObserver" in window)) { nodes.forEach(function (n) { n.classList.add("in"); }); return; }
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); obs.unobserve(e.target); }
      });
    }, { threshold: 0.14 });
    nodes.forEach(function (n) { obs.observe(n); });
  }

  /* ---------- current year stamps ---------- */
  [].slice.call(document.querySelectorAll('[data-year]')).forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  /* ---------- lightbox (built on demand) ----------
     items: [{src, title, meta}], returns { open(i) } */
  function createLightbox(items) {
    var lb = document.createElement("div");
    lb.className = "lightbox";
    lb.setAttribute("role", "dialog");
    lb.setAttribute("aria-modal", "true");
    lb.setAttribute("data-lenis-prevent", "");
    lb.hidden = true;
    lb.innerHTML =
      '<button class="lightbox__btn lightbox__close" aria-label="Close">&times;</button>' +
      '<button class="lightbox__btn lightbox__prev" aria-label="Previous">&#8249;</button>' +
      '<figure class="lightbox__fig"><img alt=""><figcaption></figcaption></figure>' +
      '<button class="lightbox__btn lightbox__next" aria-label="Next">&#8250;</button>';
    document.body.appendChild(lb);

    var img = lb.querySelector("img");
    var cap = lb.querySelector("figcaption");
    var idx = 0;

    function show(i) {
      idx = (i + items.length) % items.length;
      var it = items[idx];
      img.src = it.src; img.alt = it.title || "";
      cap.textContent = (it.title || "") + (it.meta ? "  ·  " + it.meta : "");
    }
    function open(i) {
      show(i); lb.hidden = false;
      requestAnimationFrame(function () { lb.classList.add("open"); });
      if (lenis) lenis.stop();
      document.addEventListener("keydown", onKey);
    }
    function close() {
      lb.classList.remove("open");
      setTimeout(function () { lb.hidden = true; img.src = ""; }, 300);
      if (lenis) lenis.start();
      document.removeEventListener("keydown", onKey);
    }
    function onKey(e) {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") show(idx + 1);
      else if (e.key === "ArrowLeft") show(idx - 1);
    }
    lb.querySelector(".lightbox__close").addEventListener("click", close);
    lb.querySelector(".lightbox__prev").addEventListener("click", function () { show(idx - 1); });
    lb.querySelector(".lightbox__next").addEventListener("click", function () { show(idx + 1); });
    lb.addEventListener("click", function (e) { if (e.target === lb) close(); });
    return { open: open };
  }

  /* ---------- helpers ---------- */
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function byDateDesc(a, b) { return (b.date || "").localeCompare(a.date || ""); }
  function prettyDate(s) {
    if (!s) return "";
    var d = new Date(s + "T00:00:00");
    if (isNaN(d)) return s;
    return d.toLocaleDateString(undefined, { month: "short", year: "numeric" });
  }

  window.Site = {
    lenis: lenis,
    reduce: reduce,
    reveal: reveal,
    scrollToTarget: scrollToTarget,
    createLightbox: createLightbox,
    el: el,
    byDateDesc: byDateDesc,
    prettyDate: prettyDate
  };
})();
