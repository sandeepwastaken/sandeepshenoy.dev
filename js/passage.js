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
    if (!viewTransition && !clicked) {
      root.classList.remove("closed", "arriving");
      return;
    }
    // Expand just far enough to cover the most distant corner.
    const reach = Math.hypot(innerWidth * Math.max(x, 1 - x), innerHeight * Math.max(y, 1 - y));
    root.style.setProperty("--entry", 100 * x + "% " + 100 * y + "%");
    root.style.setProperty("--reach", Math.ceil(reach + 2) + "px");
    if (viewTransition) {
      // A browser that gives up on the capture has already shown the page.
      // Leave it there: hiding it again to play the circle is a flash.
      viewTransition.ready.catch(() => {});
      root.classList.add("arriving");
      viewTransition.finished.finally(arrive);
      return;
    }
    const open = () => {
      const origin = innerWidth * x + "px " + (scrollY + innerHeight * y) + "px";
      root.classList.add("arriving");
      root.classList.remove("closed");
      const circle = (r) => ({ clipPath: "circle(" + r + "px at " + origin + ")" });
      const run = document.body.animate([circle(0), circle(Math.ceil(reach + 2))], {
        duration: 720,
        easing: "cubic-bezier(.4,0,.16,1)",
      });
      run.finished.catch(() => {}).then(arrive);
    };
    if (document.readyState === "loading") addEventListener("DOMContentLoaded", open, { once: true });
    else open();
  }
  // Rooms wait for this before they start heavy work.
  function arrive() {
    root.classList.remove("arriving");
    dispatchEvent(new Event("arrived"));
  }
  const native = "onpagereveal" in window && window.CSSViewTransitionRule;
  if (native) addEventListener("pagereveal", (e) => e.viewTransition && reveal(e));
  else {
    let point;
    try {
      point = JSON.parse(sessionStorage.getItem(key));
    } catch {}
    if (Element.prototype.animate && point && Date.now() - point.time < 5000) {
      root.classList.add("closed", "arriving");
      reveal({});
      // Whatever goes wrong, never leave the page behind a closed circle.
      setTimeout(() => root.classList.remove("closed"), 2500);
    }
  }
})();
