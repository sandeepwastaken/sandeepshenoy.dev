import * as T from "three";
import { moulding } from "./moulding.js?v=68d2ab4f56";
import { suspend } from "./suspension.js?v=ea502f0bb9";
import { viewer } from "./art-viewer.js?v=f4a4293c4d";
import { garden } from "./garden.js?v=c0c1e4f44f";
import { valley } from "./valley.js?v=f5ccdd8960";
import { surface, glowTexture, seed } from "./materials.js?v=742c692553";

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
let inspector;
let current = 0,
  selected = 0,
  track,
  start,
  x,
  target,
  zoom = false;
const wrap = (i) => (i + pieces.length) % pieces.length;
function show(i) {
  const dir = modal.open ? Math.sign(i - selected) : 0;
  selected = wrap(i);
  const p = pieces[selected];
  photo.src = p.preview || p.src;
  photo.alt = p.title;
  $("artTitle").textContent = p.title;
  $("artInfo").textContent = [p.medium, p.year].join(" · ");
  $("artCount").textContent = num(selected) + " / " + num(last);
  setZoom(false);
  if (!modal.open) modal.showModal();
  if (mounts[selected]) inspector.open(mounts[selected], dir);
  else pane.classList.remove("inspect");
}
function setZoom(on) {
  zoom = on;
  pane.classList.toggle("zoomed", zoom);
  $("artZoom").textContent = zoom ? "Fit" : "Zoom in";
  if (on) {
    if (pieces[selected].preview) photo.src = pieces[selected].src;
    pane.scrollLeft = (pane.scrollWidth - pane.clientWidth) / 2;
    pane.scrollTop = (pane.scrollHeight - pane.clientHeight) / 2;
  } else {
    pane.scrollTo(0, 0);
    inspector?.fit();
  }
}
$("artZoom").onclick = photo.onclick = () => setZoom(!zoom);
const dismiss = () => (inspector && pane.classList.contains("inspect") ? inspector.close() : modal.close());
$("artClose").onclick = dismiss;
modal.oncancel = (e) => {
  e.preventDefault();
  dismiss();
};
$("artPrev").onclick = () => show(selected - 1);
$("artNext").onclick = () => show(selected + 1);
modal.onclick = (e) => {
  if (e.target === pane || e.target === modal) dismiss();
};
let drag;
photo.ondragstart = () => false;
photo.onpointerdown = (e) => {
  if (!zoom || e.pointerType !== "mouse") return;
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
  const pct = (Math.min(last, Math.max(-1, i)) - start) / (last - start);
  scrollTo({ top: Math.max(0, pct) * track, behavior: reduce ? "instant" : "smooth" });
}
$("viewArt").onclick = () => show(Math.max(current, 0));
$("bayPrev").onclick = () => go(current - 1);
$("bayNext").onclick = () => go(current + 1);
addEventListener("keydown", (e) => {
  const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (d) {
    e.preventDefault();
    modal.open ? show(selected + d) : go(current + d);
  }
});

function build() {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(45, 1, 0.1, 100);
  const sky = valley();
  scene.add(sky.screen);
  const sun = new T.DirectionalLight(0xffde9e, 2.45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, bottom: -7, top: 7, near: 0.1, far: 35 });
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.00018;
  scene.add(sun, sun.target, new T.HemisphereLight(0xffebd6, 0xd89e88, 1.42));
  const fill = new T.DirectionalLight(0xffebd3, 0.94);
  fill.position.set(5, 4, 7);
  scene.add(fill);
  const wind = garden(scene, bay, pieces.length);
  const loader = new T.TextureLoader(),
    frames = [];
  const brass = new T.MeshStandardMaterial({ color: 0xf7c779, metalness: 0.29, roughness: 0.32 });
  const walnut = surface("wood", 0x794325);
  walnut.vertexColors = true;
  const liner = new T.MeshStandardMaterial({ color: 0x382218, roughness: 0.73 });
  const paper = new T.MeshStandardMaterial({ color: 0xfff1d8 });
  const suspension = [];
  inspector = viewer(modal, pane, camera, reduce, setZoom);
  let dirty = true;
  const requested = new Set();
  function loadPiece(i) {
    const piece = pieces[i];
    if (!piece || requested.has(i)) return;
    requested.add(i);
    const url = piece.preview || piece.src;
    const image = $("openingWork");
    // Reuse the decoded first image so its frame and materials compile
    // with the room, before the first transition animation frame.
    if (i === 0 && image.naturalWidth && image.getAttribute("src") === url) {
      const map = new T.Texture(image);
      map.needsUpdate = true;
      hang(map);
    } else {
      loader.load(url, hang, undefined, () => {
        $("galleryLoading").textContent = "Artwork unavailable";
      });
    }
    function hang(map) {
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      const ar = map.image.naturalWidth / map.image.naturalHeight;
      const w = Math.min(2.74, 2.32 * ar),
        h = w / ar;
      const center = 2.04;
      const mount = new T.Group();
      mount.position.set(i * bay, center, 0);
      mount.userData = { width: w + 0.46, height: h + 0.46 };
      scene.add(mount);
      mounts[i] = mount;
      function slab(width, height, z, material, depth) {
        const m = new T.Mesh(new T.BoxGeometry(width, height, depth), material);
        m.position.z = z;
        mount.add(m);
        if (depth > 0.1) m.castShadow = true;
        return m;
      }
      const settle = suspend(scene, mount, w, h, center, brass, i * 1.65);
      settle(0, 0, 0);
      suspension.push(settle);
      const rail = new T.Mesh(moulding(w + 0.46, h + 0.46, i), walnut);
      rail.castShadow = true;
      mount.add(rail);
      slab(w + 0.3, h + 0.3, 0, liner, 0.16);
      slab(w + 0.29, h + 0.29, 0.086, brass, 0.022);
      slab(w + 0.266, h + 0.266, 0.095, paper, 0.012);
      slab(w + 0.024, h + 0.024, 0.103, liner, 0.01);
      const art = slab(w, h, 0.115, new T.MeshBasicMaterial({ map }), 0.01);
      art.userData.index = i;
      frames.push(art);
      if (i === 0) {
        // A cold load can push the reveal past an ordinary idle callback.
        // Never compile a second WebGL context while the circle is opening.
        const warm = () => {
          if (document.documentElement.classList.contains("arriving")) {
            setTimeout(warm, 180);
            return;
          }
          if (window.requestIdleCallback)
            requestIdleCallback(() => inspector.prepare(mount), { timeout: 1100 });
          else inspector.prepare(mount);
        };
        setTimeout(warm, 1100);
      }
      if (modal.open && i === selected && !zoom) inspector.open(mount, 0);
      $("galleryLoading").classList.add("is-hidden");
      dirty = true;
    }
  }
  // Reserve the reveal for the opening bay. A fast scroll or a history
  // restore prioritises the visible artwork, even before preloading finishes.
  loadPiece(0);
  pieces.forEach((_, i) => {
    if (i) setTimeout(() => loadPiece(i), 810 + i * 140);
  });
  const rng = seed(124),
    pos = [];
  for (let i = 0; i < 380; i++) pos.push((rng() - 0.5) * 16, rng() * 5, rng() * 4);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  const pollen = new T.Points(
    geo,
    new T.PointsMaterial({
      color: 0xffdc83,
      size: 0.044,
      map: glowTexture(),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(pollen);
  const ray = new T.Raycaster();
  function hit(e) {
    ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, camera);
    return ray.intersectObjects(frames, false)[0]?.object;
  }
  canvas.onclick = (e) => {
    const piece = hit(e);
    if (piece) show(piece.userData.index);
  };
  canvas.onpointermove = (e) => (canvas.style.cursor = hit(e) ? "zoom-in" : "");
  addEventListener("materialready", () => {
    dirty = true;
  });
  function resize() {
    const ar = innerWidth / innerHeight;
    start = ar < 0.95 ? -1 : -0.47;
    track = Math.round((last - start) * (ar < 0.95 ? 570 : 860));
    $("scrollSpacer").style.setProperty("--gallery-track", track + "px");
    camera.aspect = ar;
    camera.fov = (2 * Math.atan(Math.max(4.92, 3.8 / ar) / 12) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, ar < 0.95 ? 1.4 : 1.65));
    renderer.setSize(innerWidth, innerHeight);
    sky.resize(ar);
    target = start + (last - start) * Math.min(1, scrollY / track);
    x = target;
    dirty = true;
  }
  addEventListener("resize", resize);
  resize();
  let lastShadow = -1,
    then = 0,
    elapsed = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (modal.open || document.hidden) return;
    const dt = Math.min(0.1, (now - then) * 0.001);
    const pct = T.MathUtils.clamp(scrollY / track, 0, 1);
    target = start + (last - start) * pct;
    if (target > start + 0.01) {
      loadPiece(Math.round(target));
      loadPiece(Math.ceil(target) + 1);
    }
    const moving = Math.abs(x - target) > 0.0001;
    if (
      !dirty &&
      !moving &&
      (reduce || dt < 0.033 || document.documentElement.classList.contains("arriving"))
    )
      return;
    then = now;
    const prior = x;
    x = reduce || !moving ? target : T.MathUtils.damp(x, target, 8, dt);
    const intro = T.MathUtils.smoothstep(x / start, 0, 1);
    const cx = x * bay;
    camera.position.set(cx, 1.92, 6 + intro * 0.45);
    camera.lookAt(cx, 2.04, 0);
    if (!reduce) elapsed += dt;
    const speed = reduce ? 0 : ((x - prior) * bay) / Math.max(dt, 0.001);
    wind(elapsed, speed, dt);
    if (!reduce) for (const update of suspension) update(elapsed, dt, speed);
    sky.render(renderer, (x - start) / (last - start), elapsed);
    sun.position.set(cx - 6, 6, -8);
    sun.target.position.set(cx, 0, 0);
    renderer.shadowMap.needsUpdate = dirty || moving || elapsed - lastShadow > 0.095;
    if (renderer.shadowMap.needsUpdate) lastShadow = elapsed;
    renderer.shadowMap.autoUpdate = false;
    if (reduce) now = 0;
    pollen.position.set(cx, 0.16 * Math.sin(now * 0.0007), 0);
    pollen.rotation.z = 0.028 * Math.sin(now * 0.00045);
    const index = Math.round(Math.max(0, x));
    current = intro > 0.46 ? -1 : index;
    $("galleryIntro").classList.toggle("is-dimmed", current >= 0);
    $("viewArt").hidden = current < 0;
    $("bayPrev").disabled = current < 0;
    $("bayNext").disabled = current === last;
    const count = (current < 0 ? "00" : num(current)) + " / " + num(last);
    if ($("bayCount").textContent !== count) $("bayCount").textContent = count;
    const label = pieces[index].title + "  ↗";
    if ($("viewArt").textContent !== label) $("viewArt").textContent = label;
    $("galleryProgress").style.width = pct * 100 + "%";
    renderer.render(scene, camera);
    dirty = false;
  }
  // Submit the first scene before the browser captures the incoming page.
  frame(performance.now());
}
if (canvas.getContext("webgl2", { antialias: true })) build();
else {
  $("galleryLoading").hidden = true;
  $("scrollSpacer").hidden = true;
  $("galleryIntro").hidden = true;
  $("bayPrev").onclick = () => show(last);
  $("bayNext").onclick = () => show(0);
  $("viewArt").textContent = "Browse artwork";
  $("viewArt").hidden = false;
  show(0);
}
