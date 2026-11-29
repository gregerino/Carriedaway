import webpush from "web-push";
import { redis } from "./_redis.js";

// Prenumerationer sparas per spelare: hash där fältet är endpoint och värdet är prenumerationen.
export const subsKey = (player) => `mariahton:push:${player}`;

// Bara riktiga pushtjänster får ta emot utskick, annars kan vem som helst få servern
// att skicka förfrågningar till valfri adress (SSRF).
const PUSH_HOSTS = ["fcm.googleapis.com", "android.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"];
const PUSH_SUFFIXES = [".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com"];

export function isAllowedEndpoint(endpoint) {
  try {
    const u = new URL(endpoint);
    const host = u.hostname.toLowerCase();
    // Endast för det lokala ände-till-ände-testet; ignoreras alltid på Vercel
    if (!process.env.VERCEL && process.env.MARIAHTON_PUSH_ALLOW_LOCALHOST === "1" && host === "localhost") return true;
    if (u.protocol !== "https:" || (u.port && u.port !== "443") || u.username || u.password) return false;
    return PUSH_HOSTS.includes(host) || PUSH_SUFFIXES.some((s) => host.endsWith(s));
  } catch {
    return false;
  }
}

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
 * Returnerar { sent, total }: lyckade utskick och antal registrerade enheter.
 */
export async function sendToPlayer(player, payload) {
  if (!pushConfigured()) return { sent: 0, total: 0 };
  const subs = (await redis.hgetall(subsKey(player))) ?? {};
  const body = JSON.stringify(payload);
  const results = await Promise.allSettled(
    Object.entries(subs).map(async ([endpoint, raw]) => {
      const sub = typeof raw === "string" ? JSON.parse(raw) : raw;
      // Kontrollera igen innan utskick (skyddar även mot gamla/manipulerade poster)
      if (!isAllowedEndpoint(sub?.endpoint) || sub.endpoint !== endpoint) {
        await redis.hdel(subsKey(player), endpoint);
        return false;
      }
      try {
        // Obs: inget "topic" – Apples pushtjänst (iPhone) avvisar det med 400 BadWebPushTopic
        await webpush.sendNotification(sub, body, { TTL: 60 * 60 * 6, urgency: "high" });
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
  return { sent: results.filter((r) => r.status === "fulfilled" && r.value).length, total: results.length };
}
