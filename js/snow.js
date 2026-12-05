window.AUA_SNOW = (function () {
  let canvas = null;
  let container = null;
  let ctx = null;
  let flakes = [];
  let enabled = true;
  let rafId = null;

  function createFlake(w, h, randomY) {
    const size = Math.random() * 2.6 + 1.1;
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : -6 - Math.random() * 20,
      r: size,
      speedY: 0.4 + Math.random() * 0.75 + size * 0.1,
      driftX: (Math.random() - 0.5) * 0.4,
      swayAmp: 0.35 + Math.random() * 0.7,
      swayPhase: Math.random() * Math.PI * 2,
      opacity: 0.35 + Math.random() * 0.55,
    };
  }

  function resize() {
    if (!canvas || !container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    canvas.width = w;
    canvas.height = h;
    const targetCount = Math.min(75, Math.max(32, Math.floor(w / 14)));
    if (flakes.length < targetCount) {
      while (flakes.length < targetCount) {
        flakes.push(createFlake(w, h, true));
      }
    } else if (flakes.length > targetCount) {
      flakes = flakes.slice(0, targetCount);
    }
  }

  function loop() {
    if (!enabled || !ctx || !canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    if (w > 0 && h > 0) {
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.swayPhase += 0.018;
        f.y += f.speedY;
        f.x += f.driftX + Math.sin(f.swayPhase) * f.swayAmp * 0.45;

        if (f.y > h + 6) {
          flakes[i] = createFlake(w, h, false);
          continue;
        }
        if (f.x > w + 6) f.x = -6;
        if (f.x < -6) f.x = w + 6;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(226, 244, 255, ${f.opacity})`;
        ctx.fill();
      }
    }
    rafId = requestAnimationFrame(loop);
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    if (!canvas) return;
    canvas.style.display = enabled ? "block" : "none";
    if (enabled) {
      resize();
      if (!rafId) loop();
    } else {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function isEnabled() {
    return enabled;
  }

  function init() {
    canvas = document.getElementById("snow-canvas");
    container = document.getElementById("kzo-winter-banner");
    if (!canvas || !container) return;
    ctx = canvas.getContext("2d");
    resize();
    window.addEventListener("resize", resize);
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(resize).observe(container);
    }
    setEnabled(true);
  }

  return { init, resize, setEnabled, isEnabled };
})();
