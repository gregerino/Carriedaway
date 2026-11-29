import webpush from "web-push";
import { redis } from "./_redis.js";

// Prenumerationer sparas per spelare: hash där fältet är endpoint och värdet är prenumerationen.
export const subsKey = (player) => `mariahton:push:${player}`;

let configured = false;
export function pushConfigured() {
  if (configured) return true;
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return false;
  webpush.setVapidDetails(VAPID_SUBJECT || "https://mariahton.vercel.app", VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  configured = true;
  return true;
}

/**
 * Skickar en notis till alla enheter som en spelare har registrerat.
 * Prenumerationer som inte längre finns (404/410) städas bort.
 * Returnerar antal lyckade utskick.
 */
export async function sendToPlayer(player, payload) {
  if (!pushConfigured()) return 0;
  const subs = (await redis.hgetall(subsKey(player))) ?? {};
  const body = JSON.stringify(payload);
  const results = await Promise.allSettled(
    Object.entries(subs).map(async ([endpoint, raw]) => {
      const sub = typeof raw === "string" ? JSON.parse(raw) : raw;
      try {
        await webpush.sendNotification(sub, body, { TTL: 60 * 60 * 6, urgency: "high", topic: "mariahton" });
        return true;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          await redis.hdel(subsKey(player), endpoint);
        } else {
          console.error("push failed", err.statusCode, err.body ?? err.message);
        }
        return false;
      }
    }),
  );
  return results.filter((r) => r.status === "fulfilled" && r.value).length;
}
