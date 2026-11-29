// Julmusik helt syntad med Web Audio API – inga ljudfiler, inga upphovsrättsproblem.
// Melodin är "Jingle Bells" (James Lord Pierpont, 1857 – public domain).
(() => {
  const NOTE = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0,
    C3: 130.81, F3: 174.61, G3: 196.0, A3: 220.0, D3: 146.83 };

  // [ton, längd i fjärdedelar]
  const MELODY = [
    ["E5",1],["E5",1],["E5",2], ["E5",1],["E5",1],["E5",2],
    ["E5",1],["G5",1],["C5",1.5],["D5",0.5], ["E5",4],
    ["F5",1],["F5",1],["F5",1.5],["F5",0.5], ["F5",1],["E5",1],["E5",1],["E5",0.5],["E5",0.5],
    ["E5",1],["D5",1],["D5",1],["E5",1], ["D5",2],["G5",2],
    ["E5",1],["E5",1],["E5",2], ["E5",1],["E5",1],["E5",2],
    ["E5",1],["G5",1],["C5",1.5],["D5",0.5], ["E5",4],
    ["F5",1],["F5",1],["F5",1.5],["F5",0.5], ["F5",1],["E5",1],["E5",1],["E5",0.5],["E5",0.5],
    ["G5",1],["G5",1],["F5",1],["D5",1], ["C5",4],
  ];
  // En bastom per takt (4 fjärdedelar)
  const BASS = ["C3","C3","C3","C3","F3","C3","D3","G3","C3","C3","C3","C3","F3","C3","G3","C3"];

  const BPM = 168;
  const BEAT = 60 / BPM;

  let ctx = null;
  let master = null;
  let musicGain = null;
  let noiseBuf = null;
  let playing = false;
  let timer = null;
  let nextLoopAt = 0;

  function ensureCtx() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0;
    musicGain.connect(master);

    // Vitt brus till bjällrorna
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function tone(freq, start, dur, { type = "triangle", vol = 0.18, dest = musicGain, attack = 0.01 } = {}) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(vol, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  // Lite "speldosa/klockspel": grundton + en oktav upp, kort release
  function bell(freq, start, dur, dest = musicGain, vol = 0.16) {
    tone(freq, start, Math.max(dur, 0.35), { type: "sine", vol, dest });
    tone(freq * 2, start, 0.4, { type: "sine", vol: vol * 0.35, dest });
    tone(freq * 3.01, start, 0.18, { type: "triangle", vol: vol * 0.12, dest });
  }

  function sleighBell(start, vol = 0.05, dest = musicGain) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
    src.connect(hp).connect(g).connect(dest);
    src.start(start);
    src.stop(start + 0.15);
  }

  function scheduleLoop(t0) {
    let t = t0;
    for (const [n, len] of MELODY) {
      bell(NOTE[n], t, len * BEAT * 0.95);
      t += len * BEAT;
    }
    const total = t - t0;
    BASS.forEach((n, i) => {
      const bt = t0 + i * 4 * BEAT;
      tone(NOTE[n], bt, BEAT * 1.6, { type: "sine", vol: 0.16 });
      tone(NOTE[n] * 1.5, bt + 2 * BEAT, BEAT * 1.2, { type: "sine", vol: 0.09 });
    });
    for (let b = 0; b < total / BEAT; b += 0.5) {
      sleighBell(t0 + b * BEAT, b % 1 === 0 ? 0.06 : 0.03);
    }
    return total;
  }

  function scheduler() {
    // Schemalägg nästa varv strax innan det aktuella tar slut
    if (ctx.currentTime > nextLoopAt - 1.5) {
      const len = scheduleLoop(nextLoopAt);
      nextLoopAt += len + BEAT * 2;
    }
  }

  function start() {
    ensureCtx();
    ctx.resume();
    playing = true;
    musicGain.gain.cancelScheduledValues(ctx.currentTime);
    musicGain.gain.setTargetAtTime(1, ctx.currentTime, 0.3);
    nextLoopAt = Math.max(nextLoopAt, ctx.currentTime + 0.1);
    scheduler();
    timer = setInterval(scheduler, 400);
  }

  function stop() {
    playing = false;
    clearInterval(timer);
    musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    // Nollställ så att nästa start inte väntar in ett gammalt schemalagt varv
    musicGain.disconnect();
    musicGain = ctx.createGain();
    musicGain.gain.value = 0;
    musicGain.connect(master);
    nextLoopAt = 0;
  }

  // Mariahs berömda visselton – en snabb glissando upp i himlen
  function whistle() {
    ensureCtx();
    ctx.resume();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1100, t);
    osc.frequency.exponentialRampToValueAtTime(2900, t + 0.35);
    osc.frequency.setValueAtTime(2900, t + 0.35);
    osc.frequency.exponentialRampToValueAtTime(3150, t + 0.9);
    vib.frequency.value = 6.5;
    vibGain.gain.value = 40;
    vib.connect(vibGain).connect(osc.frequency);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.06);
    g.gain.setValueAtTime(0.12, t + 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    osc.connect(g).connect(master);
    osc.start(t); vib.start(t);
    osc.stop(t + 1.15); vib.stop(t + 1.15);
    // ett litet glitter av bjällror
    for (let i = 0; i < 8; i++) sleighBell(t + i * 0.05, 0.08, master);
  }

  function ding() {
    ensureCtx();
    ctx.resume();
    const t = ctx.currentTime;
    [["C5", 0], ["E5", 0.08], ["G5", 0.16], ["C5", 0.24]].forEach(([n, d], i) =>
      bell(NOTE[n] * (i === 3 ? 2 : 1), t + d, 0.5, master, 0.14));
  }

  window.XmasAudio = {
    toggle() { playing ? stop() : start(); return playing; },
    get playing() { return playing; },
    whistle,
    ding,
  };
})();
