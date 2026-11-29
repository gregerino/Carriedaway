# Mariahton 🎄

Vem hör Mariah Careys *All I Want for Christmas Is You* flest gånger mellan 1 och 24 december?

- `public/` – sidan (HTML/CSS/JS): dashboard utan scroll med poängtavla (Marcus mot Gustaf), statistik, adventskalender, fun facts-karusell, Mariahs officiella video (YouTube-inbäddning), snö och konfetti.
- `api/hits.js` – Vercel Function som sparar lyssningar i Upstash Redis (svensk tid, öppet 1–24 dec).

Miljövariabler (sätts automatiskt av Upstash-integrationen på Vercel): `KV_REST_API_URL`, `KV_REST_API_TOKEN`.
Sätt `MARIAHTON_FORCE_OPEN=1` för att testa utanför tävlingsperioden.
