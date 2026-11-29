(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const POLL_MS = 10_000;
  const FACT_MS = 9_000;
  const SONG_SECONDS = 241; // 4:01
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
    $('.player[data-player="p1"]').classList.toggle("leading", a > b);
    $('.player[data-player="p2"]').classList.toggle("leading", b > a);
    const share = a + b === 0 ? 50 : 15 + (a / (a + b)) * 70;
    $(".tug-fill").style.width = `${share}%`;
    $(".tug-knot").style.left = `${share}%`;
    $(".gap").textContent = a === b
      ? (a === 0 ? "Ingen har hört den än!" : "Dött lopp! 🤝")
      : `${a > b ? names.p1 : names.p2} leder med ${Math.abs(a - b)}`;

    renderStats();
    renderStatus();
    renderCalendar();
    renderLog();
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
      ? `rekorddag · ${state.names[best.p]} ${best.d}/12`
      : "rekorddag";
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
    } else if (m === 12 && d > 24) {
      const winner = counts.p1 === counts.p2 ? null : counts.p1 > counts.p2 ? names.p1 : names.p2;
      text = winner ? `🏆 ${winner} vann Mariahton ${y}!` : `🤝 Mariahton ${y} slutade oavgjort!`;
    } else {
      text = countdownText(y);
    }
    $("#status").textContent = text;
  }

  function countdownText(year) {
    // 1 december 00:00 svensk tid = 30 november 23:00 UTC
    const startYear = new Date().getMonth() === 11 ? year + 1 : year;
    const ms = Date.UTC(startYear, 10, 30, 23, 0, 0) - Date.now();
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
      who.textContent = `🎶 ${names[e.p]} hörde den`;
      const when = document.createElement("time");
      when.dateTime = new Date(e.t).toISOString();
      when.textContent = fmt.format(new Date(e.t));
      li.append(who, when);
      log.appendChild(li);
    }
  }

  /* ================= Fun facts-karusell ================= */
  const facts = window.MARIAH_FACTS;
  const tints = ["#c8102e", "#0f7a4a", "#b8860b", "#8e2de2", "#1f6fd1"];
  const PER_PAGE = matchMedia("(max-width: 640px)").matches ? 1 : 2;
  const pages = Math.ceil(facts.length / PER_PAGE);
  let page = 0;
  let factTimer = null;

  function renderFacts() {
    const wrap = $("#facts");
    wrap.innerHTML = "";
    facts.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE).forEach((f, i) => {
      const idx = page * PER_PAGE + i;
      const el = document.createElement("article");
      el.className = "fact";
      el.style.setProperty("--fc", tints[idx % tints.length]);
      el.innerHTML = '<div class="emoji"></div><div><h3></h3><p></p></div>';
      $(".emoji", el).textContent = f.emoji;
      $("h3", el).textContent = f.teaser;
      $("p", el).textContent = f.text;
      wrap.appendChild(el);
    });
    $("#fact-count").textContent = `${page + 1} / ${pages}`;
    $$("#fact-dots button").forEach((d, i) => d.classList.toggle("active", i === page));
  }

  function goFact(n, manual) {
    page = (n + pages) % pages;
    renderFacts();
    if (manual) window.XmasAudio.ding();
    clearInterval(factTimer);
    factTimer = setInterval(() => goFact(page + 1), FACT_MS);
  }

  for (let i = 0; i < pages; i++) {
    const dot = document.createElement("button");
    dot.setAttribute("aria-label", `Visa fakta ${i + 1}`);
    dot.addEventListener("click", () => goFact(i, true));
    $("#fact-dots").appendChild(dot);
  }
  $("#fact-prev").addEventListener("click", () => goFact(page - 1, true));
  $("#fact-next").addEventListener("click", () => goFact(page + 1, true));
  $(".facts-wrap").addEventListener("mouseenter", () => clearInterval(factTimer));
  $(".facts-wrap").addEventListener("mouseleave", () => goFact(page));

  /* ================= Låten (YouTube) ================= */
  let yt = null;
  let ytReady = false;
  const musicBtn = $("#music");

  function setMusicUi(playing) {
    musicBtn.setAttribute("aria-pressed", String(playing));
    $(".music-icon", musicBtn).textContent = playing ? "❚❚" : "▶";
    $(".music-label", musicBtn).textContent = playing ? "Pausa låten" : "Spela låten";
  }

  window.onYouTubeIframeAPIReady = () => {
    yt = new YT.Player("yt", {
      host: "https://www.youtube-nocookie.com",
      videoId: VIDEO_ID,
      playerVars: { rel: 0, modestbranding: 1, playsinline: 1, loop: 1, playlist: VIDEO_ID },
      events: {
        onReady: () => { ytReady = true; },
        onStateChange: (e) => setMusicUi(e.data === YT.PlayerState.PLAYING),
      },
    });
  };

  musicBtn.addEventListener("click", () => {
    if (!ytReady) {
      window.open(`https://www.youtube.com/watch?v=${VIDEO_ID}`, "_blank", "noopener");
      return;
    }
    yt.getPlayerState() === YT.PlayerState.PLAYING ? yt.pauseVideo() : yt.playVideo();
  });

  /* ================= Interaktion ================= */
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  const CHEERS = [
    "All I want for Christmas is… en poäng till! 🎁",
    "Visseltonen sitter! 🎤",
    "Mariah är stolt över dig 💖",
    "Julkänslan stiger! 📈",
    "Ho ho ho, +1! 🎅",
    "Bjällrorna klingar för dig 🔔",
  ];

  async function onHit(e) {
    const player = e.currentTarget.dataset.hit;
    if (busy) return;
    busy = true;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    window.XmasFx.burst(x, rect.top, PLAYER_COLOR[player]);
    window.XmasFx.floatText(x, rect.top, "+1 🎶");
    window.XmasAudio.whistle();
    try {
      render(await api({ action: "add", player }));
      toast(CHEERS[Math.floor(Math.random() * CHEERS.length)]);
    } catch (err) {
      toast(`⚠️ ${err.message}`);
    } finally {
      busy = false;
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

  $$("[data-hit]").forEach((b) => b.addEventListener("click", onHit));
  $$("[data-undo]").forEach((b) => b.addEventListener("click", onUndo));
  $$("[data-rename]").forEach((b) => b.addEventListener("click", onRename));

  goFact(0);
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
  setInterval(() => { if (state && !state.open) renderStatus(); }, 30_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
})();
