import { redis, PLAYERS, DEFAULT_NAMES, NAMES_KEY } from "./_redis.js";
import { sendToPlayer } from "./_push.js";

const TZ = "Europe/Stockholm";
// Platser man kan ha hört låten på (måste matcha PLACES i public/app.js)
const PLACES = ["mat", "radio", "stream", "jobb", "fest", "bil", "tv", "butik", "social"];
// Till notiserna: "Gustaf hörde den i mataffären 🛒"
const PLACE_TEXT = {
  mat: "i mataffären 🛒", radio: "på radion 📻", stream: "på Spotify 🎧", jobb: "på jobbet 💼",
  fest: "på en fest 🎉", bil: "i bilen 🚗", tv: "på TV 📺", butik: "i en butik 🏬", social: "på sociala medier 📱",
};
const MAX_WHISTLE_MS = 120_000;
const SETPLACE_WINDOW_MS = 30 * 60 * 1000; // platsen kan väljas/ändras i 30 min efter lyssningen

/** Dagens datum i svensk tid som { year, month, day, iso }. */
// MARIAHTON_FAKE_DATE (t.ex. 2026-12-05T12:00:00+01:00) låter en testa ett visst datum lokalt.
function stockholmToday(now = process.env.MARIAHTON_FAKE_DATE ? new Date(process.env.MARIAHTON_FAKE_DATE) : new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    iso: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

/**
 * Vilken tävling gäller och i vilken fas den är:
 * - november: "before" (årets tävling har inte börjat)
 * - 1–24 december: "open"
 * - 25 december – oktober: "after" (fjolårets resultat och kröning visas)
 */
function competition(today) {
  if (process.env.MARIAHTON_FORCE_OPEN === "1") return { year: today.year, phase: "open" };
  if (today.month === 12) return { year: today.year, phase: today.day <= 24 ? "open" : "after" };
  if (today.month === 11) return { year: today.year, phase: "before" };
  return { year: today.year - 1, phase: "after" };
}

const keys = (year) => ({
  counts: `mariahton:${year}:counts`,
  days: `mariahton:${year}:days`,
  places: `mariahton:${year}:places`,
  whistle: `mariahton:${year}:whistle`,
  log: `mariahton:${year}:log`,
  names: NAMES_KEY,
});

const toNumbers = (obj) => Object.fromEntries(Object.entries(obj ?? {}).map(([f, v]) => [f, Number(v)]));
const parse = (e) => (typeof e === "string" ? JSON.parse(e) : e);

async function readState(comp, today) {
  const k = keys(comp.year);
  const [counts, days, places, whistle, log, names] = await Promise.all([
    redis.hgetall(k.counts),
    redis.hgetall(k.days),
    redis.hgetall(k.places),
    redis.hgetall(k.whistle),
    redis.lrange(k.log, 0, 14),
    redis.hgetall(k.names),
  ]);
  return {
    year: comp.year,
    phase: comp.phase,
    today: today.iso,
    open: comp.phase === "open",
    names: { ...DEFAULT_NAMES, ...(names ?? {}) },
    counts: Object.fromEntries(PLAYERS.map((p) => [p, Number(counts?.[p] ?? 0)])),
    days: toNumbers(days),
    places: toNumbers(places),
    whistle: Object.fromEntries(PLAYERS.map((p) => [p, Number(whistle?.[p] ?? 0)])),
    log: (log ?? []).map(parse),
  };
}

// Pushnotis till den andra spelarens enheter. Får aldrig stoppa själva registreringen.
async function notifyOpponent(player, place, state) {
  const other = player === "p1" ? "p2" : "p1";
  const { names, counts } = state;
  const leader = counts.p1 === counts.p2 ? null : counts.p1 < counts.p2 ? "p1" : "p2";
  const standing = `${names.p1} ${counts.p1} – ${counts.p2} ${names.p2}`;
  const lead = leader === other ? "Du leder! 👑" : leader === player ? `${names[player]} leder fortfarande.` : "Dött lopp! 🤝";
  try {
    await Promise.race([
      sendToPlayer(other, {
        title: `🎶 ${names[player]} hörde den!`,
        body: `${names[player]} hörde låten${place ? ` ${PLACE_TEXT[place]}` : ""}! ${standing}. ${lead}`,
        tag: "mariahton-hit",
      }),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
  } catch (err) {
    console.error("notify failed", err);
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const today = stockholmToday();
  const comp = competition(today);
  const k = keys(comp.year);

  try {
    if (req.method === "GET") {
      return res.status(200).json(await readState(comp, today));
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "Metoden stöds inte" });
    }

    const { action, player, name, place, ms, prophecy } = req.body ?? {};
    if (!PLAYERS.includes(player)) {
      return res.status(400).json({ error: "Okänd spelare" });
    }

    if (action === "rename") {
      const clean = String(name ?? "").trim().slice(0, 24);
      if (!clean) return res.status(400).json({ error: "Namnet får inte vara tomt" });
      await redis.hset(k.names, { [player]: clean });
      return res.status(200).json(await readState(comp, today));
    }

    // Visseltonsrekord går att slå när som helst – bara det bästa sparas.
    if (action === "whistle") {
      const score = Math.round(Number(ms));
      if (!Number.isFinite(score) || score <= 0 || score > MAX_WHISTLE_MS) {
        return res.status(400).json({ error: "Ogiltig tid" });
      }
      const current = Number((await redis.hgetall(k.whistle))?.[player] ?? 0);
      const record = score > current;
      if (record) await redis.hset(k.whistle, { [player]: score });
      return res.status(200).json({ ...(await readState(comp, today)), record });
    }

    if (comp.phase !== "open") {
      return res.status(403).json({ error: "Tävlingen pågår bara 1–24 december 🎄" });
    }

    if (action === "add") {
      const pl = PLACES.includes(place) ? place : null;
      const entry = JSON.stringify({ p: player, t: Date.now(), d: today.iso, ...(pl ? { pl } : {}) });
      const ops = [
        redis.hincrby(k.counts, player, 1),
        redis.hincrby(k.days, `${player}:${today.iso}`, 1),
        redis.lpush(k.log, entry),
      ];
      if (pl) ops.push(redis.hincrby(k.places, `${player}:${pl}`, 1));
      await Promise.all(ops);
      await redis.ltrim(k.log, 0, 199);
      const state = await readState(comp, today);
      await notifyOpponent(player, pl, state);
      return res.status(200).json(state);
    }

    if (action === "setplace") {
      if (!PLACES.includes(place)) return res.status(400).json({ error: "Okänd plats" });
      const recent = await redis.lrange(k.log, 0, 199);
      const idx = recent.findIndex((e) => parse(e).p === player);
      if (idx < 0) return res.status(409).json({ error: "Ingen lyssning att sätta plats på" });
      const entry = parse(recent[idx]);
      if (Date.now() - entry.t > SETPLACE_WINDOW_MS) return res.status(409).json({ error: "För sent att ändra platsen" });
      // prophecy = platsen matchade spelarens Mariah-dom för dagen (räknas ut i webbläsaren)
      const updated = { ...entry, pl: place, prophecy: Boolean(prophecy) };
      const ops = [redis.lset(k.log, idx, JSON.stringify(updated))];
      if (entry.pl !== place) {
        if (entry.pl) ops.push(redis.hincrby(k.places, `${player}:${entry.pl}`, -1));
        ops.push(redis.hincrby(k.places, `${player}:${place}`, 1));
      }
      await Promise.all(ops);
      return res.status(200).json(await readState(comp, today));
    }

    if (action === "undo") {
      // Ångra spelarens senaste lyssning (om det finns någon i loggen).
      const recent = await redis.lrange(k.log, 0, 199);
      const raw = recent.find((e) => parse(e).p === player);
      if (!raw) return res.status(409).json({ error: "Inget att ångra" });
      const entry = parse(raw);
      const ops = [
        redis.lrem(k.log, 1, typeof raw === "string" ? raw : JSON.stringify(raw)),
        redis.hincrby(k.counts, player, -1),
        redis.hincrby(k.days, `${player}:${entry.d}`, -1),
      ];
      if (entry.pl) ops.push(redis.hincrby(k.places, `${player}:${entry.pl}`, -1));
      await Promise.all(ops);
      return res.status(200).json(await readState(comp, today));
    }

    return res.status(400).json({ error: "Okänd åtgärd" });
  } catch (err) {
    console.error("mariahton api error", err);
    return res.status(500).json({ error: "Något gick fel med databasen" });
  }
}
