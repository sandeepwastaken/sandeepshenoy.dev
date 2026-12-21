// Renders the pictures in images/rooms from the real 3D rooms. Run it again
// after changing their geometry, or the first artwork in data.js:
//   python3 .tools/preview.py &
//   PLAYWRIGHT=/path/to/node_modules/playwright node .tools/stills.cjs [name]
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const { execFileSync } = require("child_process");
const fs = require("fs"),
  os = require("os"),
  path = require("path");
const out = path.join(__dirname, "../images/rooms");
const base = "http://127.0.0.1:8791";
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "rooms-"));
const save = (name, data, quality) => {
  const png = path.join(temp, name + ".png");
  fs.writeFileSync(png, data);
  execFileSync("magick", [png, "-quality", String(quality), "-define", "webp:method=6", path.join(out, name + ".webp")]);
  console.log(name, Math.round(fs.statSync(path.join(out, name + ".webp")).size / 1024) + " KB");
};
const bare = `header,.gallery-shell::before,.gallery-shell::after,.gallery-shell>:not(canvas):not(.theater-screen-layer),
  .theater-shell>:not(canvas):not(.theater-screen-layer),.theater-shell::before,.theater-shell::after{display:none!important}
  canvas{opacity:1!important;transition:none!important}*{animation:none!important}`;

async function room(browser, url, width, height, patch) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
  if (patch)
    await page.route("**/js/gallery-room.js*", async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: patch(await res.text()) });
    });
  await page.goto(base + url);
  await page.waitForFunction(() => document.documentElement.classList.contains("room-ready"));
  await page.waitForTimeout(3500);
  return page;
}
const jobs = {
  async gallery(b, name = "gallery", w = 2304, h = 1080, patch) {
    const page = await room(b, "/gallery/?pace=0", w, h, patch);
    await page.addStyleTag({ content: bare });
    save(name, await page.screenshot(), 82);
  },
  // 4.8m by 8.4m, enough for any phone.
  "gallery-tall": (b) =>
    jobs.gallery(b, "gallery-tall", 1000, 1750, (t) =>
      t.replace(/camera\.fov = [^;]+;/, "camera.fov = 2 * Math.atan(8.4 / 12) * 180 / Math.PI;"),
    ),
  async theater(b, name = "theater", w = 2400, h = 1655, fov = 59.49) {
    const page = await room(b, "/theater/?pace=0&fov=" + fov, w, h);
    await page.addStyleTag({ content: bare });
    save(name, await page.screenshot(), 80);
  },
  "theater-tall": (b) => jobs.theater(b, "theater-tall", 895, 2000, 74.26),
  async parts(b) {
    const page = await room(b, "/gallery/?pace=0", 1600, 900, (t) =>
      t.replace("    frame(performance.now());\n", "  window.__room = { T, renderer, scene, camera, sky, mounts, sun, pollen };\n    frame(performance.now());\n"),
    );
    await page.evaluate(() => scrollTo(0, (3 / 5.47) * 860 * 5.47));
    await page.waitForTimeout(1500);
    const shots = await page.evaluate(() => {
      const { T, renderer, scene, sky, mounts, sun, pollen } = window.__room;
      window.requestAnimationFrame = () => 0;
      const all = [...scene.children],
        lights = all.filter((o) => o.isLight || o === sun.target);
      const only = (list) => all.forEach((o) => (o.visible = lights.includes(o) || list.includes(o)));
      const shot = (w, h, cam) => {
        renderer.setPixelRatio(1);
        renderer.setSize(w, h, false);
        renderer.setClearColor(0, 0);
        renderer.render(scene, cam);
        return renderer.domElement.toDataURL("image/png");
      };
      const flat = new T.PerspectiveCamera();
      only([sky.screen]);
      sky.resize(13 / 4.92, { fov: (2 * Math.atan(4.92 / 12) * 180) / Math.PI });
      sky.render(renderer, 0, 0);
      const lake = shot(2378, 900, flat);
      const hung = mounts[2];
      const { width, height } = hung.userData;
      only([hung]);
      const art = hung.children.find((c) => c.userData.index === 2);
      art.visible = false;
      const front = new T.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 50);
      front.position.set(hung.position.x, hung.position.y, 10);
      front.updateMatrixWorld();
      const frame = shot(Math.round(width * 200), Math.round(height * 200), front);
      const props = new Set(mounts);
      only(all.filter((o) => o !== sky.screen && o !== pollen && !props.has(o) && !(o.isInstancedMesh && o.count % 24 === 0 && o.geometry.type === "CylinderGeometry")));
      // Look straight on, and lean the depth axis down the picture so the
      // floor shows. Unlike perspective, that repeats without a seam.
      const s = 0.24,
        cam = new T.OrthographicCamera(-3, 3, 4.9, -1.95, 0.1, 60);
      cam.position.set(15, 0, 20);
      cam.updateMatrixWorld();
      cam.projectionMatrix.multiply(new T.Matrix4().set(1, 0, 0, 0, 0, 1, -s, -s * 20, 0, 0, 1, 0, 0, 0, 0, 1));
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      return { lake, frame, bay: shot(1296, 1480, cam) };
    });
    for (const [name, url] of Object.entries(shots)) save(name, Buffer.from(url.split(",")[1], "base64"), 82);
  },
};
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome" });
  const only = process.argv[2];
  await Promise.all(Object.entries(jobs).filter(([k]) => !only || k === only).map(([, job]) => job(browser)));
  await browser.close();
  fs.rmSync(temp, { recursive: true });
})();
