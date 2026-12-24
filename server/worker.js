// The Cloudflare side of the shared world (server/world.js has the rules). Deploy: npx wrangler deploy, from this folder.
import { DurableObject } from 'cloudflare:workers';
import { World, LIMITS } from './world.js';
const OK = /^(https:\/\/hazeues12\.github\.io|https?:\/\/localhost(:\d+)?|http:\/\/127\.0\.0\.1(:\d+)?|tauri:\/\/localhost|https?:\/\/tauri\.localhost|capacitor:\/\/localhost|https:\/\/[a-z0-9-]+\.itch\.zone|https:\/\/html(-classic)?\.itch\.zone)$/;
export class Earth extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.world = new World(); this.saved = 0;
    ctx.blockConcurrencyWhile(async () => { const u = await ctx.storage.get('used'); if (u) { this.world.day = u.day; this.world.used = u.used + 50; this.saved = u.used; } }); // up to 50 were not written down before a rest
    for (const ws of ctx.getWebSockets()) { const k = ws.deserializeAttachment(); if (k) this.world.join(ws, k, k); } // woken from sleep: the same people are still here
  }
  async fetch(req) {
    const url = new URL(req.url); if (url.pathname === '/health') return Response.json({ players: this.world.peers.size, today: Math.round(this.world.used / LIMITS.daily * 100) + '%' });
    const { 0: client, 1: server } = new WebSocketPair(); this.ctx.acceptWebSocket(server); return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, text) {
    if (!this.world.peers.has(ws)) { // the first words are who you are
      let m; try { m = typeof text === 'string' && text.length < 1200 ? JSON.parse(text) : null; } catch { m = null; } if (!Array.isArray(m) || m[0] !== 'h' || !m[1] || typeof m[1] !== 'object') return ws.close(4000, 'hello');
      const no = this.world.refuse(String(m[1].room ?? '').toUpperCase()); if (no) { ws.send(JSON.stringify(['x', no])); return ws.close(4001, no); } const p = this.world.join(ws, m[1]); ws.serializeAttachment({ id: p.id, name: p.name, room: p.room, look: p.look }); return;
    }
    this.world.message(ws, text); const u = this.world.used; if (u - this.saved > 50 || u < this.saved) { this.saved = u; this.ctx.storage.put('used', { day: this.world.day, used: u }); }
  }
  webSocketClose(ws) { this.world.leave(ws); }
  webSocketError(ws) { this.world.leave(ws); }
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url), stub = () => env.EARTH.get(env.EARTH.idFromName('earth'));
    if (url.pathname === '/play') { if (req.headers.get('Upgrade') !== 'websocket') return new Response('Meridian shared world', { status: 426 }); if (!OK.test(req.headers.get('Origin') ?? '')) return new Response('This game only', { status: 403 }); return stub().fetch(req); }
    if (url.pathname === '/health') return stub().fetch(req); return new Response('Meridian shared world', { status: 404 });
  },
};
