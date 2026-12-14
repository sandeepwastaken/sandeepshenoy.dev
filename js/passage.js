// Record only an ordinary click. No page is mounted underneath the pointer.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement;
  if (!("onpagereveal" in window)) {
    root.classList.add("pt");
    return;
  }
  const key = "entryPoint";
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
  addEventListener("pagereveal", ({ viewTransition }) => {
    let x = 0.5,
      y = 0.5;
    try {
      const point = JSON.parse(sessionStorage.getItem(key));
      sessionStorage.removeItem(key);
      if (point?.path === location.pathname && Date.now() - point.time < 5000) {
        x = point.x;
        y = point.y;
      }
    } catch {}
    if (!viewTransition) return;
    // Expand just far enough to cover the most distant corner.
    const reach = Math.hypot(innerWidth * Math.max(x, 1 - x), innerHeight * Math.max(y, 1 - y));
    root.style.setProperty("--entry", 100 * x + "% " + 100 * y + "%");
    root.style.setProperty("--reach", Math.ceil(reach + 2) + "px");
    root.classList.add("arriving");
    viewTransition.finished.finally(() => root.classList.remove("arriving"));
  });
})();
