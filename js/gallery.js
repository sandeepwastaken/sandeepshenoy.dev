const pieces = window.SITE.gallery;
const $ = (id) => document.getElementById(id);
const canvas = $("galleryCanvas"),
  modal = $("artView"),
  photo = $("artPhoto"),
  pane = $("artPane");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const bay = 6,
  last = pieces.length - 1;
const num = (i) => String(i + 1).padStart(2, "0");
const mounts = [];
const S = { current: 0, selected: 0, track: 1, start: -0.47, zoom: false, inspector: null };
const wrap = (i) => (i + pieces.length) % pieces.length;
function show(i) {
  const dir = modal.open ? Math.sign(i - S.selected) : 0;
  S.selected = wrap(i);
  const p = pieces[S.selected];
  photo.src = p.preview || p.src;
  photo.alt = p.title;
  $("artTitle").textContent = p.title;
  $("artInfo").textContent = [p.medium, p.year].join(" · ");
  $("artCount").textContent = num(S.selected) + " / " + num(last);
  setZoom(false);
  if (!modal.open) modal.showModal();
  if (mounts[S.selected]) S.inspector.open(mounts[S.selected], dir);
  else pane.classList.remove("inspect");
}
function setZoom(on) {
  S.zoom = on;
  pane.classList.toggle("zoomed", S.zoom);
  $("artZoom").textContent = S.zoom ? "Fit" : "Zoom in";
  if (on) {
    if (pieces[S.selected].preview) photo.src = pieces[S.selected].src;
    pane.scrollLeft = (pane.scrollWidth - pane.clientWidth) / 2;
    pane.scrollTop = (pane.scrollHeight - pane.clientHeight) / 2;
  } else {
    pane.scrollTo(0, 0);
    S.inspector?.fit();
  }
}
$("artZoom").onclick = photo.onclick = () => setZoom(!S.zoom);
const dismiss = () => (S.inspector && pane.classList.contains("inspect") ? S.inspector.close() : modal.close());
$("artClose").onclick = dismiss;
modal.oncancel = (e) => {
  e.preventDefault();
  dismiss();
};
$("artPrev").onclick = () => show(S.selected - 1);
$("artNext").onclick = () => show(S.selected + 1);
modal.onclick = (e) => {
  if (e.target === pane || e.target === modal) dismiss();
};
let drag;
photo.ondragstart = () => false;
photo.onpointerdown = (e) => {
  if (!S.zoom || e.pointerType !== "mouse") return;
  drag = [e.clientX + pane.scrollLeft, e.clientY + pane.scrollTop];
  photo.setPointerCapture(e.pointerId);
};
photo.onpointermove = (e) => {
  if (!drag) return;
  const left = drag[0] - e.clientX,
    top = drag[1] - e.clientY;
  if (Math.hypot(left - pane.scrollLeft, top - pane.scrollTop) > 2) drag.moved = true;
  pane.scrollTo(left, top);
};
photo.onpointerup = () => {
  if (drag?.moved) {
    const suppress = (e) => e.stopImmediatePropagation();
    photo.addEventListener("click", suppress, { capture: true, once: true });
    setTimeout(() => photo.removeEventListener("click", suppress, true), 0);
  }
  drag = null;
};
photo.onpointercancel = () => (drag = null);
function go(i) {
  const pct = (Math.min(last, Math.max(-1, i)) - S.start) / (last - S.start);
  scrollTo({ top: Math.max(0, pct) * S.track, behavior: reduce ? "instant" : "smooth" });
}
$("viewArt").onclick = () => show(Math.max(S.current, 0));
$("bayPrev").onclick = () => go(S.current - 1);
$("bayNext").onclick = () => go(S.current + 1);
addEventListener("keydown", (e) => {
  const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (d) {
    e.preventDefault();
    modal.open ? show(S.selected + d) : go(S.current + d);
  }
});

const ui = { S, pieces, $, canvas, modal, pane, photo, reduce, bay, last, num, mounts, show, setZoom, go };
// Without a usable GPU the same hall is laid out from pictures of itself.
async function flat() {
  S.flat = true;
  mounts.length = 0;
  const { hall } = await import("./hall.js?v=06cf9ecbd0");
  hall(ui);
}
// Give the page its real length now, so a restored scroll position lands
// where it was left even before the room exists.
S.start = innerWidth / innerHeight < 0.95 ? -1 : -0.47;
S.track = Math.round((last - S.start) * (S.start === -1 ? 570 : 860));
$("scrollSpacer").style.setProperty("--gallery-track", S.track + "px");
window.Room.enter({
  canvas,
  build: async () => (await import("./gallery-room.js?v=e83fbe8a70")).build(ui),
  flat,
});
