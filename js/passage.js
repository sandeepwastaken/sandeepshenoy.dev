// Load in <head> so the origin is set before the first captured paint,
// including prerender activation and back/forward cache restores.
(() => {
  const root = document.documentElement;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!("onpagereveal" in window)) {
    root.classList.add("pt");
    const enter = () => root.classList.add("pt-in");
    addEventListener("pageshow", enter);
    document.addEventListener("DOMContentLoaded", enter, { once: true });
    setTimeout(enter, 800);
    return;
  }
  const key = "entryPoint";
  addEventListener("pagereveal", () => {
    root.style.removeProperty("--entry");
    try {
      const point = JSON.parse(sessionStorage.getItem(key));
      sessionStorage.removeItem(key);
      if (point && Date.now() - point.time < 5000)
        root.style.setProperty("--entry", point.x + "% " + point.y + "%");
    } catch {}
  });
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return;
    const a = e.target.closest("a[href]");
    if (!a || a.target || a.download || a.origin !== location.origin || a.pathname === location.pathname)
      return;
    const rect = a.getBoundingClientRect();
    const x = e.detail ? e.clientX : rect.x + rect.width / 2;
    const y = e.detail ? e.clientY : rect.y + rect.height / 2;
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({ x: (100 * x) / innerWidth, y: (100 * y) / innerHeight, time: Date.now() }),
      );
    } catch {}
  });
})();
