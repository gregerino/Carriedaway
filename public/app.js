(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const POLL_MS = 10_000;
  const PLAYER_COLOR = { p1: "#ff4d6d", p2: "#2ecc8f" };

  let state = null;
  let busy = false;

  /* ---------- API ---------- */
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

  /* ---------- Rendering ---------- */
  function render(next) {
    const prev = state;
    state = next;
    const { counts, names, open } = state;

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
      $(".hit", card).disabled = !open;
      $(".undo", card).disabled = !open || counts[p] === 0;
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

    renderStatus();
    renderCalendar();
    renderLog();
  }

  function renderStatus() {
    const { today, open, counts, names } = state;
    const [y, m, d] = today.split("-").map(Number);
    let text;
    if (open && m === 12) {
      const left = 24 - d;
      text = d === 24
        ? "🎅 Julafton! Sista chansen att höra den idag!"
        : `🎄 Dag ${d} av 24 · ${left} ${left === 1 ? "dag" : "dagar"} kvar`;
    } else if (open) {
      text = "🧪 Testläge – tävlingen är öppen";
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
    return `⏳ Tävlingen startar om ${days} d ${hours} h ${mins} min – värm upp öronen!`;
  }

  function renderCalendar() {
    const cal = $("#calendar");
    const { today, days, names } = state;
    const [, m, d] = today.split("-").map(Number);
    const todayNum = m === 12 ? d : 0;
    if (!cal.children.length) {
      for (let i = 1; i <= 24; i++) {
        const li = document.createElement("li");
        li.className = `door day-${i}`;
        li.innerHTML = `<span class="door-num">${i}</span>
          <span class="door-scores"><span class="s1"></span><span class="s2"></span></span>`;
        cal.appendChild(li);
      }
    }
    [...cal.children].forEach((li, idx) => {
      const day = idx + 1;
      const iso = `${state.year}-12-${String(day).padStart(2, "0")}`;
      const s1 = days[`p1:${iso}`] ?? 0;
      const s2 = days[`p2:${iso}`] ?? 0;
      li.classList.toggle("today", day === todayNum);
      li.classList.toggle("future", day > todayNum);
      $(".s1", li).textContent = `${initial(names.p1)} ${s1}`;
      $(".s2", li).textContent = `${initial(names.p2)} ${s2}`;
      li.title = `${day} december – ${names.p1}: ${s1}, ${names.p2}: ${s2}`;
    });
  }

  const initial = (name) => [...name.trim()][0]?.toUpperCase() ?? "?";

  function renderLog() {
    const log = $("#log");
    const { log: entries, names } = state;
    if (!entries.length) {
      log.innerHTML = '<li class="log-empty">Inga lyssningar ännu. Låten väntar… ❄️</li>';
      return;
    }
    const fmt = new Intl.DateTimeFormat("sv-SE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    log.innerHTML = "";
    for (const e of entries.slice(0, 10)) {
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

  /* ---------- Fun facts ---------- */
  function renderFacts() {
    const wrap = $("#facts");
    const tints = ["#c8102e", "#0f7a4a", "#b8860b", "#8e2de2", "#1f6fd1"];
    window.MARIAH_FACTS.forEach((f, i) => {
      const btn = document.createElement("button");
      btn.className = "fact";
      btn.style.setProperty("--fc", tints[i % tints.length]);
      btn.setAttribute("aria-label", `Fun fact: ${f.teaser}`);
      btn.innerHTML = `<div class="fact-inner">
          <div class="fact-face fact-front"><div class="emoji">${f.emoji}</div>
            <div class="teaser"></div><div class="hint">Vänd mig</div></div>
          <div class="fact-face fact-back"><p></p></div>
        </div>`;
      $(".teaser", btn).textContent = f.teaser;
      $(".fact-back p", btn).textContent = f.text;
      btn.addEventListener("click", () => {
        btn.classList.toggle("flipped");
        if (btn.classList.contains("flipped")) window.XmasAudio.ding();
      });
      wrap.appendChild(btn);
    });
  }

  /* ---------- Interaktion ---------- */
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
    const y = rect.top;
    window.XmasFx.burst(x, y, PLAYER_COLOR[player]);
    window.XmasFx.floatText(x, y, "+1 🎶");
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

  const musicBtn = $("#music");
  musicBtn.addEventListener("click", () => {
    const on = window.XmasAudio.toggle();
    musicBtn.setAttribute("aria-pressed", String(on));
    $(".music-icon", musicBtn).textContent = on ? "🔔" : "🔇";
    $(".music-label", musicBtn).textContent = on ? "Pausa julmusiken" : "Starta julmusiken";
  });

  renderFacts();
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
  setInterval(() => { if (state && !state.open) renderStatus(); }, 30_000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
})();
