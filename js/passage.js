// Record only an ordinary click. No page is mounted underneath the pointer.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement;
  const key = "entryPoint";
  const route = (path) => path.replace(/\/(?:index\.html)?$/, "");
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return;
    const a = e.target.closest("a[href]");
    if (
      !a ||
      a.target ||
      a.hasAttribute("download") ||
      a.origin !== location.origin ||
      a.pathname === location.pathname
    )
      return;
    const rect = a.getBoundingClientRect();
    const x = e.detail ? e.clientX : rect.x + rect.width / 2;
    const y = e.detail ? e.clientY : rect.y + rect.height / 2;
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({ x: x / innerWidth, y: y / innerHeight, path: a.pathname, time: Date.now() }),
      );
    } catch {}
  });
  function reveal({ viewTransition }) {
    let x = 0.5,
      y = 0.5,
      clicked = false;
    try {
      const point = JSON.parse(sessionStorage.getItem(key));
      sessionStorage.removeItem(key);
      // Older tabs stored percentages without a path. The next release
      // stored fractions but linked to directories without trailing slashes.
      if (point && Date.now() - point.time < 5000 &&
          (!point.path || route(point.path) === route(location.pathname))) {
        const scale = point.path ? 1 : 100;
        if (point.x >= 0 && point.x <= scale && point.y >= 0 && point.y <= scale) {
          clicked = true;
          x = point.x / scale;
          y = point.y / scale;
        }
      }
    } catch {}
    // Pre-transition pages and storage-restricted browsers send no point.
    // In that case expand from the center only on internal navigation.
    if (!viewTransition && !clicked) {
      const nav = performance.getEntriesByType("navigation")[0];
      if (nav?.type !== "navigate" || !document.referrer.startsWith(location.origin + "/")) return;
    }
    // Expand just far enough to cover the most distant corner.
    const reach = Math.hypot(innerWidth * Math.max(x, 1 - x), innerHeight * Math.max(y, 1 - y));
    root.style.setProperty("--entry", 100 * x + "% " + 100 * y + "%");
    root.style.setProperty("--reach", Math.ceil(reach + 2) + "px");
    // If the browser skips the cross-document capture, still expand the
    // incoming page from the same click. Never replay it on a reload.
    function fallback() {
      if (!Element.prototype.animate) return;
      if (!document.body) {
        document.addEventListener("DOMContentLoaded", fallback, { once: true });
        return;
      }
      const origin = innerWidth * x + "px " + (scrollY + innerHeight * y) + "px";
      document.body.animate(
        [
          { clipPath: "circle(0px at " + origin + ")" },
          { clipPath: "circle(" + Math.ceil(reach + 2) + "px at " + origin + ")" },
        ],
        { duration: 720, easing: "cubic-bezier(.32,.03,.16,1)" },
      );
    }
    if (!viewTransition) return fallback();
    viewTransition.ready.catch(fallback);
    root.classList.add("arriving");
    viewTransition.finished.finally(() => root.classList.remove("arriving"));
  }
  if ("onpagereveal" in window) addEventListener("pagereveal", reveal);
  else {
    document.addEventListener("DOMContentLoaded", reveal, { once: true });
    addEventListener("pageshow", (event) => {
      if (event.persisted) reveal(event);
    });
  }
})();
