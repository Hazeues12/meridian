// Maps for the planets and moons, painted from what each world really looks like. They are drawn here rather than
// downloaded, so the features are placed by real coordinates (the Moon's seas, Mars's dark regions and ice caps,
// Jupiter's belts and Great Red Spot, Saturn's rings) while the fine texture is generated.
import * as THREE from 'three';

const D = Math.PI / 180;
function hash3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi, s = (t) => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf);
  const l = (a, b, t) => a + (b - a) * t, c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
export function fbm(x, y, z, oct = 5) { let a = 0.5, f = 1, s = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, z * f); a *= 0.5; f *= 2.03; } return s; }
const dir = (lat, lon) => [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)];
const angDist = (la1, lo1, la2, lo2) => Math.acos(Math.max(-1, Math.min(1, Math.sin(la1 * D) * Math.sin(la2 * D) + Math.cos(la1 * D) * Math.cos(la2 * D) * Math.cos((lo1 - lo2) * D)))) / D;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// real features: [lat, lon, radius deg, strength]
const MOON_MARIA = [[33, -16, 18, 1], [28, 17, 9, 1], [8.5, 31, 12, 1], [17, 59, 7, 1], [-8, 51, 9, 0.9], [-21, -17, 10, 0.8], [18, -57, 24, 0.85], [56, 1, 8, 0.7], [-15, 35, 5, 0.8], [-24, -39, 5, 0.8], [-3, -26, 5, 0.7], [26, -2, 4, 0.6]];
const MARS_DARK = [[8, 69, 9, 1], [45, -30, 13, 0.8], [-25, -40, 13, 0.85], [-2, 3, 6, 0.8], [-15, 100, 14, 0.6], [-50, -20, 12, 0.5], [20, 140, 10, 0.4], [-20, -110, 10, 0.4]];
const MARS_BRIGHT = [[-42, 70, 15, 0.6], [-46, -40, 10, 0.4], [20, -100, 25, 0.35]];

/** The colour of a body at a latitude/longitude (0–255 RGB). */
export function colorOf(id, lat, lon) {
  const p = dir(lat, lon), n = (s, o = 5) => fbm(p[0] * s + 11, p[1] * s + 7, p[2] * s + 3, o);
  switch (id) {
    case 'moon': {
      let dark = 0; for (const [a, b, r, k] of MOON_MARIA) dark = Math.max(dark, k * (1 - sm(r * 0.7, r * 1.15 + n(6) * 6, angDist(lat, lon, a, b))));
      let c = mix([182, 180, 172], [84, 84, 86], dark * 0.92); c = mix(c, [0, 0, 0], (n(14) - 0.5) * 0.35);
      const tycho = angDist(lat, lon, -43, -11); if (tycho < 2) c = mix(c, [235, 235, 230], 0.8); else if (tycho < 40 && n(30, 2) > 0.62) c = mix(c, [220, 220, 214], 0.25);
      return crater(c, p, 40, 0.18);
    }
    case 'mercury': return crater(mix([150, 142, 134], [96, 90, 84], n(5)), p, 55, 0.25);
    case 'venus': { const band = Math.sin(lat * D * 6 + n(3) * 5) * 0.5 + 0.5; return mix([238, 220, 170], [206, 170, 110], band * 0.45 + (n(4) - 0.5) * 0.4); }
    case 'mars': {
      let c = mix([190, 98, 58], [150, 72, 44], n(4)); let dark = 0, bright = 0;
      for (const [a, b, r, k] of MARS_DARK) dark = Math.max(dark, k * (1 - sm(r * 0.4, r * 1.2 + n(7) * 8, angDist(lat, lon, a, b))));
      for (const [a, b, r, k] of MARS_BRIGHT) bright = Math.max(bright, k * (1 - sm(r * 0.5, r * 1.2, angDist(lat, lon, a, b))));
      c = mix(c, [92, 58, 44], dark * 0.75); c = mix(c, [222, 170, 120], bright);
      if (lat > -14 && lat < -4 && lon > -110 && lon < -45 && Math.abs(lat + 8 + Math.sin(lon * 0.2) * 2) < 1.4) c = mix(c, [80, 44, 32], 0.7); // Valles Marineris
      if (angDist(lat, lon, 18.6, -133.8) < 3) c = mix(c, [120, 70, 50], 0.5); // Olympus Mons
      const cap = Math.max(sm(78, 84, lat + n(9) * 6), sm(80, 86, -lat + n(9) * 6)); return mix(c, [245, 244, 240], cap);
    }
    case 'jupiter': {
      const t = lat + (n(4, 4) - 0.5) * 6, belts = [[7, 17, 1], [-20, -7, 1.1], [22, 27, 0.6], [-32, -26, 0.5], [35, 40, 0.4], [-44, -38, 0.4]];
      let c = mix([232, 222, 200], [214, 196, 170], n(3)); for (const [a, b, k] of belts) if (t > a && t < b) c = mix(c, [164, 112, 78], k * 0.75 * (0.7 + n(8) * 0.6));
      if (Math.abs(t) > 48) c = mix(c, [176, 160, 140], sm(48, 70, Math.abs(t)));
      const dx = ((lon - 60 + 540) % 360 - 180) / 13, dy = (lat + 22.5) / 7, grs = dx * dx + dy * dy; if (grs < 1) c = mix(c, [196, 96, 62], (1 - grs) * 0.9); // the Great Red Spot
      return c;
    }
    case 'saturn': { const t = lat + (n(3, 3) - 0.5) * 3; const b = Math.sin(t * D * 9) * 0.5 + 0.5; let c = mix([230, 212, 164], [202, 176, 124], b * 0.5); if (lat > 70) c = mix(c, [150, 160, 150], sm(70, 84, lat)); return c; }
    case 'uranus': return mix([166, 222, 228], [196, 236, 238], sm(20, 80, Math.abs(lat)) * 0.4 + (n(3) - 0.5) * 0.06);
    case 'neptune': { let c = mix([52, 92, 214], [80, 124, 230], Math.sin(lat * D * 5 + n(3) * 3) * 0.25 + 0.25); const dx = ((lon + 540) % 360 - 180) / 9, dy = (lat + 20) / 5; if (dx * dx + dy * dy < 1) c = mix(c, [24, 40, 120], 0.7); return c; }
    case 'io': { let c = mix([226, 206, 96], [196, 160, 70], n(5)); if (n(18, 3) > 0.68) c = mix(c, [60, 40, 30], 0.8); if (Math.abs(lat) > 60) c = mix(c, [150, 110, 80], 0.4); return c; }
    case 'europa': { let c = mix([226, 214, 196], [200, 186, 170], n(4)); const l = Math.abs(Math.sin(p[0] * 9 + n(2) * 6) * Math.sin(p[1] * 7 + p[2] * 5)); if (l < 0.04) c = mix(c, [140, 90, 60], 0.7); return c; }
    case 'ganymede': return crater(mix([150, 138, 124], [96, 86, 76], sm(0.45, 0.6, n(3))), p, 30, 0.2);
    case 'callisto': return crater(mix([88, 78, 66], [70, 62, 54], n(5)), p, 70, 0.4, [200, 196, 186]);
    case 'titan': return mix([214, 156, 76], [190, 130, 60], n(3) * 0.6);
    case 'titania': return crater(mix([150, 144, 140], [110, 104, 100], n(5)), p, 40, 0.2);
    case 'oberon': return crater(mix([140, 128, 118], [100, 90, 84], n(5)), p, 44, 0.3);
    case 'umbriel': return crater(mix([92, 90, 90], [70, 68, 68], n(5)), p, 40, 0.25);
    case 'ariel': return crater(mix([180, 176, 172], [140, 136, 132], n(6)), p, 34, 0.15);
    case 'miranda': { const band = Math.abs(Math.sin(lon * 0.05 + n(2) * 6)); return crater(mix([170, 166, 162], [120, 116, 112], band * 0.6 + n(5) * 0.4), p, 30, 0.2); }
    case 'mimas': { const dx = lon - 112, h = Math.hypot(dx * Math.cos(lat * Math.PI / 180), lat) ; return h < 16 ? mix([120, 118, 116], [190, 188, 184], h / 16) : crater(mix([196, 194, 190], [150, 148, 144], n(5)), p, 36, 0.35); } // Herschel crater
    case 'triton': { let c = mix([220, 196, 186], [190, 170, 164], n(5)); if (lat < -15) c = mix(c, [236, 214, 206], 0.5); return c; }
    case 'phobos': case 'deimos': return crater(mix([110, 100, 90], [84, 76, 68], n(5)), p, 30, 0.3);
    default: return [128, 128, 128];
  }
}
function crater(c, p, freq, k, rim = null) {
  const v = fbm(p[0] * freq, p[1] * freq, p[2] * freq, 2); if (v > 0.7) return mix(c, rim || [210, 206, 198], (v - 0.7) * k * 4); if (v < 0.3) return mix(c, [40, 38, 36], (0.3 - v) * k * 2); return c;
}

/** An equirectangular texture for a body (u = longitude −180…180, v = latitude 90…−90). */
export function bodyTexture(id, W = 1024) {
  const H = W / 2, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d'), im = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) { const lat = 90 - ((y + 0.5) / H) * 180; for (let x = 0; x < W; x++) { const [r, g, b] = colorOf(id, lat, ((x + 0.5) / W) * 360 - 180), o = 4 * (y * W + x); im.data[o] = r; im.data[o + 1] = g; im.data[o + 2] = b; im.data[o + 3] = 255; } }
  ctx.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Ring brightness from the planet's centre outwards (Saturn: C, B, Cassini Division, A with the Encke Gap, F). */
export function ringTexture(id, [r0, r1]) {
  const W = 1024, c = document.createElement('canvas'); c.width = W; c.height = 1; const ctx = c.getContext('2d'), im = ctx.createImageData(W, 1);
  for (let x = 0; x < W; x++) {
    const r = r0 + ((x + 0.5) / W) * (r1 - r0); let a = 0, col = [210, 196, 170];
    if (id === 'saturn') {
      if (r < 92000) a = 0.18; else if (r < 117580) a = 0.92; else if (r < 122170) a = 0.05; else if (r < 136775) a = Math.abs(r - 133589) < 160 ? 0.05 : 0.6; else if (Math.abs(r - 140180) < 300) a = 0.5;
      a *= 0.8 + 0.2 * Math.sin(r * 0.012) * Math.sin(r * 0.0031); if (r < 92000) col = [150, 136, 120];
    } else { for (const k of [41837, 44718, 51149]) if (Math.abs(r - k) < 400) a = 0.35; col = [120, 130, 140]; }
    im.data[4 * x] = col[0]; im.data[4 * x + 1] = col[1]; im.data[4 * x + 2] = col[2]; im.data[4 * x + 3] = Math.round(a * 255);
  }
  ctx.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** A soft round glow (the Sun's corona, atmospheres seen edge-on). */
export function glowTexture(rgb) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.25, `rgba(${rgb},0.55)`); gr.addColorStop(0.55, `rgba(${rgb},0.12)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, S, S); return new THREE.CanvasTexture(c);
}
