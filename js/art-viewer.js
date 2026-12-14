import * as T from "three";

// Inspect a copy of the suspended frame. Geometry, artwork and material
// maps are shared with the gallery, with a separate light for inspection.
export function viewer(dialog, pane, camera, reduce, zoom) {
  const canvas = document.createElement("canvas");
  canvas.id = "artModel";
  canvas.setAttribute("aria-hidden", "true");
  pane.appendChild(canvas);
  const scene = new T.Scene();
  const view = new T.PerspectiveCamera(36, 1, 0.1, 50);
  const key = new T.DirectionalLight(0xffebd2, 2);
  const rim = new T.DirectionalLight(0xffdda2, 1.2);
  rim.position.set(4, 2, -1);
  scene.add(new T.HemisphereLight(0xfff7f0, 0xffdcc4, 1.6), key, rim);
  // Raking light only catches the glass at an angle. The image at rest
  // stays colour-accurate, with no overlay when zoomed in.
  const glass = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms: { tilt: { value: new T.Vector2() } },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 st;
      uniform vec2 tilt;
      void main(){
        float axis=st.x+.41*st.y-.66+tilt.x*2.-tilt.y;
        float reflection=.11*exp(-axis*axis*9.)+.055*exp(-axis*axis*185.);
        gl_FragColor=vec4(1.,.96,.88,reflection*smoothstep(.03,.24,length(tilt)));
      }`,
    }),
  );
  glass.position.z = 0.122;
  const ray = new T.Raycaster(),
    pointer = new T.Vector2();
  const origin = new T.Vector3(),
    end = new T.Vector3();
  let renderer,
    model,
    width,
    height,
    start,
    distance,
    tiltX = 0,
    tiltY = 0,
    raf,
    previous;
  let closing = false,
    direction = 1;
  const ease = (t) => t * t * (3 - 2 * t);
  function fit() {
    if (!model || !dialog.open || !canvas.clientWidth) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    view.aspect = w / h;
    const halfFov = Math.tan((view.fov * Math.PI) / 360);
    distance = (Math.max(height, width / view.aspect) * 0.56) / halfFov + 0.12;
    view.position.z = distance;
    view.updateProjectionMatrix();
    // Convert the selected frame's projected centre and apparent size
    // to this camera so it lifts out of the bay it came from.
    const rect = canvas.getBoundingClientRect();
    const z = -origin.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const ndc = origin.clone().project(camera);
    const screenY = (1 - ndc.y) * innerHeight * 0.5 - rect.top;
    const screenX = (ndc.x + 1) * innerWidth * 0.5 - rect.left;
    const factor = (2 * Math.tan((camera.fov * Math.PI) / 360) * z) / innerHeight;
    end.set((screenX - w / 2) * factor, (h / 2 - screenY) * factor, distance - (factor * h) / (2 * halfFov));
    if (Math.abs(ndc.x) > 1 || direction !== 0) end.set(direction * width * 0.28, 0, -distance * 0.36);
    draw();
  }
  function draw(now = performance.now()) {
    cancelAnimationFrame(raf);
    if (!dialog.open || !model || pane.classList.contains("zoomed")) return;
    const dt = Math.min(0.1, Math.max(0, (now - previous) / 1000));
    previous = now;
    const progress = reduce ? 1 : Math.min(1, Math.max(0, (now - start) / (closing ? 350 : 740)));
    const open = closing ? 1 - ease(progress) : 1 - (1 - progress) ** 3;
    const arc = Math.sin(open * Math.PI);
    const tx = reduce ? 0 : -pointer.y * 0.19,
      ty = reduce ? 0 : pointer.x * 0.29;
    tiltX = T.MathUtils.damp(tiltX, tx, 8, dt);
    tiltY = T.MathUtils.damp(tiltY, ty, 8, dt);
    model.position.copy(end).multiplyScalar(1 - open);
    model.position.z += arc * 0.42;
    const turn = (direction || 1) * 0.54 * arc + direction * 0.34 * (1 - open);
    model.rotation.set(tiltX * open - 0.15 * arc, tiltY * open + turn, arc * -0.052);
    glass.material.uniforms.tilt.value.set(model.rotation.y, model.rotation.x);
    key.position.set(-2 + tiltY * 9, 3 + tiltX * 8, 4);
    renderer.render(scene, view);
    if (closing && progress === 1) {
      dialog.close();
      return;
    }
    if (progress < 1 || Math.abs(tx - tiltX) + Math.abs(ty - tiltY) > 0.0002)
      raf = requestAnimationFrame(draw);
  }
  function prepare(frame) {
    if (!renderer) {
      if (!canvas.getContext("webgl2", { antialias: true, alpha: true })) return;
      renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
      new ResizeObserver(fit).observe(pane);
      // Compile the viewer and upload the first artwork while the visitor
      // is still looking at the gallery. Only a tiny target is needed.
      if (!dialog.open) {
        const sample = frame.clone();
        sample.position.set(0, 0, -5);
        sample.add(glass);
        scene.add(sample);
        renderer.setSize(8, 8, false);
        renderer.render(scene, view);
        scene.remove(sample);
        sample.remove(glass);
      }
    }
    return true;
  }
  function open(frame, dir) {
    if (!prepare(frame)) return;
    if (model) scene.remove(model);
    model = frame.clone();
    scene.add(model);
    width = frame.userData.width;
    height = frame.userData.height;
    glass.scale.set(width - 0.11, height - 0.11, 1);
    model.add(glass);
    origin.copy(frame.position);
    model.quaternion.identity();
    direction = dir;
    closing = false;
    dialog.classList.remove("returning");
    pane.classList.add("inspect");
    start = previous = performance.now();
    pointer.set(0, 0);
    tiltX = tiltY = 0;
    fit();
    start = previous = performance.now();
  }
  function close() {
    if (closing || reduce || !model || pane.classList.contains("zoomed")) return dialog.close();
    closing = true;
    dialog.classList.add("returning");
    start = performance.now();
    draw();
  }
  dialog.addEventListener("close", () => {
    cancelAnimationFrame(raf);
    dialog.classList.remove("returning");
    pane.classList.remove("inspect");
    if (model) scene.remove(model);
    model = null;
  });
  function point(e) {
    const r = canvas.getBoundingClientRect();
    pointer.set((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height);
    ray.setFromCamera(pointer, view);
    return ray.intersectObject(model, true).length > 0;
  }
  canvas.onpointermove = (e) => {
    if (!model) return;
    canvas.style.cursor = point(e) ? "zoom-in" : "zoom-out";
    if (!reduce) draw();
  };
  canvas.onpointerleave = () => {
    pointer.set(0, 0);
    draw();
  };
  let touch;
  canvas.onpointerdown = (e) => {
    if (e.pointerType === "touch") touch = { x: e.clientX, y: e.clientY };
  };
  canvas.onclick = (e) => {
    if (touch && Math.hypot(touch.x - e.clientX, touch.y - e.clientY) > 7) {
      touch = null;
      return;
    }
    touch = null;
    if (model && !closing) point(e) ? zoom(true) : close();
  };
  return { open, close, fit, prepare };
}
