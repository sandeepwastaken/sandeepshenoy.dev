// Art traces the logo. Craft runs in the chrome renderer, Code in the text grid.
(function () {
  "use strict";

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;

  var chrome = document.getElementById("chrome");
  var stage = document.getElementById("chromeCanvas");
  var words = [].slice.call(document.querySelectorAll(".headline .word[data-fx]"));
  if (!chrome || !stage || !words.length) return;
  // chrome.js swaps its canvas when WebGL is missing or lost.
  function refresh() { stage = document.getElementById("chromeCanvas") || stage; }

  var DPR = Math.min(window.devicePixelRatio || 1, 2);

  /* the logo silhouette, straight out of logo.svg (viewBox 0 0 1000 1000) —
     only the Art trace needs the vector; everything else reads pixels */
  var LOGO_D = "M947.56,510.4v173.06c0,46.37-24.74,89.22-64.9,112.41l-309.46,178.66c-46.6,26.9-102.41,32.8-153.6,16.22l-89.58-29c-47.05-15.23-53.79-79.02-10.96-103.75l360.39-208.07H212.77c-88.55,0-160.33-71.78-160.33-160.33v-173.07c0-46.37,24.74-89.22,64.9-112.41L426.81,25.47c46.6-26.9,102.41-32.8,153.6-16.22l89.58,29c47.05,15.23,53.79,79.02,10.96,103.75l-360.41,208.09h466.69c88.55,0,160.33,71.78,160.33,160.33Z";
  var LOGO_PATH = new Path2D(LOGO_D);
  /* the WebGL mark sits at ~84% of its stage; match it exactly */
  var FIT = 0.84;

  var LOGO_LEN = (function () {          // outline length for the dash-draw
    try {
      var NS = "http://www.w3.org/2000/svg";
      var svg = document.createElementNS(NS, "svg");
      var p = document.createElementNS(NS, "path");
      p.setAttribute("d", LOGO_D);
      svg.appendChild(p);
      svg.style.position = "absolute";
      svg.style.width = svg.style.height = "0";
      document.body.appendChild(svg);
      var len = p.getTotalLength();
      svg.remove();
      return len || 6000;
    } catch (e) { return 6000; }
  })();

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(p) { return p * p * (3 - 2 * p); }
  var FX = {};

  /* ──────────────── Art. — drawn back in ────────────────
     The chrome fades out, a pencil line traces the real outline,
     then the live mark sweeps back in behind it like it's being
     colored in. Ends on the exact live render. */
  FX.draw = function (env) {
    var ctx = env.ctx, sw = env.sw, sh = env.sh, pad = env.pad;
    var fill = document.createElement("canvas");   // live mark, sweep-masked
    fill.width = sw * DPR; fill.height = sh * DPR;
    var f = fill.getContext("2d");
    f.scale(DPR, DPR);

    return { frame: function (t) {
      ctx.clearRect(0, 0, env.w, env.h);

      var away = 1 - clamp01(t / 220);            // chrome slips away first
      if (away > 0) env.drawLive(away);

      var fT = smooth(clamp01((t - 620) / 700));  // ...and sweeps back in
      if (fT > 0) {
        f.clearRect(0, 0, sw, sh);
        f.drawImage(env.gl, 0, 0, sw, sh);
        var soft = 0.16;
        var edge = fT * (1 + soft) - soft;
        var g = f.createLinearGradient(0, 0, sw, 0);
        g.addColorStop(0, "rgba(0,0,0,1)");
        var c0 = clamp01(edge);
        g.addColorStop(c0, "rgba(0,0,0,1)");
        g.addColorStop(Math.min(1, c0 + soft), "rgba(0,0,0,0)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        f.globalCompositeOperation = "destination-in";
        f.fillStyle = g;
        f.fillRect(0, 0, sw, sh);
        f.globalCompositeOperation = "source-over";
        ctx.drawImage(fill, pad, pad, sw, sh);
      }

      var oT = smooth(clamp01((t - 60) / 920));   // the pencil trace
      var oA = 1 - clamp01((t - 1300) / 280);
      if (oA > 0) {
        ctx.save();
        ctx.globalAlpha = oA;
        // The mark may still be easing flat, so the line leans with it.
        var lean = chrome.classList.contains("solid") && chrome.style.getPropertyValue("--tilt");
        if (lean) {
          var m = new DOMMatrix(lean), mx = pad + sw / 2, my = pad + sh / 2;
          ctx.transform(m.m11, m.m12, m.m21, m.m22, mx - m.m11 * mx - m.m21 * my, my - m.m12 * mx - m.m22 * my);
        }
        ctx.translate(env.ox, env.oy);
        ctx.scale(env.s, env.s);
        ctx.lineWidth = 3.2;                       // viewBox units
        ctx.lineCap = "round";
        ctx.strokeStyle = "rgba(246,245,242,.95)";
        ctx.setLineDash([LOGO_LEN * oT, LOGO_LEN]);
        ctx.stroke(LOGO_PATH);
        ctx.restore();
      }
      return t > 1620;                             // whole again — hand back
    } };
  };

  /* ──────────────── controller ────────────────
     The overlay's first frame is an exact copy of the live mark,
     painted before the real canvas is hidden — and the mark is
     hidden with transition:none so the swap lands in one paint.
     Coming back, the mark fades in under the fading overlay. */
  var ownerSeq = 0, owner = 0;

  function start(make) {
    refresh();
    var sw = stage.clientWidth, sh = stage.clientHeight;
    if (!sw || !sh || !stage.width) return null;

    // right after page load the mark may not have rendered yet (its
    // normal maps build async) — sampling an empty buffer would play
    // the effect on nothing, so keep the real logo until it's there
    var probe = document.createElement("canvas");
    probe.width = probe.height = 4;
    var pc = probe.getContext("2d");
    pc.drawImage(stage, 0, 0, 4, 4);
    var pd = pc.getImageData(0, 0, 4, 4).data;
    if (!pd.some(function (v, i) { return i % 4 === 3 && v > 8; })) return null;
    var pad = Math.ceil(sw * (make.pad || 0.1));   // effects can ask for more room
    var w = sw + pad * 2, h = sh + pad * 2;

    // match the mark's own backing resolution so live copies are 1:1
    // pixels — resampling made the handoff look slightly soft
    var os = Math.min(3, stage.width / sw) || DPR;

    var canvas = document.createElement("canvas");
    canvas.className = "word-fx";
    canvas.setAttribute("aria-hidden","true");
    canvas.width = Math.round(w * os); canvas.height = Math.round(h * os);
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
    canvas.style.left = -pad + "px"; canvas.style.top = -pad + "px";
    var ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.scale(os, os);

    var env = {
      ctx: ctx, w: w, h: h, pad: pad, sw: sw, sh: sh, gl: stage,
      ox: pad + sw * (1 - FIT) / 2,
      oy: pad + sh * (1 - FIT) / 2,
      s: (sw * FIT) / 1000,
      drawLive: function (a) {
        ctx.globalAlpha = a == null ? 1 : a;
        ctx.drawImage(stage, pad, pad, sw, sh);
        ctx.globalAlpha = 1;
      }
    };

    var my = ++ownerSeq; owner = my;
    var fx = make(env);

    chrome.appendChild(canvas);
    env.drawLive(1);                               // exact copy first…
    stage.style.transition = "none";               // …then swap invisibly
    stage.style.opacity = "0";
    chrome.classList.add("face-forward");          // ease the mark flat

    var t0 = performance.now(), raf = 0, dead = false;
    var mode = "run", untilTs = Infinity;

    function restoreMark(ms) {
      stage.style.transition = "opacity " + ms + "ms ease";
      stage.style.opacity = "1";
      canvas.classList.add("out");
      untilTs = performance.now() + 380;
    }
    function cleanup() {
      if (dead) return;
      dead = true;
      cancelAnimationFrame(raf);
      canvas.remove();
      if (owner === my) {                          // don't undo a newer run
        stage.style.transition = "";
        stage.style.opacity = "";
        chrome.classList.remove("face-forward");   // tilt resumes
      }
    }
    function loop(now) {
      if (dead) return;
      if (stage.clientWidth !== sw || stage.clientHeight !== sh) {
        cleanup();                                 // layout changed mid-run:
        return;                                    // hand straight back
      }
      var t = now - t0;
      if (mode === "run") {
        if (fx.frame(t)) {
          // the overlay now shows an exact copy of the live mark — swap
          // in a single paint; crossfading two copies reads as a smear
          // whenever the tilt moves between frames
          cleanup();
          return;
        }
      } else {
        fx.frame(t);                               // keep moving while fading
      }
      if (now > untilTs) { cleanup(); return; }
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    return {
      leave: function () {
        if (dead || mode !== "run") return;
        mode = "fade";                             // interrupted: crossfade back
        chrome.classList.remove("face-forward");   // tilt resumes right away
        restoreMark(220);
      },
      cancel: cleanup
    };
  }

  var current, active, timer;
  function play(word, tapped) {
    clearTimeout(timer);
    if (current) current.cancel();
    active = word;
    if (word.dataset.fx === "blocks") {
      chrome.classList.add("disassemble");
      const release = () => chrome.classList.remove("disassemble");
      current = { leave: release, cancel: release };
    } else if (word.dataset.fx === "binary") {
      chrome.classList.add("in-field");
      var end = function () { chrome.classList.remove("in-field"); };
      current = { leave: end, cancel: end };
    } else {
      chrome.dispatchEvent(new Event("resetMark"));
      current = start(FX.draw);
    }
    if (tapped) timer = setTimeout(function () { leave(word); }, 2400);
  }
  function leave(word) {
    if (active !== word || !current) return;
    current.leave();
    active = null;
  }
  window.addEventListener("blur", function () { if (active) leave(active); });
  words.forEach(function (word) {
    word.addEventListener("blur", function () { leave(word); });
    word.addEventListener("pointerenter", function (e) {
      if (e.pointerType === "mouse") play(word);
    });
    word.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "mouse") leave(word);
    });
    if (word.dataset.fx === "blocks") {
      word.addEventListener("pointerdown", function (e) {
        if (active !== word) play(word);
        word.setPointerCapture(e.pointerId);
      });
      for (const event of ["pointerup","pointercancel","lostpointercapture"])
        word.addEventListener(event, () => leave(word));
      word.addEventListener("keydown", function (e) {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          if (!e.repeat) play(word);
        }
      });
      word.addEventListener("keyup", function (e) {
        if (e.key === " " || e.key === "Enter") leave(word);
      });
      word.addEventListener("contextmenu",e=>e.preventDefault());
      return;
    }
    word.addEventListener("focus", function () {
      if (word.matches(":focus-visible")) play(word);
    });
    word.addEventListener("click", function (e) {
      if (e.detail === 0 || active !== word) play(word, true);
    });
  });
})();
