// Små ljudeffekter syntade med Web Audio. Själva låten spelas via YouTube-spelaren (se app.js).
(() => {
  let ctx = null;
  let master = null;
  let noiseBuf = null;

  function ensureCtx() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.7;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    ctx.resume();
    return ctx;
  }

  function tone(freq, start, dur, vol = 0.14, type = "sine") {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  function sleighBell(start, vol = 0.07) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
    src.connect(hp).connect(g).connect(master);
    src.start(start);
    src.stop(start + 0.15);
  }

  // Mariahs berömda visselton – en glissando upp i himlen, med bjällror
  function whistle() {
    ensureCtx();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(1100, t);
    osc.frequency.exponentialRampToValueAtTime(2900, t + 0.35);
    osc.frequency.exponentialRampToValueAtTime(3150, t + 0.9);
    vib.frequency.value = 6.5;
    vibGain.gain.value = 40;
    vib.connect(vibGain).connect(osc.frequency);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.1, t + 0.06);
    g.gain.setValueAtTime(0.1, t + 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    osc.connect(g).connect(master);
    osc.start(t); vib.start(t);
    osc.stop(t + 1.15); vib.stop(t + 1.15);
    for (let i = 0; i < 8; i++) sleighBell(t + i * 0.05);
  }

  // Ett litet klockspels-arpeggio
  function ding() {
    ensureCtx();
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      tone(f, t + i * 0.07, 0.45);
      tone(f * 2, t + i * 0.07, 0.25, 0.04);
    });
  }

  // En ren ton med lite klockklang (används av den hemliga melodileken)
  function note(freq, dur = 0.35) {
    ensureCtx();
    const t = ctx.currentTime;
    tone(freq, t, dur + 0.15, 0.16);
    tone(freq * 2, t, dur * 0.6, 0.045);
  }

  // Ett surt "fel ton"-ljud
  function buzz() {
    ensureCtx();
    const t = ctx.currentTime;
    tone(155, t, 0.45, 0.12, "sawtooth");
    tone(147, t + 0.05, 0.45, 0.1, "sawtooth");
  }

  window.XmasAudio = { whistle, ding, note, buzz };
})();
