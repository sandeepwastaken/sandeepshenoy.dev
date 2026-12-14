// Shared document scrolling. Nested editors, scroll panels and full-screen
// viewers keep their own wheel handling.
(() => {
  if (!window.Lenis || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const lenis = new Lenis({
    lerp: 0.09,
    smoothWheel: true,
    prevent(element) {
      if (element.matches("textarea,select,[contenteditable],dialog")) return true;
      return (
        element !== document.body &&
        element.scrollHeight > element.clientHeight &&
        /auto|scroll/.test(getComputedStyle(element).overflowY)
      );
    },
  });
  window.__lenis = lenis;
  function frame(t) {
    lenis.raf(t);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
