(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const POLL_MS = 10_000;
  const FACT_MS = 9_000;
  const SONG_SECONDS = 241; // 4:01
  const SONG_START = 50; // låten på sidan börjar 0:50
  const VIDEO_ID = "yXQViqx6GMY"; // Officiella videon, MariahCareyVEVO
  const PLAYER_COLOR = { p1: "#ff4d6d", p2: "#2ecc8f" };

  let state = null;
  let busy = false;

  /* ================= API ================= */
  async function api(body) {
    const res = await fetch("/api/hits", body
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Kunde inte nå servern");
    return data;
  }

  async function refresh() {
    try {
      render(await api());
    } catch (err) {
      $("#status").textContent = `⚠️ ${err.message}`;
    }
  }

  /* ================= Hjälpare ================= */
  const isoDay = (day) => `${state.year}-12-${String(day).padStart(2, "0")}`;
  const dayCount = (p, day) => state.days[`${p}:${isoDay(day)}`] ?? 0;
  const todayNum = () => {
    if (state.phase === "after") return 24;
    const [, m, d] = state.today.split("-").map(Number);
    return m === 12 ? Math.min(d, 24) : 0;
  };

  // Antal dagar i rad (fram till idag) med minst en lyssning.
  // Har man inte lyssnat idag än räknas sviten fram till igår, så den bryts inte på morgonen.
  function streak(p) {
    let day = todayNum();
    if (day === 0) return 0;
    if (dayCount(p, day) === 0) day -= 1;
    let n = 0;
    while (day >= 1 && dayCount(p, day) > 0) { n++; day--; }
    return n;
  }

  /* ================= Rendering ================= */
  function render(next) {
    const prev = state;
    state = next;
    const { counts, names, open } = state;
    const today = todayNum();

    for (const p of ["p1", "p2"]) {
      const card = $(`.player[data-player="${p}"]`);
      $(".name", card).textContent = names[p];
      const countEl = $(".count", card);
      if (countEl.textContent !== String(counts[p])) {
        countEl.textContent = counts[p];
        if (prev) {
          countEl.classList.remove("bump");
          void countEl.offsetWidth;
          countEl.classList.add("bump");
        }
      }
      $(".today-count", card).textContent = today ? dayCount(p, today) : 0;
      $(".streak", card).textContent = streak(p);
      $(".hit", card).disabled = !open;
      $(".undo", card).disabled = !open || counts[p] === 0;
      $(`.lbl-${p}`).textContent = names[p];
    }

    // Ledare + dragkamp
    const [a, b] = [counts.p1, counts.p2];
    const leader = leaderOf(counts);
    if (prev && leader && leader !== leaderOf(prev.counts)) celebrateLead(leader);
    $('.player[data-player="p1"]').classList.toggle("leading", a < b);
    $('.player[data-player="p2"]').classList.toggle("leading", b < a);
    // Minst lyssningar leder, så dragkampen drar mot den som hört låten minst
    const share = a + b === 0 ? 50 : 15 + (b / (a + b)) * 70;
    $(".tug-fill").style.width = `${share}%`;
    $(".tug-knot").style.left = `${share}%`;
    $(".gap").textContent = a === b
      ? (a === 0 ? "Ingen har hört den än!" : "Dött lopp! 🤝")
      : `${a < b ? names.p1 : names.p2} leder med ${Math.abs(a - b)}`;

    renderStats();
    renderStatus();
    renderCalendar();
    renderFact();
    renderLog();
    renderExtras(prev);
    detectProphecies(Boolean(prev));
  }

  function renderStats() {
    const total = state.counts.p1 + state.counts.p2;
    const today = todayNum();
    $("#st-total").textContent = total;
    $("#st-minutes").textContent = Math.round((total * SONG_SECONDS) / 60);
    $("#st-today").textContent = today ? dayCount("p1", today) + dayCount("p2", today) : 0;

    let best = null;
    for (let d = 1; d <= 24; d++) {
      for (const p of ["p1", "p2"]) {
        const c = dayCount(p, d);
        if (c > 0 && (!best || c > best.c)) best = { c, d, p };
      }
    }
    $("#st-best").textContent = best ? `${best.c}` : "–";
    $("#st-best").title = best ? `${state.names[best.p]}, ${best.d} december` : "";
    $("#st-best").nextElementSibling.textContent = best
      ? `värsta dag · ${state.names[best.p]} ${best.d}/12`
      : "värsta dag";
    $("#st-pace").textContent = today ? (total / today).toFixed(1).replace(".", ",") : "0";
  }

  function renderStatus() {
    const { today, open, counts, names } = state;
    const [y, m, d] = today.split("-").map(Number);
    let text;
    if (open && m === 12) {
      const left = 24 - d;
      text = d === 24
        ? "🎅 Julafton! Sista chansen!"
        : `🎄 Dag ${d} av 24 · ${left} ${left === 1 ? "dag" : "dagar"} kvar`;
    } else if (open) {
      text = "🧪 Testläge: tävlingen är öppen";
    } else if (state.phase === "after") {
      const winner = counts.p1 === counts.p2 ? null : counts.p1 < counts.p2 ? names.p1 : names.p2;
      text = winner ? `🏆 ${winner} vann Mariahton ${state.year}!` : `🤝 Mariahton ${state.year} slutade oavgjort!`;
    } else {
      text = countdownText();
    }
    $("#status").textContent = dahling(text);
  }

  function countdownText() {
    // Nästa 1 december 00:00 svensk tid (= 30 november 23:00 UTC)
    const now = new Date();
    let start = Date.UTC(now.getUTCFullYear(), 10, 30, 23, 0, 0);
    if (now.getTime() >= start) start = Date.UTC(now.getUTCFullYear() + 1, 10, 30, 23, 0, 0);
    const ms = start - now.getTime();
    const days = Math.floor(ms / 86_400_000);
    const hours = Math.floor((ms % 86_400_000) / 3_600_000);
    const mins = Math.floor((ms % 3_600_000) / 60_000);
    return `⏳ Start om ${days} d ${hours} h ${mins} min`;
  }

  function renderCalendar() {
    const cal = $("#calendar");
    const { names } = state;
    const today = todayNum();
    if (!cal.children.length) {
      for (let i = 1; i <= 24; i++) {
        const li = document.createElement("li");
        li.className = `door day-${i}`;
        li.innerHTML = `<span class="door-num">${i}</span>
          <span class="door-scores"><span class="s1"></span><span class="s2"></span></span>
          <span class="door-bar"><i class="b1"></i><i class="b2"></i></span>`;
        cal.appendChild(li);
      }
    }
    [...cal.children].forEach((li, idx) => {
      const day = idx + 1;
      const s1 = dayCount("p1", day);
      const s2 = dayCount("p2", day);
      li.classList.toggle("today", day === today);
      li.classList.toggle("future", day > today);
      $(".s1", li).textContent = s1;
      $(".s2", li).textContent = s2;
      const sum = s1 + s2;
      $(".b1", li).style.width = sum ? `${(s1 / sum) * 100}%` : "0";
      $(".b2", li).style.width = sum ? `${(s2 / sum) * 100}%` : "0";
      li.title = `${day} december: ${names.p1} ${s1}, ${names.p2} ${s2}`;
    });
  }

  function renderLog() {
    const log = $("#log");
    const { log: entries, names } = state;
    if (!entries.length) {
      log.innerHTML = '<li class="log-empty">Inga lyssningar ännu ❄️</li>';
      return;
    }
    const fmt = new Intl.DateTimeFormat("sv-SE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    log.innerHTML = "";
    for (const e of entries) {
      const li = document.createElement("li");
      li.style.setProperty("--lc", PLAYER_COLOR[e.p]);
      const who = document.createElement("span");
      const place = PLACES[e.pl];
      who.textContent = (place ? `${place.emoji} ${names[e.p]} hörde den ${place.phrase}` : `🎶 ${names[e.p]} hörde den`)
        + (e.prophecy ? " · 🔮 profetian slog in!" : "");
      li.classList.toggle("prophecy-hit", Boolean(e.prophecy));
      const when = document.createElement("time");
      when.dateTime = new Date(e.t).toISOString();
      when.textContent = fmt.format(new Date(e.t));
      li.append(who, when);
      log.appendChild(li);
    }
  }

  /* ================= Dagens fun fact (en per tävlingsdag) ================= */
  const facts = window.MARIAH_FACTS;
  const tints = ["#c8102e", "#0f7a4a", "#b8860b", "#8e2de2", "#1f6fd1"];
  let selectedDay = null; // null = följ dagens datum

  function renderFact() {
    const el = $("#fact");
    const today = state ? todayNum() : 0;
    const day = selectedDay ?? today;
    const prevDay = el.dataset.day;
    $$(".door").forEach((d, i) => {
      d.classList.toggle("selected", i + 1 === day && day !== today);
      d.classList.toggle("unlocked", i + 1 <= today);
    });
    $("#fact-prev").disabled = day <= 1;
    $("#fact-next").disabled = day >= today;
    renderDayTotal(day, today);

    if (day === 0) {
      if (prevDay === "0") return;
      el.dataset.day = "0";
      el.className = "fact locked";
      el.style.setProperty("--fc", "#555");
      el.innerHTML = '<div class="emoji">🔒</div><div><h3></h3><p></p></div>';
      $("h3", el).textContent = "Första luckan öppnas 1 december";
      $("p", el).textContent = "Varje dag under tävlingen dyker en ny fun fact om låten upp här. 24 dagar, 24 fakta.";
      return;
    }
    if (prevDay === String(day)) return;
    const f = facts[day - 1];
    el.dataset.day = String(day);
    el.className = "";
    void el.offsetWidth; // starta om in-animationen
    el.className = "fact";
    el.style.setProperty("--fc", tints[(day - 1) % tints.length]);
    el.innerHTML = '<div class="emoji"></div><div><h3></h3><p></p></div>';
    $(".emoji", el).textContent = f.emoji;
    $("h3", el).textContent = f.teaser;
    $("p", el).textContent = f.text;
  }

  // Totala spelningar (båda spelarna) för den valda dagen
  function renderDayTotal(day, today) {
    const p1 = day ? dayCount("p1", day) : 0;
    const p2 = day ? dayCount("p2", day) : 0;
    const totalEl = $("#day-total");
    const text = day ? String(p1 + p2) : "–";
    if (totalEl.textContent !== text) {
      const grew = totalEl.textContent !== "–" && Number(text) > Number(totalEl.textContent);
      totalEl.textContent = text;
      if (grew) {
        totalEl.classList.remove("bump");
        void totalEl.offsetWidth;
        totalEl.classList.add("bump");
      }
    }
    $("#day-p1").textContent = `${initial(state?.names.p1 ?? "M")} ${p1}`;
    $("#day-p2").textContent = `${initial(state?.names.p2 ?? "G")} ${p2}`;
    $("#fact-day").textContent = day === 0 ? "Idag" : day === today ? `Idag · ${day} dec` : `${day} december`;
    $(".day-total-sub").textContent = p1 + p2 === 1 ? "spelning" : "spelningar";
  }

  const initial = (name) => [...name.trim()][0]?.toUpperCase() ?? "?";

  function showFactDay(day, manual) {
    const today = todayNum();
    if (day < 1 || day > today) return;
    selectedDay = day === today ? null : day;
    renderFact();
    if (manual) window.XmasAudio.ding();
  }

  $("#fact-prev").addEventListener("click", () => showFactDay((selectedDay ?? todayNum()) - 1, true));
  $("#fact-next").addEventListener("click", () => showFactDay((selectedDay ?? todayNum()) + 1, true));
  $("#calendar").addEventListener("click", (e) => {
    const door = e.target.closest(".door");
    if (!door || !state) return;
    const day = [...door.parentNode.children].indexOf(door) + 1;
    if (day > todayNum()) { toast(`🔒 Lucka ${day} är inte öppen än`); return; }
    showFactDay(day, true);
    if (matchMedia("(max-width: 1099px)").matches) {
      $(".cal-detail").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  });

  /* ================= Intro + låten (YouTube) ================= */
  const INTRO_ID = "1giQVuoTAFM"; // Mariah Carey – IT'S TIME!!
  const INTRO_END = 17; // sekunder
  const introEl = $("#intro");
  const introSoundBtn = $("#intro-sound");
  const musicBtn = $("#music");
  const songCard = $(".song");

  let introPlayer = null;
  let song = null;
  let songReady = false;
  let songPending = false; // introt är klart men spelaren inte redo än
  let introDone = false;
  let autoMuted = false; // webbläsaren blockerade ljud → vi spelar tyst tills någon klickar
  let introTick = null;

  const playing = (p) => p && p.getPlayerState?.() === YT.PlayerState.PLAYING;
  const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

  // Starta uppspelning; om webbläsaren vägrar ljud, starta ljudlöst istället.
  function playWithFallback(player, onMuted) {
    player.playVideo();
    setTimeout(() => {
      if (!playing(player)) {
        player.mute();
        player.playVideo();
        onMuted();
      }
    }, 1200);
  }

  function setMusicUi(isPlaying) {
    musicBtn.setAttribute("aria-pressed", String(isPlaying));
    $(".music-icon", musicBtn).textContent = isPlaying ? "❚❚" : "▶";
    $(".music-label", musicBtn).textContent = isPlaying ? "Pausa låten" : "Spela låten";
    $("#song-toggle").textContent = isPlaying ? "❚❚" : "▶";
    songCard.classList.toggle("playing", isPlaying);
  }

  function setMuteUi() {
    const muted = song?.isMuted?.() ?? false;
    $("#song-mute").textContent = muted ? "🔇" : "🔊";
  }

  function startSong() {
    if (!songReady) { songPending = true; return; }
    if (autoMuted) song.mute();
    playWithFallback(song, () => {
      autoMuted = true;
      setMuteUi();
      toast("🔇 Tryck var som helst för att slå på ljudet");
    });
    setTimeout(setMuteUi, 1500);
  }

  function finishIntro() {
    if (introDone) return;
    introDone = true;
    clearInterval(introTick);
    introPlayer?.pauseVideo?.();
    introEl.classList.add("closing");
    setTimeout(() => { introEl.hidden = true; }, 800);
    setTimeout(() => peek("It's tiiime! 🎄 Välkommen till Mariahton!", 3400, 2), 900);
    try { localStorage.setItem(INTRO_KEY, stockholmDate()); } catch {}
    startSong();
  }

  // Introt visas bara en gång per dag (svensk tid). 🎬-knappen visar det igen.
  const INTRO_KEY = "mariahton:intro-seen";
  function stockholmDate() {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(new Date());
  }
  let introSeenToday = false;
  try { introSeenToday = localStorage.getItem(INTRO_KEY) === stockholmDate(); } catch {}
  if (introSeenToday) {
    introDone = true;
    introEl.hidden = true;
    setTimeout(() => peek("Välkommen tillbaka, dahling! 💋", 3200), 700);
    startSong();
  }

  function showIntro() {
    introDone = false;
    introEl.hidden = false;
    introEl.classList.remove("closing");
    $("#intro-progress").style.width = "0";
    if (song && songReady) song.pauseVideo();
    if (introPlayer?.seekTo) {
      introPlayer.seekTo(0, true);
      introPlayer.unMute();
      introPlayer.playVideo();
      trackIntro();
    }
  }

  function trackIntro() {
    clearInterval(introTick);
    introTick = setInterval(() => {
      const t = introPlayer?.getCurrentTime?.() ?? 0;
      $("#intro-progress").style.width = `${Math.min(100, (t / INTRO_END) * 100)}%`;
      if (t >= INTRO_END - 0.15) finishIntro();
    }, 200);
  }

  window.onYouTubeIframeAPIReady = () => {
    introPlayer = new YT.Player("intro-yt", {
      host: "https://www.youtube-nocookie.com",
      videoId: INTRO_ID,
      playerVars: { start: 0, end: INTRO_END, controls: 0, disablekb: 1, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3 },
      events: {
        onReady: () => {
          if (introDone) return;
          playWithFallback(introPlayer, () => { introSoundBtn.hidden = false; autoMuted = true; });
          trackIntro();
        },
        onStateChange: (e) => { if (e.data === YT.PlayerState.ENDED) finishIntro(); },
        onError: finishIntro,
      },
    });

    song = new YT.Player("yt", {
      host: "https://www.youtube-nocookie.com",
      videoId: VIDEO_ID,
      // Startar på 0:50. YouTubes egen loop börjar om från 0:00, så vi loopar själva.
      playerVars: { controls: 0, rel: 0, playsinline: 1, start: SONG_START },
      events: {
        onReady: () => {
          songReady = true;
          if (songPending) startSong();
        },
        onStateChange: (e) => {
          if (e.data === YT.PlayerState.ENDED) {
            song.seekTo(SONG_START, true);
            song.playVideo();
          }
          setMusicUi(e.data === YT.PlayerState.PLAYING);
        },
      },
    });
  };

  // Om YouTube inte laddar alls (t.ex. blockerat) – fastna inte i introt.
  setTimeout(() => { if (!introPlayer?.getPlayerState) finishIntro(); }, 8000);

  // Första klicket var som helst låser upp ljudet om webbläsaren blockerade det.
  document.addEventListener("pointerdown", () => {
    if (!autoMuted) return;
    autoMuted = false;
    introSoundBtn.hidden = true;
    if (!introDone) introPlayer?.unMute?.();
    song?.unMute?.();
    setTimeout(setMuteUi, 200);
  });

  // Förlopp för låten
  setInterval(() => {
    if (!songReady) return;
    const t = song.getCurrentTime() || 0;
    const d = song.getDuration() || SONG_SECONDS;
    $("#song-progress").style.width = `${(t / d) * 100}%`;
    $("#song-time").textContent = fmtTime(t);
  }, 500);

  function toggleSong() {
    if (!songReady) return;
    if (playing(song)) song.pauseVideo();
    else { song.unMute(); song.playVideo(); }
    setTimeout(setMuteUi, 200);
  }

  introSoundBtn.addEventListener("click", () => { introSoundBtn.hidden = true; });
  $("#intro-skip").addEventListener("click", finishIntro);
  $("#replay-intro").addEventListener("click", showIntro);
  musicBtn.addEventListener("click", toggleSong);
  $("#song-toggle").addEventListener("click", toggleSong);
  $("#song-mute").addEventListener("click", () => {
    if (!songReady) return;
    song.isMuted() ? song.unMute() : song.mute();
    setTimeout(setMuteUi, 150);
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !introDone) finishIntro(); });

  /* ================= Interaktion ================= */
  // Mariah kikar upp i hörnet med en pratbubbla
  const MARIAH_IMGS = ["/mariah.webp", "/mariah-sleigh.webp", "/mariah-arms.webp", "/mariah-gifts.jpg", "/mariah-whistle.jpg"];

  function peek(msg, ms = 2800, variant = Math.floor(Math.random() * MARIAH_IMGS.length), opts = {}) {
    const el = $("#peek");
    const img = $("#peek-img");
    img.src = MARIAH_IMGS[variant];
    img.dataset.v = String(variant);
    $(".peek-text", el).textContent = dahling(msg);
    $(".peek-places", el).hidden = !opts.places;
    el.classList.toggle("choosing", Boolean(opts.places));
    el.classList.remove("show");
    void el.offsetWidth;
    el.classList.add("show");
    setPeekTimer(ms);
  }

  // Byt bara texten (Mariah står kvar) och stäng av platsknapparna
  function peekSay(msg, ms = 2600) {
    const el = $("#peek");
    $(".peek-text", el).textContent = dahling(msg);
    $(".peek-places", el).hidden = true;
    el.classList.remove("choosing");
    setPeekTimer(ms);
  }

  function setPeekTimer(ms) {
    clearTimeout(peek.timer);
    peek.timer = setTimeout(() => $("#peek").classList.remove("show", "choosing"), ms);
  }

  function toast(msg) {
    const t = $("#toast");
    t.textContent = dahling(msg);
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  const CHEERS = [
    "Haha, jag fick dig, {name}! 😘",
    "Aj då! Jag fick dig igen 😱",
    "All I want for Christmas is… att slippa den 🙈",
    "Ännu en lyssning, motståndaren jublar 🎉",
    "Min visselton hann ifatt dig 🎤",
    "Ho ho ho… nej! 🎅",
    "Bjällrorna har talat 🔔",
    "Du kan inte fly från mig, {name} ❄️",
    "Dahling, du hörde mig igen 💋",
    "Fjärilarna såg allt 🦋",
  ];

  const QUOTES = [
    "Dahling! 💋",
    "It's tiiime! 🎄",
    "I don't know her 💅",
    "Julen är min, dahling 👑",
    "Butterflies forever 🦋",
    "Vem behöver mistel när man har mig? 💖",
    "Lyssna minst, vinn mest 😘",
    "Min visselton når hela vägen till Sverige 🎤",
    "Paketen? Nej tack, jag vill bara ha YOU 🎁",
    "Hör ni visseltonen? Det är jag 🎤🦋",
  ];

  // Fotoväggen: klicka på en bild så kikar just den Mariah fram.
  // 🤫 Hemlighet: tryck på polaroiderna i ordning från vänster till höger (inom 6 s)
  // så startar "Mariahs hemliga melodi", ett härma-spel. Inget i gränssnittet avslöjar det.
  const polaroids = $$(".polaroid");
  const wall = $(".photowall");
  const wallHint = $(".photowall h2 small");
  const WALL_HINT = wallHint.textContent;
  const NOTES = [784, 880, 1047, 1175, 1319]; // G5 A5 C6 D6 E6 – en ton per Mariah
  const MELODY_KEY = "mariahton:melody-best";
  const SECRET = "01234";
  let secretTaps = [];
  const game = { on: false, seq: [], pos: 0, accepting: false, round: 0, best: 0, timers: [] };
  try { game.best = Number(localStorage.getItem(MELODY_KEY)) || 0; } catch {}

  const later = (fn, ms) => game.timers.push(setTimeout(fn, ms));

  function setHint(text) {
    wallHint.textContent = text;
    if (!game.on) return;
    const quit = document.createElement("button");
    quit.className = "quit-melody";
    quit.textContent = "avsluta ✕";
    quit.addEventListener("click", (e) => { e.stopPropagation(); endGame(); });
    wallHint.append(" ", quit);
  }

  function light(i, ms) {
    const b = polaroids[i];
    b.classList.remove("lit");
    void b.offsetWidth;
    b.classList.add("lit");
    window.XmasAudio.note(NOTES[i], ms / 1000);
    setTimeout(() => b.classList.remove("lit"), ms * 0.85);
  }

  function startGame() {
    game.on = true;
    game.seq = [];
    game.round = 0;
    wall.classList.add("melody-mode");
    setHint("🤫 Mariahs hemliga melodi");
    peek("Psst… du hittade min hemliga melodilek 🤫 Lyssna och härma mig!", 3800, 4);
    window.XmasAudio.whistle();
    later(nextRound, 2200);
  }

  function nextRound() {
    game.round += 1;
    game.seq.push(Math.floor(Math.random() * polaroids.length));
    game.pos = 0;
    game.accepting = false;
    setHint(`🎶 Runda ${game.round} · Mariah sjunger… · Rekord ${game.best}`);
    const speed = Math.max(240, 600 - game.round * 28); // snabbare för varje runda
    game.seq.forEach((i, n) => later(() => light(i, speed), 500 + n * (speed + 110)));
    later(() => {
      game.accepting = true;
      setHint(`🎤 Runda ${game.round} · Din tur! · Rekord ${game.best}`);
    }, 500 + game.seq.length * (speed + 110));
  }

  function input(i) {
    if (!game.accepting) return;
    light(i, 260);
    if (game.seq[game.pos] !== i) return fail();
    game.pos += 1;
    if (game.pos < game.seq.length) return;
    game.accepting = false;
    if (game.round % 5 === 0) {
      const r = wall.getBoundingClientRect();
      window.XmasFx.burst(r.left + r.width / 2, r.top + r.height / 2, "#f7c948");
      window.XmasFx.mixed();
      peek(`${game.round} rundor! Du sjunger nästan som jag 🎤`, 2400, 4);
    }
    later(nextRound, 900);
  }

  function fail() {
    game.accepting = false;
    window.XmasAudio.buzz();
    const score = game.round - 1;
    if (score > game.best) {
      game.best = score;
      try { localStorage.setItem(MELODY_KEY, String(score)); } catch {}
      const r = wall.getBoundingClientRect();
      window.XmasFx.burst(r.left + r.width / 2, r.top + r.height / 2, "#ff7ad9");
      for (let n = 0; n < 4; n++) setTimeout(() => window.XmasFx.mixed(), n * 200);
      peek(`🏆 Nytt rekord: ${score} ${score === 1 ? "runda" : "rundor"}! Visseltonen sitter 🎤`, 3600, 4);
      setHint(`🏆 Nytt rekord: ${score}!`);
    } else {
      peek(`Fel ton, dahling! 🙈 Du klarade ${score} ${score === 1 ? "runda" : "rundor"}.`, 3200, 2);
      setHint(`🙈 Fel ton! ${score} ${score === 1 ? "runda" : "rundor"} · Rekord ${game.best}`);
    }
    later(endGame, 2600);
  }

  function endGame() {
    game.timers.forEach(clearTimeout);
    game.timers = [];
    game.on = false;
    game.accepting = false;
    polaroids.forEach((b) => b.classList.remove("lit"));
    wall.classList.remove("melody-mode");
    wallHint.textContent = WALL_HINT;
  }

  polaroids.forEach((b, i) => b.addEventListener("click", () => {
    if (game.on) { input(i); return; }

    b.classList.remove("pop");
    void b.offsetWidth;
    b.classList.add("pop");
    const r = b.getBoundingClientRect();
    window.XmasFx.burst(r.left + r.width / 2, r.top + r.height / 2, "#ff7ad9");
    window.XmasAudio.ding();
    peek(QUOTES[Math.floor(Math.random() * QUOTES.length)], 3000, Number(b.dataset.mariah));

    // Hemlig kombination: bilderna i ordning vänster → höger
    const now = Date.now();
    secretTaps = secretTaps.filter((t) => now - t.at < 6000).concat({ i, at: now });
    if (secretTaps.slice(-SECRET.length).map((t) => t.i).join("") === SECRET) {
      secretTaps = [];
      startGame();
    }
  }));

  /* ================= Ledarfirande ================= */
  const leaderOf = (c) => (c.p1 < c.p2 ? "p1" : c.p2 < c.p1 ? "p2" : null);

  function celebrateLead(p) {
    const el = $("#lead");
    const other = p === "p1" ? "p2" : "p1";
    $(".lead-name", el).textContent = `${state.names[p]} leder!`;
    $(".lead-sub", el).textContent =
      `${state.names[other]} har hört låten för mycket 🙈 · ${state.counts[p]} mot ${state.counts[other]}`;
    el.hidden = false;
    el.classList.remove("closing");
    window.XmasAudio.whistle();
    window.XmasFx.burst(innerWidth / 2, innerHeight / 2, "#ff7ad9");
    for (let i = 0; i < 3; i++) setTimeout(() => window.XmasFx.mixed(), i * 250);
    clearTimeout(celebrateLead.timer);
    celebrateLead.timer = setTimeout(closeLead, 3800);
  }

  function closeLead() {
    const el = $("#lead");
    if (el.hidden) return;
    el.classList.add("closing");
    setTimeout(() => { el.hidden = true; el.classList.remove("closing"); }, 400);
  }
  $("#lead").addEventListener("click", closeLead);

  // Klick på "Jag hörde den!": registreras direkt och Mariah poppar upp på en gång.
  // Platsen väljs (frivilligt) i hennes pratbubbla, utan att något blockerar sidan.
  let pendingAdd = null; // väntande registrering, så platsen inte hamnar på fel lyssning
  let placeFor = null; // spelaren Mariah just frågar om plats

  function onHit(e) {
    const player = e.currentTarget.dataset.hit;
    if (busy) return;
    busy = true;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    window.XmasFx.burst(x, rect.top, PLAYER_COLOR[player]);
    window.XmasFx.floatText(x, rect.top, "+1 🎶");
    window.XmasAudio.whistle();

    placeFor = player;
    const cheer = CHEERS[Math.floor(Math.random() * CHEERS.length)].replace("{name}", state.names[player]);
    peek(`${cheer} Var hörde du mig?`, 12000, undefined, { places: true });

    pendingAdd = api({ action: "add", player })
      .then((data) => { render(data); return true; })
      .catch((err) => {
        placeFor = null;
        peekSay(`⚠️ ${err.message}`, 3000);
        return false;
      })
      .finally(() => { busy = false; });
  }

  async function choosePlace(key) {
    const player = placeFor;
    if (!player) return;
    placeFor = null;
    const pl = PLACES[key];
    const fulfilled = window.mariahProphecy(state.today, player).place === key;
    peekSay(fulfilled ? "🔮 Vänta lite… det här har jag sett förut…" : `${pl.emoji} ${pl.label.split(" /")[0]}! Jag visste det 😘`, fulfilled ? 1800 : 2400);
    if (!(await pendingAdd)) return;
    if (fulfilled) lastLocalProphecy = { player, at: Date.now() };
    try {
      render(await api({ action: "setplace", player, place: key, prophecy: fulfilled }));
    } catch (err) {
      toast(`⚠️ ${err.message}`);
    }
  }

  async function onUndo(e) {
    const player = e.currentTarget.dataset.undo;
    if (busy || !confirm(`Ångra ${state.names[player]}s senaste lyssning?`)) return;
    busy = true;
    try {
      render(await api({ action: "undo", player }));
      toast("Ångrat ↩️");
    } catch (err) {
      toast(`⚠️ ${err.message}`);
    } finally {
      busy = false;
    }
  }

  async function onRename(e) {
    const player = e.currentTarget.dataset.rename;
    const name = prompt("Nytt namn:", state?.names[player] ?? "");
    if (!name || !name.trim()) return;
    try {
      render(await api({ action: "rename", player, name }));
    } catch (err) {
      toast(`⚠️ ${err.message}`);
    }
  }

  /* ================= 1. Var hörde du den? ================= */
  // Nycklarna måste matcha PLACES i api/hits.js
  const PLACES = {
    mat: { short: "Mataffär", label: "Mataffär", emoji: "🛒", phrase: "i mataffären" },
    radio: { short: "Radio", label: "Radio", emoji: "📻", phrase: "på radion" },
    stream: { short: "Spotify", label: "Spotify / streaming", emoji: "🎧", phrase: "på Spotify" },
    jobb: { short: "Jobbet", label: "Jobbet / skolan", emoji: "💼", phrase: "på jobbet" },
    fest: { short: "Fest", label: "Fest", emoji: "🎉", phrase: "på en fest" },
    bil: { short: "Bilen", label: "Bilen", emoji: "🚗", phrase: "i bilen" },
    tv: { short: "TV", label: "TV / film", emoji: "📺", phrase: "på TV" },
    butik: { short: "Butik", label: "Butik / galleria", emoji: "🏬", phrase: "i en butik" },
    social: { short: "Sociala medier", label: "Sociala medier", emoji: "📱", phrase: "på sociala medier" },
  };
  for (const [key, pl] of Object.entries(PLACES)) {
    const b = document.createElement("button");
    b.className = "peek-place";
    b.innerHTML = '<span class="pp-emoji" aria-hidden="true"></span><span class="pp-label"></span>';
    $(".pp-emoji", b).textContent = pl.emoji;
    $(".pp-label", b).textContent = pl.short;
    b.title = pl.label;
    b.setAttribute("aria-label", pl.label);
    b.addEventListener("click", () => choosePlace(key));
    $(".peek-places").appendChild(b);
  }

  // Farligaste platserna (båda spelarna tillsammans)
  function renderPlaces() {
    const totals = {};
    for (const [field, n] of Object.entries(state.places ?? {})) {
      const key = field.split(":")[1];
      if (n > 0 && PLACES[key]) totals[key] = (totals[key] ?? 0) + n;
    }
    const top = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const el = $("#places-top");
    el.hidden = !top.length;
    el.innerHTML = top.length ? '<span class="places-title">Farligast:</span>' : "";
    for (const [key, n] of top) {
      const chip = document.createElement("span");
      chip.className = "place-chip";
      chip.textContent = `${PLACES[key].emoji} ${PLACES[key].label.split(" /")[0]} ${n}`;
      el.appendChild(chip);
    }
  }

  /* ================= Profetian slår in! ================= */
  const seenProphecies = new Set();
  let lastLocalProphecy = null;
  const prophecyEl = $("#prophecy-event");

  // Varje lyssning med prophecy-flagga triggar händelsen en gång per enhet.
  // Vid första laddningen markeras gamla som sedda utan att något händer.
  function detectProphecies(live) {
    for (const e of state.log ?? []) {
      if (!e.prophecy) continue;
      const id = `${e.p}:${e.t}`;
      if (seenProphecies.has(id)) continue;
      seenProphecies.add(id);
      if (!live) continue;
      const own = lastLocalProphecy?.player === e.p && Date.now() - lastLocalProphecy.at < 20000;
      prophecyEvent(e.p, e.pl, own);
    }
  }

  function prophecyEvent(player, placeKey, own) {
    const name = state.names[player];
    const place = PLACES[placeKey];
    const prophecy = window.mariahProphecy(state.today, player);
    $(".pe-title", prophecyEl).textContent = own ? `${name}, Mariah såg det komma!` : `${name}s profetia slog in!`;
    $(".pe-quote", prophecyEl).textContent = `”${prophecy.text}”`;
    $(".pe-sub", prophecyEl).textContent = `${name} hörde låten ${place?.phrase ?? "precis där"}. Mariah har aldrig fel 💅`;

    prophecyEl.hidden = false;
    prophecyEl.classList.remove("closing");
    document.body.classList.add("prophecy-mode");

    // Ljud: visseltoner som stiger + klockspel
    window.XmasAudio.whistle();
    setTimeout(() => window.XmasAudio.ding(), 500);
    setTimeout(() => window.XmasAudio.whistle(), 1100);
    setTimeout(() => window.XmasAudio.ding(), 1700);
    setTimeout(() => window.XmasAudio.whistle(), 2300);

    // Konfettiregn, fjärilsstorm
    const colors = ["#f7c948", "#ff7ad9", "#ffffff", "#8e2de2"];
    for (let i = 0; i < 14; i++) {
      setTimeout(() => window.XmasFx.burst(Math.random() * innerWidth, innerHeight * (0.1 + Math.random() * 0.5), colors[i % colors.length]), i * 280);
    }
    for (let i = 0; i < 24; i++) setTimeout(() => window.XmasFx.mixed(), i * 120);

    clearTimeout(prophecyEvent.timer);
    prophecyEvent.timer = setTimeout(closeProphecyEvent, 8000);
  }

  function closeProphecyEvent() {
    if (prophecyEl.hidden) return;
    clearTimeout(prophecyEvent.timer);
    prophecyEl.classList.add("closing");
    setTimeout(() => {
      prophecyEl.hidden = true;
      prophecyEl.classList.remove("closing");
      document.body.classList.remove("prophecy-mode");
    }, 500);
  }
  prophecyEl.addEventListener("click", closeProphecyEvent);

  /* ================= 8. Dagens Mariah-dom ================= */
  function renderProphecies() {
    for (const p of ["p1", "p2"]) {
      const { text, place } = window.mariahProphecy(state.today, p);
      const el = $(`[data-prophecy="${p}"]`);
      el.textContent = `🔮 ${text}`;
      // Visa vilken platsknapp som får profetian att slå in
      el.dataset.target = PLACES[place] ? `${PLACES[place].emoji} ${PLACES[place].short}` : "";
      el.title = "Dagens Mariah-dom. Hör du låten och väljer den platsen slår profetian in!";
    }
  }

  /* ================= 3. Visseltonsutmaningen ================= */
  const whistleSheet = $("#whistle");
  const ME_KEY = "mariahton:me";
  let me = null;
  try { me = localStorage.getItem(ME_KEY); } catch {}

  function renderWhistle() {
    const { names, whistle = {} } = state;
    for (const p of ["p1", "p2"]) {
      for (const b of $$(`[data-who="${p}"]`)) {
        b.textContent = names[p];
        b.classList.toggle("active", me === p);
      }
      $(`#whistle-rec-${p}`).textContent = `${names[p]} ${whistle[p] ? window.WhistleGame.fmt(whistle[p]) : "–"}`;
    }
  }

  window.WhistleGame.init(
    $("#whistle-canvas"),
    {
      msg: $("#whistle-msg"),
      time: $("#whistle-time"),
      breath: $("#whistle-breath"),
      stage: $(".whistle-stage"),
      canStart: () => {
        if (me) return true;
        $("#whistle-msg").textContent = "Välj vem du är först 👆";
        return false;
      },
    },
    async (ms) => {
      if (!me) return;
      try {
        const data = await api({ action: "whistle", player: me, ms });
        render(data);
        if (data.record) {
          $("#whistle-msg").textContent += " · 🏆 Nytt rekord!";
          window.XmasFx.burst(innerWidth / 2, innerHeight / 2, "#ff7ad9");
        }
      } catch (err) {
        $("#whistle-msg").textContent = `⚠️ ${err.message}`;
      }
    },
  );

  $$("[data-who]").forEach((b) => b.addEventListener("click", () => {
    me = b.dataset.who;
    try { localStorage.setItem(ME_KEY, me); } catch {}
    renderWhistle();
    $("#whistle-msg").textContent = "Håll in här för att börja 🎶";
  }));

  function openWhistle() {
    whistleSheet.hidden = false;
    if (state) renderWhistle();
    // Pausa låten medan man visslar
    if (songReady && playing(song)) { song.pauseVideo(); openWhistle.resume = true; }
    requestAnimationFrame(() => window.WhistleGame.start());
  }
  function closeWhistle() {
    window.WhistleGame.stop();
    whistleSheet.hidden = true;
    if (openWhistle.resume) { song.playVideo(); openWhistle.resume = false; }
  }
  $("#open-whistle").addEventListener("click", openWhistle);
  $("#whistle-close").addEventListener("click", closeWhistle);

  /* ================= Pushnotiser ================= */
  const notifySheet = $("#notify");
  const PUSH_PLAYER_KEY = "mariahton:push-player";
  const pushSupported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  let swReg = null;

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").then((r) => { swReg = r; updateNotifyUi(); }).catch(() => {});
  }

  // VAPID-nyckeln kommer base64url-kodad; PushManager vill ha bytes
  function keyToBytes(b64) {
    const pad = "=".repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }

  async function pushApi(body) {
    const res = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Kunde inte nå servern");
    return data;
  }

  const currentSub = async () => (swReg ? swReg.pushManager.getSubscription() : null);

  async function updateNotifyUi(msg) {
    const status = $("#notify-status");
    const on = $("#notify-on");
    const sub = pushSupported ? await currentSub() : null;
    let pushPlayer = null;
    try { pushPlayer = localStorage.getItem(PUSH_PLAYER_KEY); } catch {}
    const active = !!sub && Notification.permission === "granted";

    $("#open-notify").textContent = active ? "🔔" : "🔕";
    $("#notify-ios").hidden = !(isIOS && !isStandalone);
    $("#notify-test").hidden = !active;
    $("#notify-off").hidden = !active;
    on.hidden = active;
    on.disabled = false;

    if (!pushSupported) {
      status.textContent = isIOS && !isStandalone
        ? "Lägg till sidan på hemskärmen först, så går notiser att slå på."
        : "Den här webbläsaren stöder tyvärr inte pushnotiser.";
      on.disabled = true;
    } else if (Notification.permission === "denied") {
      status.textContent = "🚫 Notiser är blockerade för sidan. Tillåt dem i webbläsarens inställningar och försök igen.";
      on.disabled = true;
    } else if (active) {
      const name = state?.names?.[pushPlayer] ?? "dig";
      const other = state?.names?.[pushPlayer === "p1" ? "p2" : "p1"] ?? "den andra";
      status.textContent = `✅ På! Den här enheten får en notis när ${other} hör låten (registrerad som ${name}).`;
    } else {
      status.textContent = "Notiser är avstängda på den här enheten.";
    }
    if (msg) status.textContent = msg;
  }

  async function enablePush() {
    if (!me) { updateNotifyUi("Välj vem du är först 👆"); return; }
    const on = $("#notify-on");
    on.disabled = true;
    try {
      // Måste ske direkt i klicket, annars blockerar vissa webbläsare frågan
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { await updateNotifyUi(); return; }
      swReg ??= await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const { publicKey } = await (await fetch("/api/push")).json();
      if (!publicKey) throw new Error("Servern saknar notisnyckel");
      const sub = (await swReg.pushManager.getSubscription())
        ?? (await swReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) }));
      await pushApi({ action: "subscribe", player: me, subscription: sub.toJSON() });
      try { localStorage.setItem(PUSH_PLAYER_KEY, me); } catch {}
      const { sent, total } = await pushApi({ action: "test", player: me });
      await updateNotifyUi(sent ? "✅ Klart! En testnotis är på väg 💋" : testResultText(sent, total));
      window.XmasAudio.ding();
    } catch (err) {
      await updateNotifyUi(`⚠️ ${err.message}`);
    }
  }

  function testResultText(sent, total) {
    if (sent) return "📨 Testnotis skickad!";
    if (!total) return "⚠️ Hittade ingen registrerad enhet. Slå av och på igen.";
    return "⚠️ Enheten är registrerad, men notisen gick inte fram just nu. Försök igen om en stund.";
  }

  async function disablePush() {
    try {
      const sub = await currentSub();
      let pushPlayer = me;
      try { pushPlayer = localStorage.getItem(PUSH_PLAYER_KEY) || me; } catch {}
      if (sub) {
        if (pushPlayer) await pushApi({ action: "unsubscribe", player: pushPlayer, endpoint: sub.endpoint }).catch(() => {});
        await sub.unsubscribe();
      }
      try { localStorage.removeItem(PUSH_PLAYER_KEY); } catch {}
      await updateNotifyUi("Notiserna är avstängda.");
    } catch (err) {
      await updateNotifyUi(`⚠️ ${err.message}`);
    }
  }

  // Byter man "Jag är" medan notiser är på flyttas enheten till rätt spelare
  async function syncPushPlayer() {
    const sub = await currentSub();
    if (!sub || !me || Notification.permission !== "granted") return;
    let pushPlayer = null;
    try { pushPlayer = localStorage.getItem(PUSH_PLAYER_KEY); } catch {}
    if (pushPlayer === me) return;
    await pushApi({ action: "subscribe", player: me, subscription: sub.toJSON() }).catch(() => {});
    try { localStorage.setItem(PUSH_PLAYER_KEY, me); } catch {}
  }

  $("#open-notify").addEventListener("click", () => {
    notifySheet.hidden = false;
    if (state) renderWhistle();
    updateNotifyUi();
  });
  $("#notify-close").addEventListener("click", () => { notifySheet.hidden = true; });
  notifySheet.addEventListener("click", (e) => { if (e.target === notifySheet) notifySheet.hidden = true; });
  $("#notify-on").addEventListener("click", enablePush);
  $("#notify-off").addEventListener("click", disablePush);
  $("#notify-test").addEventListener("click", async () => {
    try {
      const { sent, total } = await pushApi({ action: "test", player: localStorage.getItem(PUSH_PLAYER_KEY) || me });
      updateNotifyUi(testResultText(sent, total));
    } catch (err) {
      updateNotifyUi(`⚠️ ${err.message}`);
    }
  });
  $$("[data-who]").forEach((b) => b.addEventListener("click", () => { syncPushPlayer().then(() => updateNotifyUi()); }));
  updateNotifyUi();

  /* ================= 2. Kröningen efter julafton ================= */
  const crownEl = $("#crown");
  const CROWN_KEY = "mariahton:crown-seen";

  function showCrown() {
    const { counts, names, year, whistle = {} } = state;
    const [a, b] = [counts.p1, counts.p2];
    const winner = a === b ? null : a < b ? "p1" : "p2";
    const loser = winner === "p1" ? "p2" : winner === "p2" ? "p1" : null;

    if (winner) {
      $("#crown-kicker").textContent = `👑 Mariahton-mästare ${year} 👑`;
      $("#crown-title").textContent = names[winner];
      $("#crown-sub").textContent = `hörde låten bara ${counts[winner]} ${counts[winner] === 1 ? "gång" : "gånger"} och står emot Mariah bäst av alla!`;
      $("#crown-loser").textContent = `${names[loser]}: Mariah fick dig ${counts[loser]} gånger 🙈 Bättre lycka nästa jul, dahling!`;
    } else {
      $("#crown-kicker").textContent = `🤝 Mariahton ${year}`;
      $("#crown-title").textContent = "Oavgjort!";
      $("#crown-sub").textContent = `Båda hörde låten ${a} gånger. Mariah vann över er båda 💋`;
      $("#crown-loser").textContent = "";
    }

    // Sammanfattning
    let worst = null;
    for (let d = 1; d <= 24; d++) {
      const c = dayCount("p1", d) + dayCount("p2", d);
      if (c > 0 && (!worst || c > worst.c)) worst = { c, d };
    }
    const placeTotals = {};
    for (const [field, n] of Object.entries(state.places ?? {})) {
      const key = field.split(":")[1];
      if (n > 0) placeTotals[key] = (placeTotals[key] ?? 0) + n;
    }
    const topPlace = Object.entries(placeTotals).sort((x, y) => y[1] - x[1])[0];
    const bestWhistle = whistle.p1 || whistle.p2
      ? (whistle.p1 >= whistle.p2 ? ["p1", whistle.p1] : ["p2", whistle.p2])
      : null;
    const stats = [
      ["🎶", `${a + b}`, "lyssningar totalt"],
      ["⏱️", `${Math.round(((a + b) * SONG_SECONDS) / 60)} min`, "med Mariah"],
      ["📅", worst ? `${worst.d} dec` : "–", worst ? `värsta dagen (${worst.c} st)` : "värsta dagen"],
      ["📍", topPlace && PLACES[topPlace[0]] ? `${PLACES[topPlace[0]].emoji} ${PLACES[topPlace[0]].label.split(" /")[0]}` : "–", "farligaste platsen"],
      ["🎤", bestWhistle ? window.WhistleGame.fmt(bestWhistle[1]) : "–", bestWhistle ? `visseltonsrekord · ${names[bestWhistle[0]]}` : "visseltonsrekord"],
    ];
    const box = $("#crown-stats");
    box.innerHTML = "";
    for (const [emoji, value, label] of stats) {
      const d = document.createElement("div");
      d.className = "crown-stat";
      d.innerHTML = "<span></span><strong></strong><small></small>";
      d.children[0].textContent = emoji;
      d.children[1].textContent = value;
      d.children[2].textContent = label;
      box.appendChild(d);
    }

    crownEl.hidden = false;
    try { localStorage.setItem(CROWN_KEY, state.today); } catch {}
    const fire = () => {
      window.XmasFx.burst(innerWidth * (0.2 + Math.random() * 0.6), innerHeight * 0.4, "#f7c948");
      window.XmasFx.mixed();
    };
    fire();
    for (let i = 1; i < 6; i++) setTimeout(fire, i * 450);
  }
  $("#crown-close").addEventListener("click", () => { crownEl.hidden = true; });
  $("#open-crown").addEventListener("click", showCrown);

  function maybeAutoCrown() {
    let seen = null;
    try { seen = localStorage.getItem(CROWN_KEY); } catch {}
    if (seen === state.today) return;
    // Vänta tills introt är klart
    const wait = setInterval(() => {
      if (introEl.hidden) { clearInterval(wait); setTimeout(showCrown, 600); }
    }, 400);
  }

  /* ================= 7. Hemligt Mariah-läge ================= */
  const MODE_KEY = "mariahton:mariah-mode";
  let mariahMode = false;
  try { mariahMode = localStorage.getItem(MODE_KEY) === "1"; } catch {}

  function dahling(text) {
    if (!mariahMode || !text || /dahling/i.test(text)) return text;
    // "…var hörde du mig?" → "…var hörde du mig, dahling? 💋"
    const m = text.match(/^(.*?)([?!.…])$/s);
    return m ? `${m[1]}, dahling${m[2]} 💋` : `${text}, dahling 💋`;
  }

  function applyMariahMode() {
    document.body.classList.toggle("mariah-mode", mariahMode);
    for (const h of $$("h2")) {
      const node = [...h.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
      if (!node) continue;
      h.dataset.orig ??= node.textContent;
      node.textContent = mariahMode ? `${h.dataset.orig.trim()}, dahling ` : h.dataset.orig;
    }
    if (state) renderStatus();
  }

  let titleClicks = [];
  $(".title").addEventListener("click", () => {
    const now = Date.now();
    titleClicks = titleClicks.filter((t) => now - t < 2500).concat(now);
    if (titleClicks.length < 5) return;
    titleClicks = [];
    mariahMode = !mariahMode;
    try { localStorage.setItem(MODE_KEY, mariahMode ? "1" : "0"); } catch {}
    applyMariahMode();
    if (mariahMode) {
      window.XmasAudio.whistle();
      for (let i = 0; i < 8; i++) setTimeout(() => window.XmasFx.mixed(), i * 150);
      window.XmasFx.burst(innerWidth / 2, 80, "#ff7ad9");
      peek("Mariah-läge aktiverat 💅", 3200, 0);
    } else {
      peek("Okej, tillbaka till vardagen 😌", 2600, 2);
    }
  });
  applyMariahMode();

  /* ================= Gemensam rendering för de nya delarna ================= */
  function renderExtras(prev) {
    renderPlaces();
    renderProphecies();
    renderWhistle();
    const total = state.counts.p1 + state.counts.p2;
    const crownReady = state.phase === "after" && total > 0;
    $("#open-crown").hidden = !crownReady;
    if (crownReady && !prev) maybeAutoCrown();
  }

  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!whistleSheet.hidden) closeWhistle();
    closeProphecyEvent();
    if (!notifySheet.hidden) notifySheet.hidden = true;
    if (!crownEl.hidden) crownEl.hidden = true;
  });


  $$("[data-hit]").forEach((b) => b.addEventListener("click", onHit));
  $$("[data-undo]").forEach((b) => b.addEventListener("click", onUndo));
  $$("[data-rename]").forEach((b) => b.addEventListener("click", onRename));

  renderFact();
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
  setInterval(() => { if (state && !state.open) renderStatus(); }, 30_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
})();
