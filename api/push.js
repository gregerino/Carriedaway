import { redis, PLAYERS, readNames } from "./_redis.js";
import { subsKey, pushConfigured, sendToPlayer, isAllowedEndpoint } from "./_push.js";

// GET  /api/push              → { publicKey } (VAPID-nyckeln webbläsaren behöver för att prenumerera)
// POST /api/push { action: "subscribe",   player, subscription }
// POST /api/push { action: "unsubscribe", player, endpoint }
// POST /api/push { action: "test",        player }   → skickar en testnotis till spelarens egna enheter
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method === "GET") {
      return res.status(200).json({ publicKey: process.env.VAPID_PUBLIC_KEY ?? null, enabled: pushConfigured() });
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "Metoden stöds inte" });
    }

    const { action, player, subscription, endpoint } = req.body ?? {};
    if (!PLAYERS.includes(player)) return res.status(400).json({ error: "Okänd spelare" });
    if (!pushConfigured()) return res.status(503).json({ error: "Notiser är inte konfigurerade på servern" });

    if (action === "subscribe") {
      const ep = subscription?.endpoint;
      const { p256dh, auth } = subscription?.keys ?? {};
      if (
        typeof ep !== "string" || ep.length > 1024 || !isAllowedEndpoint(ep) ||
        typeof p256dh !== "string" || p256dh.length > 200 || typeof auth !== "string" || auth.length > 100
      ) {
        return res.status(400).json({ error: "Ogiltig prenumeration" });
      }
      // En enhet hör bara till en spelare: ta bort den från den andra om den fanns där
      const other = player === "p1" ? "p2" : "p1";
      await Promise.all([
        redis.hdel(subsKey(other), ep),
        redis.hset(subsKey(player), {
          [ep]: JSON.stringify({ endpoint: ep, keys: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth } }),
        }),
      ]);
      return res.status(200).json({ ok: true });
    }

    if (action === "unsubscribe") {
      if (typeof endpoint === "string") await redis.hdel(subsKey(player), endpoint);
      return res.status(200).json({ ok: true });
    }

    if (action === "test") {
      const names = await readNames();
      const { sent, total } = await sendToPlayer(player, {
        title: "🔔 Mariahton-notiser är på!",
        body: `Hej ${names[player]}! Du får en notis när ${names[player === "p1" ? "p2" : "p1"]} hör låten 💋`,
        tag: "mariahton-test",
      });
      return res.status(200).json({ ok: true, sent, total });
    }

    return res.status(400).json({ error: "Okänd åtgärd" });
  } catch (err) {
    console.error("mariahton push api error", err);
    return res.status(500).json({ error: "Något gick fel med notiserna" });
  }
}
