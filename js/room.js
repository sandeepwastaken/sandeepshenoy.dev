// How the 3D rooms open. The page arrives with a still of the first view, so
// the circle has something finished to reveal. The scene is built after it
// has landed and then fades in on top, in register with the still. If there
// is no usable GPU, or it goes away, the page's flat version takes over.
window.Room = (() => {
  const root = document.documentElement;
  async function landed() {
    // pagereveal has run by the first frame, so the class can be trusted.
    await new Promise((r) => (document.hidden ? setTimeout(r, 60) : requestAnimationFrame(r)));
    if (root.classList.contains("arriving"))
      await new Promise((r) => {
        addEventListener("arrived", r, { once: true });
        setTimeout(r, 2500);
      });
    // Let the page that just appeared paint once before the work starts.
    await new Promise((r) => setTimeout(r, 40));
  }
  function usable() {
    if (new URLSearchParams(location.search).has("flat")) return false;
    const gl = document
      .createElement("canvas")
      .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    const slow = window.Pace?.slowContext(gl);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !slow;
  }
  async function enter({ canvas, build, flat }) {
    await landed();
    let gone = false;
    const leave = async () => {
      if (gone) return;
      gone = true;
      root.classList.add("room-flat");
      root.classList.remove("room-ready");
      await flat();
    };
    if (!usable()) return leave();
    canvas.addEventListener("webglcontextlost", leave);
    try {
      await build();
      if (!gone) requestAnimationFrame(() => requestAnimationFrame(() => !gone && root.classList.add("room-ready")));
    } catch (error) {
      console.warn(error);
      leave();
    }
  }
  return { enter };
})();
