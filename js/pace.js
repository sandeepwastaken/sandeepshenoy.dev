// One quality level shared by every page in the tab. 0 is full detail, 1 is
// light, 2 is the least a slow machine has to draw. It starts from what the
// browser reports and only ever drops, when frames really arrive late.
window.Pace = (() => {
  const key = "pace";
  const asked = new URLSearchParams(location.search).get("pace");
  const cores = navigator.hardwareConcurrency || 8,
    memory = navigator.deviceMemory || 8;
  let level = cores <= 2 || memory <= 2 ? 2 : cores <= 4 || memory <= 4 ? 1 : 0;
  try {
    level = Math.max(level, +sessionStorage.getItem(key) || 0);
  } catch {}
  if (asked !== null) level = Math.min(2, Math.max(0, +asked || 0));
  const listeners = [];
  function lower(to) {
    to = Math.min(2, to);
    if (asked !== null || to <= level) return;
    level = to;
    try {
      sessionStorage.setItem(key, level);
    } catch {}
    listeners.forEach((fn) => fn(level));
  }
  // Drivers that rasterize on the CPU answer to the WebGL API but spend
  // whole frames on one triangle. Treat them as having no GPU.
  const software = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;
  function slowContext(gl) {
    try {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      return software.test(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    } catch {
      return false;
    }
  }
  // Judge the middle of a window of frames, so one hitch from decoding an
  // image or opening a menu never costs detail. Screens capped at 30Hz by a
  // battery saver stop at the light level.
  let gaps = [],
    before = 0,
    settled = 0;
  function watch(now) {
    requestAnimationFrame(watch);
    const gap = now - before;
    before = now;
    if (api.held || document.hidden || gap > 400 || document.documentElement.classList.contains("arriving")) {
      gaps.length = 0;
      settled = now + 1200;
      return;
    }
    if (now < settled) return;
    gaps.push(gap);
    if (gaps.length < 48) return;
    gaps.sort((a, b) => a - b);
    const typical = gaps[24];
    gaps.length = 0;
    if (typical > 38) lower(level + 1);
    else if (typical > 25) lower(1);
    if (level < 2) settled = now + 1500;
  }
  addEventListener("load", () => {
    settled = performance.now() + 1800;
    requestAnimationFrame(watch);
  });
  const api = {
    held: false,      // a page that minds its own speed says so here
    get level() {
      return level;
    },
    lower,
    slowContext,
    changed: (fn) => listeners.push(fn),
  };
  return api;
})();
