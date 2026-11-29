// Snöfall, konfetti och julbelysning
(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Julbelysning ---------- */
  const lights = document.querySelector(".lights");
  const colors = ["#ff3b3b", "#f7c948", "#2ecc8f", "#4da3ff", "#ff7ad9"];
  const count = Math.max(10, Math.floor(innerWidth / 46));
  for (let i = 0; i < count; i++) {
    const li = document.createElement("li");
    li.style.setProperty("--c", colors[i % colors.length]);
    li.style.setProperty("--d", `${(0.8 + Math.random() * 1.4).toFixed(2)}s`);
    lights.appendChild(li);
  }

  // Studsande bokstäver i titeln
  document.querySelectorAll(".title span").forEach((s, i) => s.style.setProperty("--i", i));

  /* ---------- Snö ---------- */
  const snow = document.getElementById("snow");
  const sctx = snow.getContext("2d");
  let flakes = [];

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    for (const c of [snow, confettiCanvas]) {
      c.width = innerWidth * dpr;
      c.height = innerHeight * dpr;
      c.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const n = reduced ? 0 : Math.min(180, Math.floor((innerWidth * innerHeight) / 9000));
    flakes = Array.from({ length: n }, () => newFlake(true));
  }

  function newFlake(anywhere) {
    return {
      x: Math.random() * innerWidth,
      y: anywhere ? Math.random() * innerHeight : -10,
      r: 1 + Math.random() * 3.2,
      vy: 0.4 + Math.random() * 1.2,
      phase: Math.random() * Math.PI * 2,
      sway: 0.3 + Math.random() * 0.8,
      o: 0.4 + Math.random() * 0.6,
    };
  }

  /* ---------- Konfetti ---------- */
  const confettiCanvas = document.getElementById("confetti");
  const cctx = confettiCanvas.getContext("2d");
  let pieces = [];
  const shapes = ["❄", "★", "🎄", "🎁", "🎶", "✨", "🔔", "🦋", "🦋", "💋"];

  function burst(x, y, color) {
    if (reduced) return;
    const palette = [color, "#f7c948", "#ffffff", "#ff3b3b", "#2ecc8f"];
    for (let i = 0; i < 70; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 9;
      const isEmoji = Math.random() < 0.18;
      pieces.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 6,
        w: 6 + Math.random() * 8,
        h: 4 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.4,
        color: palette[i % palette.length],
        emoji: isEmoji ? shapes[Math.floor(Math.random() * shapes.length)] : null,
        life: 1,
      });
    }
  }

  /* ---------- Loop ---------- */
  let t = 0;
  function frame() {
    t += 0.016;
    sctx.clearRect(0, 0, innerWidth, innerHeight);
    sctx.fillStyle = "#fff";
    for (const f of flakes) {
      f.y += f.vy;
      f.x += Math.sin(t + f.phase) * f.sway * 0.5;
      if (f.y > innerHeight + 10) Object.assign(f, newFlake(false));
      sctx.globalAlpha = f.o;
      sctx.beginPath();
      sctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      sctx.fill();
    }
    sctx.globalAlpha = 1;

    cctx.clearRect(0, 0, innerWidth, innerHeight);
    pieces = pieces.filter((p) => p.life > 0 && p.y < innerHeight + 40);
    for (const p of pieces) {
      p.vy += 0.28;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life -= 0.006;
      cctx.save();
      cctx.globalAlpha = Math.min(1, p.life * 2);
      cctx.translate(p.x, p.y);
      cctx.rotate(p.rot);
      if (p.emoji) {
        cctx.font = "22px serif";
        cctx.fillText(p.emoji, -11, 8);
      } else {
        cctx.fillStyle = p.color;
        cctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      cctx.restore();
    }
    requestAnimationFrame(frame);
  }

  addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);

  /* ---------- Flytande +1 ---------- */
  function floatText(x, y, text) {
    const el = document.createElement("div");
    el.className = "float-note";
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty("--dx", `${(Math.random() - 0.5) * 80}px`);
    el.style.setProperty("--rot", `${(Math.random() - 0.5) * 30}deg`);
    document.body.appendChild(el);
    el.addEventListener("animationend", () => el.remove());
  }

  /* ---------- Fjärilar – Mariahs signatur ---------- */
  function butterfly() {
    if (reduced || document.hidden) return;
    const el = document.createElement("div");
    el.className = "butterfly";
    el.innerHTML = "<span>🦋</span>";
    el.style.top = `${10 + Math.random() * 70}vh`;
    el.style.setProperty("--dur", `${11 + Math.random() * 7}s`);
    document.body.appendChild(el);
    el.addEventListener("animationend", (e) => { if (e.animationName === "fly") el.remove(); });
  }
  (function scheduleButterfly() {
    setTimeout(() => { butterfly(); scheduleButterfly(); }, 7000 + Math.random() * 9000);
  })();

  window.XmasFx = { burst, floatText, butterfly };
})();
