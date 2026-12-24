import {roadClass} from './road-rules.js';
// Paints a real map (OpenStreetMap vector tiles from OpenFreeMap) onto one square terrain patch, in the game's local frame,
// so the ground everywhere shows real roads, highways, towns, land use, forests, farms, rivers, lakes and coastlines.
// Pure 2D-canvas drawing: runs in the drape Web Worker with an OffscreenCanvas, and in Node tests with a fake context.
// Transparent where the data has nothing: the terrain's own colouring (sea depth, rock, snow) shows through there.

const EXT = 4096; // MVT tile extent used by OpenMapTiles

// colours: muted, aerial-photo-like so it sits well in 3D, but readable like a road map from the air
export const STYLE = {
  landcover: { wood: ['#38552b', 0.85], forest: ['#38552b', 0.85], grass: ['#5c7a38', 0.78], farmland: ['#a5a26b', 0.75], wetland: ['#5c7a5f', 0.6], sand: ['#d7c79a', 0.85], beach: ['#e0d2a6', 0.9], ice: ['#eef2f6', 0.95], glacier: ['#eef2f6', 0.95], rock: ['#8c8681', 0.85] },
  landuse: { residential: ['#958f86', 0.8], suburb: ['#958f86', 0.65], neighbourhood: ['#958f86', 0.65], quarter: ['#958f86', 0.65], commercial: ['#a0968d', 0.85], retail: ['#a0968d', 0.85], industrial: ['#8a8784', 0.85], railway: ['#87827c', 0.8], garages: ['#8a8784', 0.8], cemetery: ['#6d8a5c', 0.8], military: ['#868b6e', 0.6], quarry: ['#a09684', 0.85], school: ['#a39b8f', 0.8], university: ['#a39b8f', 0.8], college: ['#a39b8f', 0.8], hospital: ['#a39b8f', 0.8], stadium: ['#7f9a55', 0.8], pitch: ['#6f9a4d', 0.85], playground: ['#7f9a55', 0.7], dam: ['#9a958f', 0.9], theme_park: ['#8f9a6a', 0.7], zoo: ['#7f9a55', 0.7], kindergarten: ['#a39b8f', 0.8] },
  park: ['#46672f', 0.38],          // protected areas and parks (huge at low zoom, so only a light tint)
  water: ['#2a6588', 0.92],
  aeroway: { runway: '#5a5c5f', taxiway: '#6a6c6e', apron: '#7a7b7c', aerodrome: '#8f9184' },
  building: '#b4ada3',
  road: { motorway: ['#e3dccd', 26, 1.8], trunk: ['#ddd6c6', 22, 1.6], primary: ['#d7d0c3', 16, 1.3], secondary: ['#cfc9bc', 13, 1.1], tertiary: ['#c8c3b7', 10, 0.9], minor: ['#beb9ae', 7, 0.7], service: ['#b7b2a8', 4, 0.5], track: ['#a89d84', 3, 0.4], path: ['#a89d84', 1.5, 0.3] },
  rail: ['#6b645e', 4, 0.6],
  waterway: { river: [30, 1], canal: [15, 0.8], stream: [4, 0.4], drain: [2, 0.3], ditch: [2, 0.3] },
  place: { city: [3200, 0.55], town: [1300, 0.55], suburb: [900, 0.5], village: [450, 0.5], hamlet: [160, 0.4], isolated_dwelling: [70, 0.35] },
  builtUp: ['#8f8a80', 0.62, 70], // colour, opacity, band width in metres around local streets // estimated built-up area, only where the tiles have no land-use detail
};
// what to skip when a pixel covers too many metres to show it
const ROAD_MAX_MPP = { service: 6, track: 15, path: 5, minor: 45, tertiary: 220, secondary: 650, primary: 2000 };

export function tileXY2LL(z, tx, ty, px, py) {
  const n = 2 ** z, lon = ((tx + px / EXT) / n) * 360 - 180;
  const m = Math.PI * (1 - (2 * (ty + py / EXT)) / n);
  return [lon, (Math.atan(Math.sinh(m)) * 180) / Math.PI];
}

/**
 * @param ctx 2D context of a px*px canvas
 * @param tiles [{ vt: VectorTile, z, x, y }] covering the patch
 * @param p { frame (Frame), x0, z0 (patch corner in local metres), S (patch size m), px (canvas size),
 *            layer?: () => a blank canvas of the same size (enables the built-up-area pass) }
 * @returns {number} features drawn
 */
export function paintPatch(ctx, tiles, p) { // eslint-disable-line no-param-reassign
  const { frame, x0, z0, S, px } = p, k = px / S, mpp = S / px;
  let drawn = 0;
  const proj = (z, tx, ty, g) => { const [lon, lat] = tileXY2LL(z, tx, ty, g.x, g.y); const q = frame.toLocal(lat, lon); return [(q.x - x0) * k, (q.z - z0) * k]; };
  const clipTile = (t) => { // tile edges are constant lon/lat lines, which are straight in the local frame
    const edge=t.clip ?? t;
    const a = proj(edge.z, edge.x, edge.y, { x: 0, y: 0 }), b = proj(edge.z, edge.x, edge.y, { x: EXT, y: EXT });
    ctx.save(); ctx.beginPath(); ctx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); ctx.clip();
  };
  const path = (t, geom, close) => {
    ctx.beginPath();
    for (const ring of geom) {
      for (let i = 0; i < ring.length; i++) { const [u, v] = proj(t.z, t.x, t.y, ring[i]); if (i) ctx.lineTo(u, v); else ctx.moveTo(u, v); }
      if (close) ctx.closePath();
    }
  };
  // one pass per layer across every tile, so a road in one tile is never painted over by fields from the next
  const pass = (layer, fn) => { for (const t of tiles) { const L = t.vt.layers[layer]; if (!L || !L.length) continue; clipTile(t); for (let i = 0; i < L.length; i++) { if (fn(t, L.feature(i))) drawn++; } ctx.restore(); } };
  const fill = (t, f, color, alpha) => { if (f.type !== 3) return false; ctx.globalAlpha = alpha; ctx.fillStyle = color; path(t, f.loadGeometry(), true); ctx.fill(); return true; };
  const thin = mpp > 60 ? 0.6 : 1; // wide views: hairline roads, or highways turn into white ribbons
  const stroke = (t, f, color, metres, minPx, alpha = 1) => { if (f.type !== 2) return false; ctx.globalAlpha = alpha * (mpp > 1000 ? 0.5 : 1); ctx.strokeStyle = color; ctx.lineWidth = Math.max(minPx * thin, metres / mpp); path(t, f.loadGeometry(), false); ctx.stroke(); return true; };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  // built-up areas where the low-zoom tiles carry no land use: a soft disc per town (wide views only)
  let hasUrban = false;
  for (const t of tiles) { const L = t.vt.layers.landuse; if (L) for (let i = 0; i < L.length; i++) { const c = L.feature(i).properties.class; if (c === 'residential' || c === 'suburb' || c === 'neighbourhood') { hasUrban = true; break; } } }
  const A = !!p.aerial; // real aerial photo underneath: paint only water and roads, lightly, over it
  if (mpp > 60 && !A) pass('place', (t, f) => {
    const s = STYLE.place[f.properties.class]; if (!s || f.type !== 1) return false;
    const r = Math.max(1, s[0] / mpp), [u, v] = proj(t.z, t.x, t.y, f.loadGeometry()[0][0]);
    ctx.globalAlpha = hasUrban ? s[1] * 0.8 : s[1]; ctx.fillStyle = STYLE.landuse.residential[0]; ctx.beginPath(); ctx.arc(u, v, r, 0, Math.PI * 2); ctx.fill(); return true;
  });
  // built-up areas from the street network itself: every local street gets a band of town colour either side, drawn
  // opaque on its own layer and laid down once, so a dense grid fills its blocks while a lone country road gets a strip
  if (p.layer && mpp < 60 && !A) {
    const lay = p.layer(), lc = lay.getContext('2d'), keep = ctx;
    lc.lineCap = 'round'; lc.lineJoin = 'round'; lc.strokeStyle = STYLE.builtUp[0]; lc.lineWidth = Math.max(1, STYLE.builtUp[2] / mpp);
    ctx = lc; // path() and clipTile() draw on whichever context is current
    pass('transportation', (t, f) => { const c = f.properties.class; if (f.type !== 2 || (c !== 'minor' && c !== 'service' && c !== 'tertiary')) return false; lc.globalAlpha = 1; path(t, f.loadGeometry(), false); lc.stroke(); return false; });
    ctx = keep; ctx.globalAlpha = STYLE.builtUp[1]; ctx.drawImage(lay, 0, 0);
  }
  // the satellite is too coarse to tell a yard from a pavement and smears park green over dense streets: around buildings the ground loses that false green, so packed blocks read as paving
  if (A && p.soft && p.layer && mpp < 9) {
    const lay = p.layer(), lc = lay.getContext('2d'), keep = ctx; lc.lineCap = lc.lineJoin = 'round'; lc.fillStyle = lc.strokeStyle = '#8f8a82'; lc.lineWidth = 15 / mpp; ctx = lc;
    pass('building', (t, f) => { if (t.clip || f.type !== 3) return false; lc.globalAlpha = 1; path(t, f.loadGeometry(), true); lc.fill(); lc.stroke(); return false; });
    ctx = keep; ctx.save(); ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = 0.85; ctx.drawImage(lay, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.22; ctx.drawImage(lay, 0, 0); ctx.restore();
  }
  if (!A) pass('landcover', (t, f) => { const s = STYLE.landcover[f.properties.class] || STYLE.landcover[f.properties.subclass]; return s ? fill(t, f, s[0], s[1]) : false; });
  if (!A) pass('park', (t, f) => fill(t, f, STYLE.park[0], STYLE.park[1]));
  if (!A) pass('landuse', (t, f) => { const s = STYLE.landuse[f.properties.class]; return s ? fill(t, f, s[0], s[1]) : false; });
  if (!(A && mpp > 100)) pass('water', (t, f) => (f.properties.brunnel === 'tunnel' ? false : fill(t, f, STYLE.water[0], A ? (mpp > 16 ? 0.25 : 0.45) : STYLE.water[1])));
  pass('waterway', (t, f) => { const s = STYLE.waterway[f.properties.class]; if (!s || f.properties.brunnel === 'tunnel' || s[0] / mpp < 0.15) return false; return stroke(t, f, STYLE.water[0], s[0], s[1], A ? 0.4 : 0.9); });
  if (!A) pass('aeroway', (t, f) => { const c = STYLE.aeroway[f.properties.class]; if (!c) return false; return f.type === 3 ? fill(t, f, c, 0.9) : stroke(t, f, c, 45, 1); });
  if (mpp < 6 && !A) pass('building', (t, f) => !t.clip && fill(t, f, STYLE.building, 0.95));
  // roads, smallest first so highways end up on top
  const meshes=!!p.streetMeshes;
  const order = ['path', 'track', 'service', 'minor', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway'];
  // from high up only the main roads are drawn over the photo, thin and pale, so towns stay joined up
  const HIGH = { motorway: [2600, 0.75], trunk: [900, 0.6], primary: [260, 0.55], secondary: [120, 0.45], tertiary: [50, 0.4], minor: [36, 0.22] };
  const photoRoads = A ? Math.max(0, Math.min(1, (16 - mpp) / 10)) : 1; // over real photos, painted roads fade out once the photo shows them by itself
  for (const cls of order) {
    const s = STYLE.road[cls], hi = A && mpp >= 12 ? HIGH[cls] : null; if ((ROAD_MAX_MPP[cls] ?? Infinity) < mpp || (photoRoads <= 0 && !(hi && mpp < hi[0]))) continue;
    if (hi && mpp < hi[0]) { pass('transportation', (t, f) => (roadClass(f.properties.class) === cls && f.properties.brunnel !== 'tunnel' ? stroke(t, f, s[0], s[1], cls === 'motorway' ? 1.3 : 0.9, hi[1] * (mpp > 150 ? 0.6 : 1)) : false)); continue; }
    pass('transportation', (t, f) => { const p=f.properties, pc=p.class; if (roadClass(pc)!==cls) return false; if (meshes && !t.clip && t.z===14 && (p.brunnel==='tunnel'||p.brunnel==='bridge')) return false; const ramp=p.ramp===1||p.ramp==='1'||p.ramp===true||pc.endsWith('_link'); const dim=t.clip||p.brunnel==='tunnel'||pc.endsWith('_construction'); const close=meshes&&!t.clip&&t.z===14;
      const width=close?({motorway:16,trunk:16,primary:11,secondary:9,tertiary:7.5,minor:6,service:4.5,track:3.6,path:1.9}[cls]??6):s[1];
      return stroke(t,f,close?'#716e68':s[0],width*(ramp?0.72:1)*(A?0.8:1),close?.35:s[2]*(ramp?0.75:1),(dim?0.45:1)*(A?0.4*photoRoads:1)); });
  }
  if (mpp < 40 && !A) pass('transportation', (t, f) => (f.properties.class === 'rail' && f.properties.brunnel !== 'tunnel' ? stroke(t, f, STYLE.rail[0], STYLE.rail[1], STYLE.rail[2], 0.9) : false));
  ctx.globalAlpha = 1;
  return drawn;
}

/** Tiles at zoom z covering a lat/lon box: [{x,y}] (x wraps around the antimeridian). */
export function tilesFor(z, B) {
  const n = 2 ** z, lx = (lon) => Math.floor(((lon + 180) / 360) * n);
  const ly = (lat) => { const r = (Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n); };
  const out = [];
  for (let y = Math.max(0, ly(B.north)); y <= Math.min(n - 1, ly(B.south)); y++) for (let x = lx(B.west); x <= lx(B.east); x++) out.push({ x: ((x % n) + n) % n, y });
  return out;
}

// Public-domain aerial photos (USDA NAIP via USGS The National Map, about 1 m per pixel), United States only.
export const AERIAL_URL = (z, x, y) => `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`;
// Everywhere else (and from high up): Sentinel-2 cloudless 2016 by EOX, a cloud-free satellite mosaic of the whole planet at ~10 m per pixel (CC BY 4.0).
export const SAT_URL = (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`;
const US_BOXES = [[24.4, 49.5, -125, -66.8], [51, 71.6, -180, -129], [18.8, 22.4, -160.6, -154.6], [17.8, 18.6, -67.4, -65.1]]; // lower 48, Alaska, Hawaii, Puerto Rico
/** Does a lat/lon box fall in the US aerial-photo coverage? */
export function inAerialCoverage(B) { return US_BOXES.some(([s, n, w, e]) => B.south < n && B.north > s && B.west < e && B.east > w); }
/** Photo zoom for a patch: about one photo pixel per canvas pixel, at most maxTiles photo tiles, never finer than z16, the finest level the USGS cache has (about 1.6–2.2 m per pixel). */
export function aerialZoom(B, mpp, maxTiles = 64, max = 16) {
  const lat = (B.north + B.south) / 2;
  let z = Math.max(2, Math.min(max, Math.round(Math.log2((156543.034 * Math.cos((lat * Math.PI) / 180)) / Math.max(mpp, 0.3)))));
  while (z > 2 && tilesFor(z, B).length > maxTiles) z--;
  return z;
}
/** Lat/lon of a web-map tile's corner (x, y may be fractional). */
export function tileCornerLL(z, x, y) { const n = 2 ** z; return { lon: (x / n) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI }; }

/**
 * Tone for the satellite mosaic, in place (RGBA bytes). Its dark ground is too dark and its deserts and beaches are burnt out to near white:
 * lift the darks, hold the brights back, and give burnt-out warm ground its sand colour again. Snow (no warmth) stays white.
 */
export function satTone(d) {
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    r += 0.45 * r * (1 - r); g += 0.45 * g * (1 - g); b += 0.45 * b * (1 - b);
    const L = 0.3 * r + 0.59 * g + 0.11 * b, t = Math.max(0, Math.min(1, (L - 0.62) / 0.36)), warm = Math.max(0, Math.min(1, (r - b) * 9));
    const k = t * t * (3 - 2 * t) * warm;
    d[i] = 255 * (r + (0.8 * L - r) * k); d[i + 1] = 255 * (g + (0.69 * L - g) * k); d[i + 2] = 255 * (b + (0.53 * L - b) * k);
  }
  return d;
}
