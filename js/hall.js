// The hall without WebGL: the lake, one bay of the arcade and a frame, all
// pictures of the real room, hung with the same artwork from data.js. Only
// two layers move, so it stays smooth on machines with no graphics driver.
export function hall({ S, pieces, $, reduce, bay, last, num, show }) {
  const shell = document.querySelector(".gallery-shell");
  const root = document.createElement("div");
  root.className = "hall";
  root.innerHTML = '<div class="hall__lake"></div><div class="hall__walk"><div class="hall__stone"></div></div>';
  shell.prepend(root);
  const lake = root.firstChild,
    walk = root.lastChild;
  walk.style.setProperty("--bays", pieces.length + 4);
  pieces.forEach((piece, i) => {
    const work = document.createElement("button");
    work.className = "hall__work";
    work.style.setProperty("--at", i * bay);
    work.setAttribute("aria-label", piece.title);
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.loading = i > 1 ? "lazy" : "eager";
    img.onload = () => {
      // Same fitting rule as the 3D frames.
      const ar = img.naturalWidth / img.naturalHeight,
        w = Math.min(2.74, 2.32 * ar);
      work.style.setProperty("--w", w);
      work.style.setProperty("--h", w / ar);
      work.classList.add("is-hung");
    };
    img.src = piece.preview || piece.src;
    work.append(img);
    work.onclick = () => show(i);
    walk.append(work);
  });
  let x, scale, moving = 0;
  const goal = () => S.start + (last - S.start) * Math.min(1, Math.max(0, scrollY / S.track));
  function paint() {
    walk.style.transform = `translate3d(${-x * bay * scale}px,0,0)`;
    lake.style.transform = `translate3d(${(-6 * (x - S.start)) / (last - S.start)}%,0,0)`;
    const intro = x < S.start / 2;
    S.current = intro ? -1 : Math.round(Math.max(0, x));
    const index = Math.max(0, S.current);
    $("galleryIntro").classList.toggle("is-dimmed", !intro);
    $("viewArt").hidden = intro;
    $("viewArt").textContent = pieces[index].title + "  \u2197";
    $("bayPrev").disabled = intro;
    $("bayNext").disabled = S.current === last;
    $("bayCount").textContent = (intro ? "00" : num(S.current)) + " / " + num(last);
    $("galleryProgress").style.width = (scrollY / S.track) * 100 + "%";
  }
  function tick() {
    const to = goal();
    x += (to - x) * 0.16;
    if (reduce || Math.abs(to - x) < 0.0006) x = to;
    paint();
    moving = x === to ? 0 : requestAnimationFrame(tick);
  }
  const wake = () => (moving ||= requestAnimationFrame(tick));
  function resize() {
    const ar = innerWidth / innerHeight;
    S.start = ar < 0.95 ? -1 : -0.47;
    S.track = Math.round((last - S.start) * (ar < 0.95 ? 570 : 860));
    $("scrollSpacer").style.setProperty("--gallery-track", S.track + "px");
    scale = Math.min(innerHeight / 4.92, innerWidth / 3.8);
    root.style.setProperty("--m", scale + "px");
    x = goal();
    paint();
  }
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", resize);
  resize();
  $("galleryLoading").classList.add("is-hidden");
}
