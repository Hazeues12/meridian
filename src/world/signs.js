// Shop signs and advertising on the real buildings. Every mapped shop gets a board on the wall it stands behind, facing the street, with its
// parody name (data/businesses.js). Busy corners also get lit advertising screens. Boards go when their building does.
import { until as till } from '../core/allowance.js';
import * as THREE from 'three';
import { BoardSet } from './boards.js';
import { CATS, isOpen, seedOf, unpackShops, PUBLIC } from '../data/businesses.js';

const INKS = [['#17324d', '#fff4dc'], ['#f3ead7', '#20402f'], ['#7b1e2b', '#fbe9d0'], ['#1d1d1f', '#f2f2f0'], ['#e8b23a', '#2a1c08'], ['#0f5c57', '#f6fbf4'], ['#f7f7f4', '#a3262a'], ['#4b2a63', '#ffe9b8'], ['#d8552b', '#fff7ea'], ['#204a87', '#ffffff'], ['#355e2b', '#fdf6d8'], ['#f1d5d8', '#5b1836'], ['#2c2f36', '#7fe3d0'], ['#fffdf5', '#1c4b9b']];
const FACES = ['800 {s}px "Arial Narrow",Impact,system-ui,sans-serif', '700 {s}px Georgia,"Times New Roman",serif', '800 {s}px system-ui,"Noto Sans CJK JP",sans-serif', 'italic 700 {s}px Georgia,serif', '700 {s}px "Trebuchet MS",Verdana,sans-serif', '600 {s}px "Courier New",monospace'];
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
export const inkOf = (name, cat) => (PUBLIC.has(cat) ? ['#24496e', '#ffffff'] : INKS[seedOf(name) % INKS.length]);
const EMOJI = { fastfood: '🍔', restaurant: '🍽️', cafe: '☕', bakery: '🥐', bar: '🍸', grocery: '🍎', convenience: '🥤', clothes: '👗', shop: '🛍️', electronics: '🎧', books: '📚', pharmacy: '💊', bank: '🏦', hotel: '🛏️', beauty: '💇', fuel: '⛽', car: '🔧', cinema: '🎬', gym: '🏋️', office: '🏢', theatre: '🎭', museum: '🏛️' };

function fit(ctx, text, face, size, max) { ctx.font = face.replace('{s}', size); const w = ctx.measureText(text).width; if (w > max) { const s = Math.max(size * 0.45, (size * max) / w); ctx.font = face.replace('{s}', s.toFixed(1)); } }
// Original sign treatments, inspired by physical channel letters, backlit
// cabinet signs and neon tubes. No reference photos or commercial logos in textures.
const TUBES = ['#ff705b','#ffb64e','#88dfef','#f6c5e9','#d1f98a'];
const NEON_CATS = new Set(['restaurant','cafe','bar','cinema','theatre','fastfood','hotel','beauty','electronics','convenience']);
export function signTreatment(name,cat,blade=false) {
  if(PUBLIC.has(cat)) return 'paint';
  const seed=seedOf(name);
  return blade || NEON_CATS.has(cat) && seed%3!==0 ? 'neon' : ['hotel','office','bank'].includes(cat) ? 'channel' : 'paint';
}
export function paintSign(name, cat, turned, treatment=signTreatment(name,cat,turned)) {
  return (ctx, W, H) => {
    const [bg, fg] = inkOf(name, cat), s = seedOf(name), face = PUBLIC.has(cat) ? FACES[2] : FACES[(s >>> 5) % FACES.length];
    const neon=treatment==='neon', channel=treatment==='channel', tube=TUBES[(s>>>13)%TUBES.length];
    ctx.fillStyle=neon?'#191a21':channel?'#28292a':bg;ctx.fillRect(0,0,W,H);
    ctx.strokeStyle=neon?tube:channel?'#71664f':fg;ctx.lineWidth=neon?2:2.5;ctx.globalAlpha=neon?.8:.55;
    if(neon || channel || (s>>>9)%3)ctx.strokeRect(4,4,W-8,H-8);ctx.globalAlpha=1;
    ctx.fillStyle=neon?'#fff3db':channel?'#e8c984':fg;ctx.textAlign='center';ctx.textBaseline='middle';
    const draw=(text,x,y,max)=>{
      if(neon || channel){ctx.strokeStyle=neon?tube:'#5b452e';ctx.lineWidth=neon?3.5:2.8;ctx.lineJoin='round';ctx.shadowColor=neon?tube:'#000';ctx.shadowBlur=neon?8:2;ctx.strokeText(text,x,y,max);ctx.shadowBlur=0;}
      ctx.fillText(text,x,y,max);
    };
    if (turned) {
      // Artwork is stored horizontally and rotated by BoardSet. Rotate each
      // glyph in the opposite direction so both CJK and Latin letters stand upright.
      const ch=Array.from(name.replace(/\s+/g,'')).slice(0,14),step=Math.min(H*.92,(W-14)/Math.max(1,ch.length));
      ctx.font=face.replace('{s}',Math.min(H*.68,step*.9).toFixed(0));
      ch.forEach((c,k)=>{ctx.save();ctx.translate(W/2+(k-(ch.length-1)/2)*step,H/2);ctx.rotate(-Math.PI/2);draw(c,0,0,H-10);ctx.restore();});return;
    }
    fit(ctx,name,face,H*.62,W-22);draw(name,W/2,H/2+1,W-18);
  };
}
/** One advert: lettering on the left, the product on the right, clear background (the moving picture behind is made in the shader). */
export function paintAd(name, cat, line) {
  return (ctx, W, H) => {
    const s = seedOf(name + line); ctx.clearRect(0, 0, W, H); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${H * 0.56}px system-ui,"Noto Color Emoji",sans-serif`; ctx.fillStyle = '#fff'; ctx.fillText(EMOJI[cat] || '⭐', W * 0.8, H * 0.54);
    ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.fillStyle = '#fff'; fit(ctx, name, FACES[(s >>> 9) % 5], H * 0.3, W * 0.53); ctx.lineWidth = H * 0.05; ctx.strokeText(name, W * 0.04, H * 0.37); ctx.fillText(name, W * 0.04, H * 0.37);
    ctx.fillStyle = '#ffe58a'; fit(ctx, line, '700 {s}px system-ui,sans-serif', H * 0.13, W * 0.53); ctx.lineWidth = H * 0.03; ctx.strokeText(line, W * 0.04, H * 0.68); ctx.fillText(line, W * 0.04, H * 0.68);
  };
}
/** A strip of scrolling LED text. */
export function paintTicker(text, hue) { return (ctx, W, H) => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = `700 ${H * 0.74}px "Courier New",ui-monospace,monospace`; ctx.fillStyle = hue; ctx.fillText(text, 6, H / 2 + 2, W - 12); }; }

/** Which wall a shop belongs on: { i, e, t, len, x, z, nx, nz } with (nx, nz) pointing at the street, or null when no building is near. */
export function facadeOf(B, x, z, reach = 14) {
  let best = null, bs = Infinity;
  B.queryRadius(x, z, reach, (i) => {
    if (!B.valid[i] || !B.alive[i] || B.top[i] - B.base[i] < 2.6) return; const o = B.vo[i], n = B.vn[i], within = B._pip(i, x, z); if (!within && best?.within) return;
    for (let k = 0; k < n; k++) {
      const a = 2 * (o + k), b = 2 * (o + ((k + 1) % n)), ax = B.xz[a], az = B.xz[a + 1], dx = B.xz[b] - ax, dz = B.xz[b + 1] - az, len = Math.hypot(dx, dz); if (len < 1.6) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (len * len))), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z); if (d > (within ? 60 : reach)) continue;
      let nx = -dz / len, nz = dx / len; const mx = ax + dx * Math.min(0.9, Math.max(0.1, t)), mz = az + dz * Math.min(0.9, Math.max(0.1, t)); if (B._pip(i, mx + nx * 0.4, mz + nz * 0.4)) { nx = -nx; nz = -nz; }
      let score = d + (within ? 0 : 6) - Math.min(len, 12) * 0.12; if (score >= bs) continue;
      if (B.containsAt(mx + nx * 2.2, B.base[i] + 2.5, mz + nz * 2.2) >= 0) score += 25; // a wall shared with the building next door
      if (score < bs) { bs = score; best = { i, e: k, t, len, ax, az, ux: dx / len, uz: dz / len, nx, nz, within }; }
    }
  });
  return best;
}

// streets that are famous for being covered in screens: here every wall that faces the street gets them. [lat, lon, metres]
const HOT = [[40.7580, -73.9855, 330], [35.6595, 139.7005, 260], [35.6938, 139.7034, 380], [35.6984, 139.7731, 300], [35.6717, 139.7650, 260], [34.6687, 135.5013, 300], [51.5101, -0.1344, 130], [36.1147, -115.1728, 900], [36.1702, -115.1440, 350], [43.6561, -79.3802, 160], [22.3193, 114.1694, 500], [22.2800, 114.1830, 350], [37.5636, 126.9850, 300], [37.4979, 127.0276, 350], [31.2353, 121.4800, 450], [25.0422, 121.5075, 260], [3.1466, 101.7113, 300], [13.7463, 100.5347, 300], [34.0440, -118.2660, 220], [34.1016, -118.3390, 300], [1.3000, 103.8390, 350], [30.6570, 104.0800, 350], [29.5630, 106.5770, 350], [25.7743, -80.1937, 260]];
const NEON = new Set(['bar', 'cinema', 'theatre', 'fastfood', 'convenience', 'electronics', 'hotel', 'beauty']);
const HOUSE = [['BlcDonalds', 'fastfood'], ['Smell', 'fuel'], ['Holiday In-Law', 'hotel'], ['Wallmutt', 'grocery'], ['Starbunks', 'cafe'], ['Cape & Cowl Outfitters', 'clothes']].map(([name, cat]) => [0, { name, cat }]);
export class Signs {
  constructor(scene, night, { low = false, light = false } = {}) {
    this.low = low; this.R = low ? 130 : 230; this.root = new THREE.Group(); this.root.name = 'Signs'; scene.add(this.root); this.cache = new Map(); this.t = 0;
    this.signs = new BoardSet(this.root, { W: 256, H: 64, layers: light ? 72 : low ? 128 : 320, night, name: 'Shop signs' });
    this.ads = new BoardSet(this.root, { W: 512, H: 256, layers: light ? 6 : low ? 14 : 28, cap: low ? 60 : 170, night, name: 'Screens', screen: true });
    this.tickers = new BoardSet(this.root, { W: 1024, H: 32, layers: low ? 4 : 8, cap: low ? 14 : 40, night, name: 'LED tickers', ticker: true });
    const steel = new THREE.MeshLambertMaterial({ color: 0x3d4347 }); this.posts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, 220); this.posts.name = 'Billboard posts'; this.posts.count = 0; this.posts.frustumCulled = false; this.root.add(this.posts);
    this.o = new THREE.Object3D(); this.stats = { signs: 0, ads: 0, shops: 0 };
  }
  reset() { this.cache.clear(); this.signs.reset(); this.hot = null; this.ads.reset(); this.tickers.reset(); this.last = null; this.job = null; this.laid = false; }

  _tile(rec) { let c = this.cache.get(rec.key); if (!c || c.tile !== rec.tile) { c = { tile: rec.tile, shops: unpackShops(rec.tile.shops), slots: new Map(), done: new Set() }; this.cache.set(rec.key, c); } return c; }
  /** Real shops within r metres (each once), nearest first. */
  near(stream, x, z, r) { const out = []; for (const rec of stream.near(x, z, r)) for (const s of this._tile(rec).shops) { const d = Math.hypot(s.x - x, s.z - z); if (d < r) out.push([d, s, rec]); } return out.sort((a, b) => a[0] - b[0]); }

  _place(s, c, B, asia) {
    this.placed = (this.placed || 0) + 1; const f = facadeOf(B, s.x, s.z); s.at = null; s.blade=null; if (!f) return; const ground = B.base[f.i], room = B.top[f.i] - ground, key = f.i + ':' + f.e, slots = c.slots.get(key) || c.slots.set(key, []).get(key);
    const len = Array.from(s.name).length, wide = CJK.test(s.name) ? 0.62 : 0.36, big = f.len > 9 ? 1.35 : 1, w = Math.min(9, f.len * 0.94, Math.max(2.4, 0.9 + len * wide) * big), h = Math.min(1.45, w / 3.6), mid = Math.min(f.len - w / 2, Math.max(w / 2, f.t * f.len));
    for (let row = 0; row < 7; row++) { // along the shopfront, then one floor up, and so on
      const y = 3.3 + row * 1.75; if (y + h / 2 > room - 0.3 && row) break; let at = null;
      for (const off of [0, w + 0.4, -w - 0.4, 2 * w + 0.8, -2 * w - 0.8]) { const m = mid + off; if (m - w / 2 < -0.01 || m + w / 2 > f.len + 0.01) continue; if (!slots.some((q) => q[2] === row && m - w / 2 < q[1] && m + w / 2 > q[0])) { at = m; break; } }
      if (at === null) continue; slots.push([at - w / 2, at + w / 2, row]);
      s.at = { i: f.i, x: f.ax + f.ux * at + f.nx * 0.16, z: f.az + f.uz * at + f.nz * 0.16, y: ground + Math.min(y, room - h / 2 - 0.15), nx: f.nx, nz: f.nz, w, h, len: f.len, room, within:f.within, ax: f.ax, az: f.az, ux: f.ux, uz: f.uz };
      if (row===0 && seedOf(s.name + s.k) % (asia ? 2 : 4) === 0 && room > 6.5) { // a sign sticking out over the pavement, readable from along the street; tall ones in East Asia
        const tall = (asia || ['restaurant','cafe','bar','cinema','hotel','theatre'].includes(s.cat)) && room > 7 && Array.from(s.name).length <= 18,
          bh = tall ? Math.min(4.2, room - 4.6) : 0.62, by = tall ? 4.4 + bh / 2 : 3.9, m = Math.max(.4,Math.min(f.len-.4,at - w / 2 + 0.3));
        s.blade = { x: f.ax + f.ux * m + f.nx * 0.95, z: f.az + f.uz * m + f.nz * 0.95, y: ground + by, w: tall ? bh / 4 : 1.55, h: bh, tall, nx:f.nx,nz:f.nz };
      }
      return;
    }
  }

  /** Which mapped shops are inside building i, nearest to (x, z) first. */
  shopsIn(stream, B, i, x, z) { const k = 4 * i, cx = (B.bb[k] + B.bb[k + 2]) / 2, cz = (B.bb[k + 1] + B.bb[k + 3]) / 2, r = Math.hypot(B.bb[k + 2] - B.bb[k], B.bb[k + 3] - B.bb[k + 1]) / 2 + 14, out = [];
    for (const [, s] of this.near(stream, cx, cz, r)) if (B._pip(i, s.x, s.z) || s.at?.i === i) out.push([Math.hypot(s.x - x, s.z - z), s]); return out.sort((a, b) => a[0] - b[0]).map((q) => q[1]); }

  update(dt, cam, { stream, B, hour, region, above, hidden, traffic, ground, news, frame, city }) {
    for (const b of [this.ads, this.signs, this.tickers]) b.uniforms.uT.value = (b.uniforms.uT.value + dt) % 5040; if (news) this.news = news; const on = !hidden && above < 420; this.root.visible = on; if (!on) { this.last = null; this.job = null; return; }
    if ((this.frame = (this.frame || 0) + 1) % 2) this.signs.paint(this.low ? 1 : 3); else if (this.frame % 8 === 0) { this.ads.paint(1); this.tickers.paint(1); }
    if (this.todo?.length) { const end = till(1.2); while (this.todo.length && performance.now() < end) { const [s, rec] = this.todo.shift(); if (rec.tile && rec.blk) this._place(s, this._tile(rec), B, this.asia); } }
    if (this.job) { const end = till(1.5); do { if (this.job.next().done) { this.job = null; break; } } while (performance.now() < end); return; }
    this.t -= dt; if (this.t > 0 && this.last && Math.hypot(cam.x - this.last.x, cam.z - this.last.z) < 14) return; this.t = 0.5; this.last = { x: cam.x, z: cam.z };
    const job = this._lay({ x: cam.x, y: cam.y, z: cam.z }, { stream, B, hour, region, above, traffic, ground, frame, city }); if (this.laid) this.job = job; else { while (!job.next().done); this.laid = true; }
  }
  /** Hang every sign again around one spot. A busy street has thousands: a few at a time, and the old ones stay up until the last is done. */
  *_lay(cam, { stream, B, hour, region, above, traffic, ground, frame, city }) {
    let step = 0;
    for (const k of this.cache.keys()) if (!stream.recs.has(k)) this.cache.delete(k);
    const rendered=i=>!city||city.renderedBuilding(i); for (const rec of stream.near(cam.x, cam.z, this.R)) { this._tile(rec); yield; } const near = this.near(stream, cam.x, cam.z, this.R), asia = [392, 156, 158, 344, 410, 446].includes(region); this.stats.shops = near.length;
    this.asia = asia; this.todo = []; yield; for (const [, s, rec] of near) if (s.at === undefined || (s.at && s.gen !== rec.blk?.start)) { s.gen = rec.blk?.start; this.todo.push([s, rec]); }
    this.signs.begin(); this.np=0; const O = this.o; let ads = []; const roofs=new Set();
    for (const [d, s] of near) { if (++step % 8 === 0) yield;
      const a = s.at; if (!a || !B.alive[a.i] || !B.valid[a.i] || !rendered(a.i)) continue; const lit = isOpen(s.cat, hour) || seedOf(s.name) % 3 === 0 ? 1 : 0.12;
      const treatment=signTreatment(s.name,s.cat), mode=treatment==='neon'?2:treatment==='channel'?3:0;
      const l = this.signs.layer(s.name + '|' + s.cat, paintSign(s.name, s.cat, false,treatment));
      if (l >= 0) { O.position.set(a.x, a.y, a.z); O.rotation.set(0, Math.atan2(a.nx, a.nz), 0); O.scale.set(a.w, a.h, 0.22); O.updateMatrix(); this.signs.add(O.matrix, l, 0, lit,mode); }
      if (s.blade) {
        const b=s.blade,bl=this.signs.layer(s.name+'|blade|'+s.cat+(b.tall?'|v':''),paintSign(s.name,s.cat,b.tall,'neon'));
        // Skip a projecting sign if its outside edge would enter another building.
        if(bl>=0 && this.signs.n<this.signs.cap && this.np<=218 && B.containsAt(b.x+a.nx*b.w*.48,b.y,b.z+a.nz*b.w*.48)<0) {
          O.position.set(b.x,b.y,b.z);O.rotation.set(0,Math.atan2(a.nx,a.nz)+Math.PI/2,0);O.scale.set(b.w,b.h,.16);O.updateMatrix();
          this.signs.add(O.matrix,bl,b.tall?1:0,lit,2);
          for(const y of [b.y-b.h*.37,b.y+b.h*.37])this._brace(b.x-a.nx*.48,y,b.z-a.nz*.48,Math.atan2(a.nx,a.nz),.96,.10,.10);
        }
      }
      // Mapped hotels/offices sometimes use an illuminated crown. Place one
      // estimated name sign per suitable roof, supported by the actual footprint.
      if(l>=0 && this.signs.n<this.signs.cap && this.np<=218 && a.room>22 && a.len>10 && ['hotel','office'].includes(s.cat) && !roofs.has(a.i) && a.within!==false) {
        const w=Math.min(15,a.len*.66),h=Math.min(2.6,w/4),e=a.len/2;
        const x=a.ax+a.ux*e-a.nx*.65,z=a.az+a.uz*e-a.nz*.65,top=B.top[a.i];
        if([-0.38,0,.38].every(k=>{const px=x+a.ux*w*k,pz=z+a.uz*w*k;return B._pip(a.i,px,pz)&&Math.abs(B.roofAt(a.i,px,pz)-top)<.35;})) {
          roofs.add(a.i);O.position.set(x,top+.6+h/2,z);O.rotation.set(0,Math.atan2(a.nx,a.nz),0);O.scale.set(w,h,.26);O.updateMatrix();
          this.signs.add(O.matrix,l,0,lit,mode);
          for(const k of [-.38,.38])this._post(x+a.ux*w*k,top-.05,z+a.uz*w*k,.8+h*.5,.16);
        }
      }
      if (a.len > 6 && d < this.R) ads.push([a, s]);
    }
    this.signs.end(); this.stats.signs = this.signs.n; yield;
    const spot = frame && HOT.find((h) => { const q = frame.toLocal(h[0], h[1]); return Math.hypot(q.x - cam.x, q.z - cam.z) < h[2] + this.R; });
    if (spot) { const q = frame.toLocal(spot[0], spot[1]); if (!this.hot || this.hot.spot !== spot || this.hot.frame !== frame || this.hot.n !== stream.stats.buildings || Math.hypot(this.hot.x - cam.x, this.hot.z - cam.z) > 70) this.hot = { spot, frame, n: stream.stats.buildings, x: cam.x, z: cam.z, faces: yield* this._faces(B, cam, q, spot[2]) }; ads = [...this.hot.faces.filter((f) => B.alive[f.i] && B.valid[f.i] && rendered(f.i)).map((f) => [f, { name: HOUSE[f.i%HOUSE.length][1].name, k: f.e, cat: HOUSE[f.i%HOUSE.length][1].cat, crowd: 60, of: near.length >> 4 }]), ...ads]; } else this.hot = null;
    // advertising only where shops really crowd together
    this.ads.begin(); this.tickers.begin(); const lines = this._lines(hour), hung = []; const seen = new Set(), brands = near.filter(([, s]) => !PUBLIC.has(s.cat)).slice(0, 60);
    const rid = this.region?.() ?? 0, bright = rid === 392 || rid === 410 || rid === 156 || rid === 158 || rid === 344 || rid === 702; // where shopping streets really are walled with screens
    for (const [a, s] of ads) { if (++step % 8 === 0) yield;
      if (this.ads.n >= this.ads.cap) break; if (s.crowd === undefined || s.of !== near.length >> 4) { s.of = near.length >> 4; let n = 0; for (const [, q] of near) if (Math.abs(q.x - s.x) < 60 && Math.abs(q.z - s.z) < 60) n++; s.crowd = n; } const crowd = s.crowd; if (crowd < 13) continue; if (!spot && !bright && seedOf(a.i + '|' + Math.round(a.x)) % 9) continue; const F = B.fronts.get(a.i); if (F && !spot && (F.kind <= 2 || F.kind === 5 || seedOf(Math.round(a.x) + ',' + Math.round(a.z)) % 5)) continue; // outside the screen districts New York's homes and schools carry no billboards
      const roof = a.room > 5 && a.room < 34 && seedOf(s.name + s.k) % 3 === 0; if (roof && !seen.has('r' + a.i)) { // a board on the roof edge, on legs
        seen.add('r' + a.i); const w = Math.min(a.len * 0.9, 11), h = w / 2, m = this._pair(brands, seedOf(s.name), s); if (m) { O.position.set(a.x - a.nx * 0.9, B.top[a.i] + 1.3 + h / 2, a.z - a.nz * 0.9); O.rotation.set(0, Math.atan2(a.nx, a.nz), 0); O.scale.set(w, h, 0.4); O.updateMatrix(); this.ads.add(O.matrix, m[0], 0, 1, m[1]); for (const e of [-0.4, 0.4]) this._post(a.x - a.nx * 1.1 - a.nz * w * e, B.top[a.i] - 0.2, a.z - a.nz * 1.1 + a.nx * w * e, 1.6 + h * 0.5, 0.16); } }
      if (a.room < 15) continue; const wall = a.i + ':' + Math.round(a.nx * 4) + Math.round(a.nz * 4), floors = crowd > 40 ? Math.min(5, 1 + Math.floor((a.room - 14) / 9)) : crowd > 22 && a.room > 40 ? 3 : crowd > 16 && a.room > 26 ? 2 : 1;
      if ((spot || bright) && crowd > 15 && a.len > 9 && !seen.has('t' + wall)) { seen.add('t' + wall); const k = seedOf(wall) % lines.length, tl = this.tickers.layer(lines[k], paintTicker(lines[k], ['#ffb028', '#ff4a35', '#3fe08a', '#5cc8ff'][k % 4])); if (tl >= 0) { const e = a.len / 2, mx = a.ax + a.ux * e, mz = a.az + a.uz * e; O.position.set(mx + a.nx * 0.3, B.base[a.i] + 6.9, mz + a.nz * 0.3); O.rotation.set(0, Math.atan2(a.nx, a.nz), 0); O.scale.set(a.len * 0.97, 0.85, 0.3); O.updateMatrix(); this.tickers.add(O.matrix, tl, 0, a.len / 27); } }
       for (let level = 0; level < floors && this.ads.n < this.ads.cap; level++) { const id = wall + '/' + level; if (seen.has(id)) continue; seen.add(id);
      const w = Math.min(a.len * 0.86, a.room > 40 ? 18 : 13), h = w / 2, y0 = B.base[a.i] + 7.9 + level * (h + 1.2), y = Math.min(B.top[a.i] - h / 2 - 1, y0 + h / 2 + (level ? 0 : (seedOf(id) % 4) * 1.2)); if (y - h / 2 < y0 - 2.5) continue;
      if (hung.some((q) => q.nx * a.nx + q.nz * a.nz > 0.7 && Math.abs((q.x - a.x) * a.nx + (q.z - a.z) * a.nz) < 2.2 && Math.abs((q.x - a.x) * -a.nz + (q.z - a.z) * a.nx) < (q.w + w) / 2 + 0.3 && Math.abs(q.y - y) < (q.h + h) / 2 + 0.3)) continue; // a wall mapped in pieces still has room for one screen
      const m = this._pair(brands, seedOf(wall) + level * 5, s); if (!m) continue; const [l1, l2] = m; hung.push({ x: a.x, y, z: a.z, nx: a.nx, nz: a.nz, w, h });
      O.position.set(a.x + a.nx * 0.3, y, a.z + a.nz * 0.3); O.rotation.set(0, Math.atan2(a.nx, a.nz), 0); O.scale.set(w, h, 0.5); O.updateMatrix(); this.ads.add(O.matrix, l1, 0, 1, l2); }
    }
    if (traffic && above < 200) this._roadside(traffic, cam, B, ground, brands);
    this.posts.count = this.np; this.posts.instanceMatrix.needsUpdate = true; this.tickers.end(); this.stats.tickers = this.tickers.n; this.ads.end(); this.stats.ads = this.ads.n;
  }
  /** Every broad wall that looks onto open street around (cam) inside a screen district, nearest first. */
  *_faces(B, cam, q, r) {
    const out = [], all = []; B.queryRadius(cam.x, cam.z, this.R, (i) => { all.push(i); }); for (const i of all) { yield;
      const room = B.top[i] - B.base[i]; if (!B.valid[i] || !B.alive[i] || room < 15) continue; const o = B.vo[i], n = B.vn[i];
      for (let e = 0; e < n; e++) { const a = 2 * (o + e), b = 2 * (o + ((e + 1) % n)), ax = B.xz[a], az = B.xz[a + 1], dx = B.xz[b] - ax, dz = B.xz[b + 1] - az, len = Math.hypot(dx, dz); if (len < 9) continue; const mx = ax + dx / 2, mz = az + dz / 2; if (Math.hypot(mx - q.x, mz - q.z) > r) continue;
        let nx = -dz / len, nz = dx / len; if (B._pip(i, mx + nx * 0.4, mz + nz * 0.4)) { nx = -nx; nz = -nz; } if ([1.5, 5, 9].some((d) => B.containsAt(mx + nx * d, B.base[i] + 12, mz + nz * d) >= 0)) continue;
        out.push({ i, e, x: mx, z: mz, nx, nz, len, room, ax, az, ux: dx / len, uz: dz / len, d: Math.hypot(mx - cam.x, mz - cam.z) }); }
    } return out.sort((a, b) => a.d - b.d).slice(0, 90);
  }
  /** Two adverts for one screen to play in turn. */
  _pair(brands, seed, fallback) {
    const keep = Math.max(2, (this.ads.layers * 0.8) | 0), pick = (k) => brands[k % Math.max(1, Math.min(keep, brands.length))]?.[1] ?? fallback, art = (q) => { if (!q) return -1; const L = CATS[q.cat].lines; return this.ads.layer(q.name + '|' + q.cat, paintAd(q.name, q.cat, L[seedOf(q.name) % L.length])); };
    let a = art(pick(seed % keep)), b = art(pick((seed >>> 4) % keep)); if (a < 0) a = b; if (b < 0) b = a; return a < 0 ? null : [a, b];
  }
  _brace(x,y,z,yaw,d,w,h) { if (this.np>=220) return;const O=this.o;O.position.set(x,y,z);O.rotation.set(0,yaw,0);O.scale.set(w,h,d);O.updateMatrix();this.posts.setMatrixAt(this.np++,O.matrix); }
  _post(x, y, z, h, w) { if (this.np >= 220) return; const O = this.o; O.position.set(x, y + h / 2, z); O.rotation.set(0, 0, 0); O.scale.set(w, h, w); O.updateMatrix(); this.posts.setMatrixAt(this.np++, O.matrix); }
  /** Big boards beside motorways and main roads, one every kilometre or so, away from buildings. */
  _roadside(T, cam, B, ground, brands) {
    const { rv, cls, segPoly, grid } = T, R = this.low ? 420 : 800, G = 128, O = this.o; let n = 0; const all = brands.length ? brands : HOUSE;
    for (let gx = Math.floor((cam.x - R) / G); gx <= Math.floor((cam.x + R) / G) && n < 14; gx++) for (let gz = Math.floor((cam.z - R) / G); gz <= Math.floor((cam.z + R) / G) && n < 14; gz++) for (const v of grid.get(gx * 65537 + gz) || []) {
      const p = segPoly[v]; if (cls[p] > 2 || T.flags?.[p]) continue; const ax = rv[2 * v], az = rv[2 * v + 1], dx = rv[2 * v + 2] - ax, dz = rv[2 * v + 3] - az, L = Math.hypot(dx, dz); if (L < 25) continue; const s = seedOf(Math.round(ax) + ':' + Math.round(az)); if (s % 9) continue;
      const side = s & 16 ? 1 : -1, hx = dx / L, hz = dz / L, off = 21, x = ax + dx / 2 - hz * off * side, z = az + dz / 2 + hx * off * side; let clear = true; B.queryRadius(x, z, 9, () => { clear = false; }); if (!clear) continue; for (const w of grid.get(Math.floor(x / G) * 65537 + Math.floor(z / G)) || []) { const k = 2 * w, ex = rv[k + 2] - rv[k], ez = rv[k + 3] - rv[k + 1], t = Math.max(0, Math.min(1, ((x - rv[k]) * ex + (z - rv[k + 1]) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(rv[k] + ex * t - x, rv[k + 1] + ez * t - z) < 12) { clear = false; break; } } if (!clear) continue;
      const m = this._pair(all, s >>> 5, all[0][1]); if (!m) continue; const y = ground(x, z), face = Math.atan2(-hx + hz * side * 0.35, -hz - hx * side * 0.35); O.position.set(x, y + 9.4, z); O.rotation.set(0, face, 0); O.scale.set(11, 5.5, 0.5); O.updateMatrix(); this.ads.add(O.matrix, m[0], 0, 1, m[1]); this._post(x, y - 0.5, z, 7.6, 0.55); n++;
    }
  }
  /** What the tickers say: the game's own news, the time, and local shops. */
  _lines(hour) { const h = Math.floor(hour), pad = (s) => (s + '   •   ').padEnd(54, ' ').slice(0, 58), N = (this.news ?? []).slice(0, 3); return [...N.map((s) => pad(String(s).toUpperCase())), pad(`${String(h).padStart(2, '0')}:00  STREETS BUSY  •  LOOK UP BEFORE YOU FLY`), pad('HERO INSURANCE: IT WAS LIKE THAT WHEN WE GOT HERE'), pad('MERIDIAN INDEX UP 1.2  •  CAPE FUTURES DOWN 0.4'), pad('LOST: ONE BUS. LAST SEEN HEADING UPWARDS')]; }
  /** The nearest shopfront to someone on foot, or null. */
  front(x, z, y, r = 6) { let best = null, bd = r; for (const c of this.cache.values()) for (const s of c.shops) { const a = s.at; if (!a) continue; const d = Math.hypot(a.x - x, a.z - z); if (d < bd && Math.abs(a.y - 2 - y) < 6) { bd = d; best = s; } } return best; }
}
