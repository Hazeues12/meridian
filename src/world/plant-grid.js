// Where trees may stand: a lattice fixed to the Earth, shared by the trees beside you (world/breakables.js) and the woods beyond
// (world/forest.js). Every spot has whole-number coordinates that never change, whichever local frame the game hangs its metres from, so a
// tree seen from a kilometre away is the same tree, in the same place, of the same kind and size, when you land under it.
import { M_PER_DEG } from '../core/geo.js';
const BAND = 2880; // rows that share one column width: about 30 km, and a multiple of every clump size

/** 0..1 from whole numbers, the same everywhere and always. */
export function spot(i, j, k = 0) {
  let h = Math.imul(i | 0, 0x9E3779B1) ^ Math.imul(j | 0, 0x85EBCA77) ^ Math.imul(k + 1 | 0, 0xC2B2AE3D);
  h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D); h = Math.imul(h ^ h >>> 12, 0x297A2D39); return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
/** Whole-number name of a mapped point (a street tree, a crown in a photo): about a metre fine. */
export function pointKey(frame, x, z) { const q = frame.toLL(x, z); return [Math.round(q.lon * 1e5), Math.round(q.lat * 1e5)]; }

/** The lattice of spacing S metres seen from a local frame. */
export class PlantGrid {
  constructor(frame, S) { this.S = S; this.lon0 = frame.lon0 ?? 0; this.z0 = (frame.lat0 ?? 0) * M_PER_DEG; this.kx = frame.kx ?? M_PER_DEG; }
  row(z) { return Math.round((z - this.z0) / this.S); }
  /** Degrees per column in a row. */
  _dLon(j) { const mid = -(Math.floor(j / BAND) + 0.5) * BAND * this.S / M_PER_DEG; return this.S / (M_PER_DEG * Math.max(Math.cos(mid * Math.PI / 180), 0.01)); }
  col(x, j) { return Math.round((x / this.kx + this.lon0) / this._dLon(j)); }
  /** The spot (i, j) in local metres, moved off the lattice by its own fixed amount. */
  at(i, j) { return [((i + (spot(i, j, 1) - 0.5) * 0.84) * this._dLon(j) - this.lon0) * this.kx, (j + (spot(i, j, 2) - 0.5) * 0.84) * this.S + this.z0]; }
  /** Of a square of k x k spots, the one that stands for them all from far away. */
  lead(a, b, k) { return k === 1 ? [a, b] : [a * k + Math.floor(spot(a, b, 11) * k), b * k + Math.floor(spot(a, b, 12) * k)]; }
}
/** How tall a tree of a kind grows, r: its own 0..1. */
export const treeHeight = (kind, r) => kind === 'cactus' ? 2 + r * 4 : 4.5 + r * (kind === 'pine' || kind === 'gum' || kind === 'column' ? 9 : 7.8);
/** Trees of a closed wood race each other for light: twice as tall as those in the open, and slim. */
export const woodHeight = (kind, r, lat) => kind === 'cactus' || kind === 'brush' ? treeHeight(kind, r) : kind === 'umbrella' ? 6 + r * 7 : Math.abs(lat) < 13 && kind === 'broadleaf' ? 15 + r * r * 22 : Math.abs(lat) < 23.5 && kind !== 'pine' ? 11 + r * 12 : kind === 'pine' ? 12 + r * 15 : kind === 'gum' ? 13 + r * 17 : 11 + r * 11;
/** Width of a wood's tree for its height. */
export const woodWidth = (kind, h) => h * (kind === 'pine' ? 0.62 : kind === 'palm' || kind === 'umbrella' || kind === 'cactus' || kind === 'column' ? 1 : h > 24 ? 0.58 : 0.68);
export const isWood = (c) => c === 1 || c === 8;
export const crownHeight = (size, r) => 4.5 + size * 6.5 + r * 2.6;
