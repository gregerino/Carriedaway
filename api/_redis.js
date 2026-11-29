import { Redis } from "@upstash/redis";

// Delad databaskoppling. Filer som börjar med "_" blir inga egna API-rutter på Vercel.
// Vercel-marketplace-integrationen för Upstash sätter KV_REST_API_*;
// en direktkopplad Upstash-databas sätter UPSTASH_REDIS_REST_*. Stöd båda.
export const redis = new Redis({
  url: process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN,
});

export const PLAYERS = ["p1", "p2"];
export const DEFAULT_NAMES = { p1: "Marcus", p2: "Gustaf" };
export const NAMES_KEY = "mariahton:names";

export async function readNames() {
  return { ...DEFAULT_NAMES, ...((await redis.hgetall(NAMES_KEY)) ?? {}) };
}
