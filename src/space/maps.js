// Real maps of the planets and moons, loaded only once you are in space, small first, then sharp for the world you are near.
// Planets, the Moon and Saturn's rings: Solar System Scope (solarsystemscope.com/textures), CC BY 4.0, resized.
// Moons, Pluto and Charon: USGS Astrogeology Science Center mosaics from NASA Galileo, Voyager, Cassini, Mars Express
// and New Horizons (public domain). Parts of Pluto, Charon and Triton that were never photographed are artist fill.
// Mimas: Cassini global map PIA17214 (NASA/JPL-Caltech/Space Science Institute). Deimos and the five big moons of Uranus:
// Caltech/JPL/USGS maps from Viking and Voyager 2 (space.jpl.nasa.gov/tmaps); Voyager saw only the Uranian moons' southern halves.
import * as THREE from 'three';

export const REAL_MAPS = new Set(['mercury', 'venus', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'phobos', 'io', 'europa', 'ganymede', 'callisto',
  'enceladus', 'tethys', 'dione', 'rhea', 'titan', 'iapetus', 'triton', 'pluto', 'charon', 'mimas', 'deimos', 'miranda', 'ariel', 'umbriel', 'titania', 'oberon']);
export const MAP_CREDITS = 'Planet maps: Solar System Scope (CC BY 4.0), resized · Moons, Pluto, Charon: NASA/JPL-Caltech, USGS Astrogeology, Space Science Institute · Parts no spacecraft photographed (Pluto, Charon, Triton, the north of Uranus\'s moons) are artist fill · Moon orbits: JPL Horizons';
const BASE = 'tex/';

/** Loads and swaps map textures; keeps at most `maxSharp` 2048-px maps on the GPU at once. */
export class MapLoader {
  constructor(maxSharp = 2) { this.loader = new THREE.TextureLoader(); this.state = {}; this.sharp = []; this.maxSharp = maxSharp; this.pixels = {}; }
  _load(url, done, fail) { this.loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; done(t); }, undefined, fail); }
  /** The small map for every world, once (512×256: about 0.7 MB each on the GPU). Falls back to the painted map if missing. */
  small(id, mesh, fallback) {
    if (this.state[id]) return; this.state[id] = 'loading';
    if (!REAL_MAPS.has(id)) { this._set(mesh, fallback()); this.state[id] = 'painted'; return; }
    this._load(BASE + id + '-s.jpg', (t) => { if (this.state[id] === 'sharp') { t.dispose(); return; } this._set(mesh, t); this.state[id] = 'small'; this._sample(id, t.image); },
      () => { this._set(mesh, fallback()); this.state[id] = 'painted'; });
  }
  /** The sharp map for the world filling the view; the oldest sharp map goes back to small. */
  sharpen(id, mesh, smallAgain) {
    if (!REAL_MAPS.has(id) || this.state[id] !== 'small' || this._busy) return; this._busy = true;
    this._load(BASE + id + '.jpg', (t) => {
      this._busy = false; this._set(mesh, t); this.state[id] = 'sharp'; this.sharp.push(id);
      while (this.sharp.length > this.maxSharp) { const old = this.sharp.shift(); this.state[old] = null; smallAgain(old); }
    }, () => { this._busy = false; this.state[id] = 'painted'; });
  }
  _set(mesh, t) { const m = mesh.material, old = m.map; m.map = t; m.needsUpdate = true; if (old && old !== t) old.dispose(); }
  /** Keep the small map's pixels so the ground you land on has the real colours. */
  _sample(id, img) { try { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); this.pixels[id] = { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data }; } catch { /* a tainted canvas: keep painted colours */ } }
  /** Real map colour at a latitude/longitude, or null. */
  colorAt(id, lat, lon) {
    const p = this.pixels[id]; if (!p) return null;
    const x = Math.min(p.w - 1, Math.max(0, Math.floor(((lon + 180) / 360) * p.w))), y = Math.min(p.h - 1, Math.max(0, Math.floor(((90 - lat) / 180) * p.h))), o = 4 * (y * p.w + x);
    return [p.d[o], p.d[o + 1], p.d[o + 2]];
  }
}
