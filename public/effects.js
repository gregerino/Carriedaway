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
  // Mobilvänligt:
  //  - Canvasen fylls aldrig om från början när mobilens adressfält fälls in/ut vid scroll
  //    (det ser ut som en storleksändring). Flingorna behåller sina positioner.
  //  - Rörelsen räknas i tid (inte per bildruta), så snön inte bromsar in när telefonen tappar rutor.
  //  - Flingor och kristaller ritas som färdiga "stämplar" (sprites) i stället för att ritas om varje ruta.
  const snow = document.getElementById("snow");
  const sctx = snow.getContext("2d");
  const confettiCanvas = document.getElementById("confetti");
  const cctx = confettiCanvas.getContext("2d");
  const isSmall = matchMedia("(max-width: 1099px)").matches;
  let flakes = [];
  let W = 0;
  let H = 0;
  let DPR = 1;

  // Förrenderade sprites: en mjuk rund flinga och en ❄-kristall
  function makeSprite(size, draw) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    draw(c.getContext("2d"), size);
    return c;
  }
  const DOT = makeSprite(32, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.95)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
  const CRYSTAL = makeSprite(64, (g, s) => {
    g.fillStyle = "#fff";
    g.font = `${s * 0.85}px serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("❄︎", s / 2, s / 2 + 2); // ︎ = textvariant, så den blir vit och inte en blå emoji
  });

  function targetCount() {
    if (reduced) return 0;
    const n = Math.floor((W * H) / 3800);
    return isSmall ? Math.min(160, Math.max(90, n)) : Math.min(420, Math.max(110, n));
  }

  function newFlake(anywhere) {
    // Mest mellanstora flingor, några riktigt stora; ca 12 % är ❄-kristaller
    const r = 1.6 + Math.random() ** 2 * 6.5;
    return {
      x: Math.random() * W,
      y: anywhere ? Math.random() * H : -30 - Math.random() * 40,
      r,
      crystal: Math.random() < 0.12,
      size: 14 + Math.random() * 18,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 1.2, // rad/s
      vy: 27 + r * 9.6 + Math.random() * 42, // px/s – större flingor faller lite fortare
      phase: Math.random() * Math.PI * 2,
      sway: 18 + Math.random() * 54, // px/s i sidled
      o: 0.5 + Math.random() * 0.5,
    };
  }

  function resize() {
    // Mät canvasens egen storlek (CSS: 100lvh = största viewporten, så snön täcker
    // även när adressfältet är infällt) i stället för innerHeight som ändras vid scroll
    const rect = snow.getBoundingClientRect();
    const newW = Math.round(rect.width);
    const newH = Math.round(rect.height);
    if (newW === W && newH === H) return;
    const widthChanged = newW !== W;
    W = newW;
    H = newH;
    DPR = Math.min(devicePixelRatio || 1, isSmall ? 1.5 : 2);
    for (const [c, g] of [[snow, sctx], [confettiCanvas, cctx]]) {
      c.width = Math.round(W * DPR);
      c.height = Math.round(H * DPR);
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    // Behåll befintliga flingor; justera bara antalet (och sprid ut dem om bredden ändrats)
    const n = targetCount();
    if (flakes.length > n) flakes.length = n;
    while (flakes.length < n) flakes.push(newFlake(true));
    if (widthChanged) for (const f of flakes) if (f.x > W) f.x = Math.random() * W;
  }

  /* ---------- Konfetti ---------- */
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
  let last = performance.now();
  let confettiDirty = false;

  function frame(now) {
    requestAnimationFrame(frame);
    // Tidssteg i sekunder; kapas så att inget "hoppar" efter en paus (t.ex. bakgrundsflik)
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    t += dt;

    sctx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      f.y += f.vy * dt;
      f.x += Math.sin(t + f.phase) * f.sway * dt;
      if (f.y > H + 30) Object.assign(f, newFlake(false));
      if (f.x < -30) f.x += W + 60;
      else if (f.x > W + 30) f.x -= W + 60;
      sctx.globalAlpha = f.o;
      if (f.crystal) {
        f.rot += f.vr * dt;
        const s = f.size;
        const cos = Math.cos(f.rot) * DPR;
        const sin = Math.sin(f.rot) * DPR;
        sctx.setTransform(cos, sin, -sin, cos, f.x * DPR, f.y * DPR);
        sctx.drawImage(CRYSTAL, -s / 2, -s / 2, s, s);
        sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      } else {
        const d = f.r * 2.4;
        sctx.drawImage(DOT, f.x - d / 2, f.y - d / 2, d, d);
      }
    }
    sctx.globalAlpha = 1;

    // Konfettin ritas bara när det finns konfetti (sparar batteri resten av tiden)
    if (!pieces.length) {
      if (confettiDirty) { cctx.clearRect(0, 0, W, H); confettiDirty = false; }
      return;
    }
    confettiDirty = true;
    const k = dt * 60; // konfettins fysik är kalibrerad för 60 bilder/s
    cctx.clearRect(0, 0, W, H);
    pieces = pieces.filter((p) => p.life > 0 && p.y < H + 40);
    for (const p of pieces) {
      p.vy += 0.28 * k;
      p.vx *= Math.pow(0.985, k);
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.rot += p.vr * k;
      p.life -= 0.006 * k;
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
  }

  // Storleksändringar: ResizeObserver på canvasen (reagerar inte på adressfältet, eftersom
  // canvasen är 100lvh hög) + orientation/resize som reserv, alltid max en gång per bildruta
  let resizeQueued = false;
  const queueResize = () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => { resizeQueued = false; resize(); });
  };
  new ResizeObserver(queueResize).observe(snow);
  addEventListener("resize", queueResize);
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

  /* ---------- Flygare: fjärilar (Mariahs signatur) och julgranar ---------- */
  // Fjärilarna flaxar från vänster till höger, julgranarna gungar från höger till vänster.
  function flyer(kind) {
    if (reduced || document.hidden) return;
    const tree = kind === "tree";
    const el = document.createElement("div");
    el.className = tree ? "butterfly flyer-tree" : "butterfly";
    el.innerHTML = `<span>${tree ? "🎄" : "🦋"}</span>`;
    el.style.top = `${10 + Math.random() * 70}vh`;
    el.style.setProperty("--dur", `${11 + Math.random() * 7}s`);
    document.body.appendChild(el);
    el.addEventListener("animationend", (e) => {
      if (e.animationName === "fly" || e.animationName === "flyRev") el.remove();
    });
  }
  const butterfly = () => flyer("butterfly");
  const tree = () => flyer("tree");
  const mixed = () => (Math.random() < 0.5 ? butterfly() : tree());

  (function scheduleFlyers() {
    // I det hemliga Mariah-läget kommer de fyra gånger så ofta
    const rate = document.body.classList.contains("mariah-mode") ? 4 : 1;
    setTimeout(() => { mixed(); scheduleFlyers(); }, (5000 + Math.random() * 7000) / rate);
  })();

  window.XmasFx = { burst, floatText, butterfly, tree, mixed };
})();
