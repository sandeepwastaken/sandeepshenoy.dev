import * as T from "three";
import { moulding } from "./moulding.js?v=68d2ab4f56";
import { suspend } from "./suspension.js?v=7ba77e5de7";
import { viewer } from "./art-viewer.js?v=f4a4293c4d";
import { garden } from "./garden.js?v=53ff6096f2";
import { lens } from "./lens.js?v=26639f4715";
import { valley } from "./valley.js?v=6eadf94daa";
import { surface, glowTexture, seed } from "./materials.js?v=95d6bec91e";


export async function build(ui) {
  const { S, pieces, $, canvas, modal, pane, reduce, bay, last, num, mounts, show, setZoom } = ui;
  const pace = () => window.Pace?.level || 0;
  let x, target, film;
  const renderer = new T.WebGLRenderer({ canvas, antialias: pace() > 1, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = pace() ? T.PCFShadowMap : T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(45, 1, 0.1, 100);
  const sky = valley();
  scene.add(sky.screen);
  const sun = new T.DirectionalLight(0xffc888, 6.2);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(pace() ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, bottom: -7, top: 7, near: 0.1, far: 35 });
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.00018;
  scene.add(sun, sun.target, new T.HemisphereLight(0xd3dff4, 0xd3a077, 2.15));
  const fill = new T.DirectionalLight(0xffe9d2, 0.72);
  fill.position.set(5, 4, 7);
  scene.add(fill);
  const { wind, grow } = garden(scene, bay, pieces.length, window.Pace?.level || 0);
  const loader = new T.TextureLoader(),
    frames = [];
  const brass = new T.MeshStandardMaterial({ color: 0xf7c779, metalness: 0.29, roughness: 0.32 });
  const walnut = surface("wood", 0x794325);
  walnut.vertexColors = true;
  const liner = new T.MeshStandardMaterial({ color: 0x382218, roughness: 0.73 });
  const paper = new T.MeshStandardMaterial({ color: 0xfff1d8 });
  const suspension = [];
  S.inspector = viewer(modal, pane, camera, reduce, setZoom);
  let dirty = true;
  const requested = new Set();
  // The room only fades in once the picture in view is on its wall, or the
  // one in the still would seem to vanish and come back.
  const opening = Math.min(last, Math.max(0, Math.round(S.start + ((last - S.start) * scrollY) / S.track)));
  let hung;
  const ready = Promise.race([
    Promise.all([new Promise((r) => (hung = r)), sky.ready.then(() => (dirty = true))]),
    new Promise((r) => setTimeout(r, 6000)),
  ]);
  function loadPiece(i) {
    const piece = pieces[i];
    if (!piece || requested.has(i)) return;
    requested.add(i);
    const url = piece.preview || piece.src;
    loader.load(url, hang, undefined, () => {
      $("galleryLoading").textContent = "Artwork unavailable";
      $("galleryLoading").classList.remove("is-hidden");
      if (i === opening) hung();
    });
    function hang(map) {
      if (i === opening) hung();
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
      suspension[i] = settle;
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
            requestIdleCallback(() => S.inspector.prepare(mount), { timeout: 1100 });
          else S.inspector.prepare(mount);
        };
        setTimeout(warm, 1100);
      }
      if (modal.open && i === S.selected && !S.zoom) S.inspector.open(mount, 0);
      $("galleryLoading").classList.add("is-hidden");
      dirty = true;
    }
  }
  // Reserve the reveal for the opening bay. A fast scroll or a history
  // restore prioritises the visible artwork, even before preloading finishes.
  loadPiece(0);
  pieces.forEach((_, i) => {
    if (i) setTimeout(() => loadPiece(i), 260 + i * 140);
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
    S.start = ar < 0.95 ? -1 : -0.47;
    S.track = Math.round((last - S.start) * (ar < 0.95 ? 570 : 860));
    $("scrollSpacer").style.setProperty("--gallery-track", S.track + "px");
    camera.aspect = ar;
    camera.fov = (2 * Math.atan(Math.max(4.92, 3.8 / ar) / 12) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, [ar < 0.95 ? 1.4 : 1.65, 1.1, 0.8][pace()]));
    renderer.setSize(innerWidth, innerHeight);
    sky.resize(ar, camera);
    // The least detailed level draws straight to the page.
    if (pace() > 1) film = null;
    else {
      film ||= lens(renderer, scene, camera, sun);
      const size = renderer.getDrawingBufferSize(new T.Vector2());
      film.resize(size.x, size.y, pace());
    }
    target = S.start + (last - S.start) * Math.min(1, scrollY / S.track);
    x = target;
    dirty = true;
  }
  addEventListener("resize", resize);
  window.Pace?.changed(() => {
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    sun.shadow.mapSize.setScalar(1024);
    resize();
  });
  resize();
  let shadowX = Infinity,
    lastShadow = -1,
    then = 0,
    elapsed = 0;
  function frame(now) {
    if (S.flat) return;
    requestAnimationFrame(frame);
    if (modal.open || document.hidden) return;
    const dt = Math.min(0.1, (now - then) * 0.001);
    const pct = T.MathUtils.clamp(scrollY / S.track, 0, 1);
    target = S.start + (last - S.start) * pct;
    if (target > S.start + 0.01) {
      loadPiece(Math.round(target));
      loadPiece(Math.ceil(target) + 1);
    }
    const moving = Math.abs(x - target) > 0.0001;
    if (
      !dirty &&
      !moving &&
      (reduce || dt < 0.033)
    )
      return;
    then = now;
    const prior = x;
    x = reduce || !moving ? target : T.MathUtils.damp(x, target, 8, dt);
    const intro = T.MathUtils.smoothstep(x / S.start, 0, 1);
    const cx = x * bay;
    camera.position.set(cx, 1.92, 6 + intro * 0.45);
    camera.lookAt(cx, 2.04, 0);
    if (!reduce) elapsed += dt;
    const speed = reduce ? 0 : ((x - prior) * bay) / Math.max(dt, 0.001);
    wind(elapsed, speed, dt);
    if (!reduce) suspension.forEach((update, i) => Math.abs(i - x) < 1.5 && update(elapsed, dt, speed));
    sky.render(renderer, cx - ((S.start + last) / 2) * bay, elapsed);
    // The shadow map covers more than the view. Redraw it when the leaves
    // have moved enough to notice or the walk nears its edge.
    const refresh = dirty || Math.abs(cx - shadowX) > [0.8, 2, 3][pace()] || elapsed - lastShadow > [0.095, 0.24, 0.8][pace()];
    renderer.shadowMap.needsUpdate = refresh;
    if (refresh) {
      lastShadow = elapsed;
      shadowX = cx;
      sun.position.set(cx - 6, 3.5, -9);
      sun.target.position.set(cx, 0, 0);
    }
    renderer.shadowMap.autoUpdate = false;
    if (reduce) now = 0;
    pollen.position.set(cx, 0.16 * Math.sin(now * 0.0007), 0);
    pollen.rotation.z = 0.028 * Math.sin(now * 0.00045);
    const index = Math.round(Math.max(0, x));
    S.current = intro > 0.46 ? -1 : index;
    $("galleryIntro").classList.toggle("is-dimmed", S.current >= 0);
    $("viewArt").hidden = S.current < 0;
    $("bayPrev").disabled = S.current < 0;
    $("bayNext").disabled = S.current === last;
    const count = (S.current < 0 ? "00" : num(S.current)) + " / " + num(last);
    if ($("bayCount").textContent !== count) $("bayCount").textContent = count;
    const label = pieces[index].title + "  ↗";
    if ($("viewArt").textContent !== label) $("viewArt").textContent = label;
    $("galleryProgress").style.width = pct * 100 + "%";
    if (film) film.render(elapsed);
    else renderer.render(scene, camera);
    dirty = false;
  }
  // Raise the two piers in view, let the driver compile in the background,
  // and only then draw. The rest follow one at a time, so the page keeps
  // answering while they are cut.
  const breath = () => new Promise((r) => setTimeout(r, 12));
  const standing = (async () => {
    for (let i = 0; i < 2; i++) {
      await breath();
      grow();
    }
    await breath();
    // Shaders depend on where they draw to, so compile for the real target.
    if (film) renderer.setRenderTarget(film.picture);
    const compiled = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await compiled;
    frame(performance.now());
    setTimeout(next, 30);
  })();
  function next() {
    const more = grow();
    dirty = true;
    if (more) setTimeout(next, 30);
  }
  loadPiece(opening);
  await standing;
  return ready;
}
