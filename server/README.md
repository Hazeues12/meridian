# The shared world

A small relay on Cloudflare's free plan (one Worker, one Durable Object): `world.js` has the rules, `worker.js` the Cloudflare side.

- Live at `meridian-world.earland12.workers.dev` (`/health` shows how many are on and how much of the day's allowance is used).
- Limits: 80 heroes at once, 12 in a private room, 14 messages a second each, 1.1 million messages a day (about 55% of the free plan). Past that it says so and reopens at midnight UTC. It cannot run up a bill on the free plan.
- Kept: only today's message count. No names, places or addresses are stored, and logs are off.
- Update it: `cd server && npx wrangler deploy`. Remove it: delete `meridian-world` in the Cloudflare dashboard, under Workers.
- Test on this machine: `npx wrangler dev --port 8790`, then `node tests/online-e2e.mjs dist/meridian.html ws://127.0.0.1:8790/play`.
