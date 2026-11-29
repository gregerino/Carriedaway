import { Redis } from "@upstash/redis";

// Vercel-marketplace-integrationen för Upstash sätter KV_REST_API_*;
// en direktkopplad Upstash-databas sätter UPSTASH_REDIS_REST_*. Stöd båda.
const redis = new Redis({
  url: process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN,
});

const PLAYERS = ["p1", "p2"];
const DEFAULT_NAMES = { p1: "Marcus", p2: "Gustaf" };
const TZ = "Europe/Stockholm";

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

/** Tävlingen pågår 1–24 december (svensk tid). */
function isCompetitionOpen(today) {
  if (process.env.MARIAHTON_FORCE_OPEN === "1") return true;
  return today.month === 12 && today.day >= 1 && today.day <= 24;
}

const keys = (year) => ({
  counts: `mariahton:${year}:counts`,
  days: `mariahton:${year}:days`,
  log: `mariahton:${year}:log`,
  names: "mariahton:names",
});

async function readState(year, today) {
  const k = keys(year);
  const [counts, days, log, names] = await Promise.all([
    redis.hgetall(k.counts),
    redis.hgetall(k.days),
    redis.lrange(k.log, 0, 14),
    redis.hgetall(k.names),
  ]);
  return {
    year,
    today: today.iso,
    open: isCompetitionOpen(today),
    names: { ...DEFAULT_NAMES, ...(names ?? {}) },
    counts: Object.fromEntries(PLAYERS.map((p) => [p, Number(counts?.[p] ?? 0)])),
    days: Object.fromEntries(Object.entries(days ?? {}).map(([f, v]) => [f, Number(v)])),
    log: (log ?? []).map((e) => (typeof e === "string" ? JSON.parse(e) : e)),
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const today = stockholmToday();
  const year = today.year;
  const k = keys(year);

  try {
    if (req.method === "GET") {
      return res.status(200).json(await readState(year, today));
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "Metoden stöds inte" });
    }

    const { action, player, name } = req.body ?? {};
    if (!PLAYERS.includes(player)) {
      return res.status(400).json({ error: "Okänd spelare" });
    }

    if (action === "rename") {
      const clean = String(name ?? "").trim().slice(0, 24);
      if (!clean) return res.status(400).json({ error: "Namnet får inte vara tomt" });
      await redis.hset(k.names, { [player]: clean });
      return res.status(200).json(await readState(year, today));
    }

    if (!isCompetitionOpen(today)) {
      return res.status(403).json({ error: "Tävlingen pågår bara 1–24 december 🎄" });
    }

    if (action === "add") {
      const entry = JSON.stringify({ p: player, t: Date.now(), d: today.iso });
      await Promise.all([
        redis.hincrby(k.counts, player, 1),
        redis.hincrby(k.days, `${player}:${today.iso}`, 1),
        redis.lpush(k.log, entry),
      ]);
      await redis.ltrim(k.log, 0, 199);
      return res.status(200).json(await readState(year, today));
    }

    if (action === "undo") {
      // Ångra spelarens senaste lyssning (om det finns någon i loggen).
      const recent = await redis.lrange(k.log, 0, 199);
      const raw = recent.find((e) => (typeof e === "string" ? JSON.parse(e) : e).p === player);
      if (!raw) return res.status(409).json({ error: "Inget att ångra" });
      const entry = typeof raw === "string" ? JSON.parse(raw) : raw;
      await Promise.all([
        redis.lrem(k.log, 1, typeof raw === "string" ? raw : JSON.stringify(raw)),
        redis.hincrby(k.counts, player, -1),
        redis.hincrby(k.days, `${player}:${entry.d}`, -1),
      ]);
      return res.status(200).json(await readState(year, today));
    }

    return res.status(400).json({ error: "Okänd åtgärd" });
  } catch (err) {
    console.error("mariahton api error", err);
    return res.status(500).json({ error: "Något gick fel med databasen" });
  }
}
