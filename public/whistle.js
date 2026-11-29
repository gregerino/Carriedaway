// Visseltonsutmaningen: håll fingret på den glittrande linjen så länge du kan.
// Tonen följer fingrets höjd. Utanför linjen tar luften slut; släpper du är det över.
(() => {
  const MILESTONES = [
    [3, "Snyggt! 🎶"],
    [6, "Mariah-nivå! 🦋"],
    [10, "Hundarna hör dig 🐶"],
    [15, "Glasen spricker! 🥂"],
    [20, "Du ÄR Mariah 👑"],
    [30, "Rymden hör dig 🚀"],
  ];
  const PLAYER_X = 0.25; // spelarens position i bredd
  const WINDOW_S = 3.2; // hur många sekunder framåt linjen syns

  let canvas, ctx, ui, onEnd;
  let running = false;
  let pressed = false;
  let startT = 0;
  let lastT = 0;
  let phase = 0; // linjens "tid" (accelererar)
  let playerY = 0.5;
  let breath = 1;
  let milestone = 0;
  let sparkles = [];
  let raf = 0;
  let audio = null;

  // Målkurvan, normaliserad 0 (topp) – 1 (botten)
  const target = (p) =>
    0.5 + 0.27 * Math.sin(p * 0.9) + 0.13 * Math.sin(p * 2.1 + 1.3) + 0.05 * Math.sin(p * 4.7 + 0.4);
  const tolerance = (elapsed) => Math.max(0.065, 0.12 - elapsed * 0.0025);

  function resize() {
    // clientWidth/Height påverkas inte av CSS-transformer (rutan "poppar" in med scale)
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, canvas.clientWidth * dpr);
    canvas.height = Math.max(1, canvas.clientHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ---------- Ljud: en sinus med vibrato som följer fingret ---------- */
  function audioStart() {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ac.createOscillator();
    const vib = ac.createOscillator();
    const vibGain = ac.createGain();
    const gain = ac.createGain();
    osc.type = "sine";
    vib.frequency.value = 6;
    vibGain.gain.value = 30;
    gain.gain.value = 0;
    vib.connect(vibGain).connect(osc.frequency);
    osc.connect(gain).connect(ac.destination);
    osc.start();
    vib.start();
    gain.gain.setTargetAtTime(0.09, ac.currentTime, 0.05);
    audio = { ac, osc, gain };
  }
  function audioUpdate(y, inside) {
    if (!audio) return;
    const f = 900 + (1 - y) * 2600;
    audio.osc.frequency.setTargetAtTime(f, audio.ac.currentTime, 0.03);
    audio.gain.gain.setTargetAtTime(inside ? 0.09 : 0.035, audio.ac.currentTime, 0.08);
  }
  function audioStop() {
    if (!audio) return;
    const { ac, gain } = audio;
    gain.gain.setTargetAtTime(0, ac.currentTime, 0.05);
    setTimeout(() => ac.close(), 300);
    audio = null;
  }

  /* ---------- Spelflöde ---------- */
  function pointerY(e) {
    const r = canvas.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
  }

  function begin(e) {
    if (running) return;
    if (ui.canStart && !ui.canStart()) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    running = true;
    pressed = true;
    startT = lastT = performance.now();
    phase = 0;
    breath = 1;
    milestone = 0;
    sparkles = [];
    playerY = pointerY(e);
    ui.msg.textContent = "Följ linjen! 🎤";
    audioStart();
  }

  function move(e) {
    if (running && pressed) playerY = pointerY(e);
  }

  function release() {
    if (!running) return;
    pressed = false;
    finish("Du släppte tonen! 😮‍💨");
  }

  function finish(reason) {
    running = false;
    audioStop();
    const ms = Math.round(performance.now() - startT);
    ui.msg.textContent = `${reason} ${fmt(ms)}`;
    onEnd?.(ms);
  }

  const fmt = (ms) => `${(Math.max(0, ms) / 1000).toFixed(2).replace(".", ",")} s`;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    const elapsed = running ? (now - startT) / 1000 : 0;
    if (running) phase += dt * (1 + elapsed * 0.07);
    else phase += dt * 0.6; // linjen rör sig lugnt innan start

    const tol = tolerance(elapsed);
    const ty = target(phase);
    const inside = Math.abs(playerY - ty) < tol;

    if (running) {
      breath += inside ? dt * 0.12 : -dt * 0.75;
      breath = Math.min(1, breath);
      audioUpdate(playerY, inside);
      ui.time.textContent = fmt(now - startT);
      ui.breath.style.width = `${Math.max(0, breath) * 100}%`;
      ui.stage.style.setProperty("--glow", String(Math.min(1, elapsed / 15)));
      while (milestone < MILESTONES.length && elapsed >= MILESTONES[milestone][0]) {
        ui.msg.textContent = MILESTONES[milestone][1];
        milestone++;
      }
      if (inside && Math.random() < 0.6) {
        sparkles.push({ x: w * PLAYER_X, y: playerY * h, vx: -1 - Math.random() * 2, vy: (Math.random() - 0.5) * 2, life: 1 });
      }
      if (breath <= 0) finish("Luften tog slut! 💨");
    }

    // Rita
    ctx.clearRect(0, 0, w, h);

    // tunnel runt linjen
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const p = phase + ((x / w - PLAYER_X) * WINDOW_S);
      const y = (target(p) - tol) * h;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    for (let x = w; x >= 0; x -= 4) {
      const p = phase + ((x / w - PLAYER_X) * WINDOW_S);
      ctx.lineTo(x, (target(p) + tol) * h);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(247, 201, 72, 0.14)";
    ctx.fill();

    // glittrande mittlinje
    ctx.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const p = phase + ((x / w - PLAYER_X) * WINDOW_S);
      const y = target(p) * h;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#f7c948";
    ctx.lineWidth = 3;
    ctx.shadowColor = "#f7c948";
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // gnistor
    sparkles = sparkles.filter((s) => (s.life -= 0.03) > 0);
    for (const s of sparkles) {
      s.x += s.vx;
      s.y += s.vy;
      ctx.globalAlpha = s.life;
      ctx.fillStyle = Math.random() < 0.5 ? "#fff" : "#ff7ad9";
      ctx.fillRect(s.x, s.y, 3, 3);
    }
    ctx.globalAlpha = 1;

    // spelarens ton
    const px = w * PLAYER_X;
    ctx.beginPath();
    ctx.arc(px, (running ? playerY : ty) * h, running ? 11 : 9, 0, Math.PI * 2);
    ctx.fillStyle = !running ? "rgba(255,255,255,0.6)" : inside ? "#2ecc8f" : "#ff4d6d";
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = "16px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🎤", px, (running ? playerY : ty) * h);
  }

  window.WhistleGame = {
    init(el, uiEls, onFinish) {
      canvas = el;
      ctx = canvas.getContext("2d");
      ui = uiEls;
      onEnd = onFinish;
      canvas.addEventListener("pointerdown", begin);
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", release);
      canvas.addEventListener("pointercancel", release);
      new ResizeObserver(() => { if (raf) resize(); }).observe(canvas);
    },
    start() {
      resize();
      ui.time.textContent = "0,00 s";
      ui.breath.style.width = "100%";
      ui.stage.style.setProperty("--glow", "0");
      ui.msg.textContent = "Håll in här för att börja 🎶";
      lastT = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    },
    stop() {
      if (running) { running = false; audioStop(); }
      cancelAnimationFrame(raf);
      raf = 0;
    },
    fmt,
  };
})();
