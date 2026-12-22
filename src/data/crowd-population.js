// Quantized 2020 resident density. It anchors crowd *scale*, not a measured footfall or live location.
import { inflate } from './pack.js';

export const POP_CREDIT = 'Population: European Commission, Joint Research Centre, GHS-POP R2023A (2020), CC BY 4.0; Meridian aggregation';
export const POP_SOURCE = 'https://human-settlement.emergency.copernicus.eu/ghs_pop2023.php';

// ESRI:54009 uses Mollweide on the WGS84 semi-major axis.
export function populationPoint(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90) return null;
  const phi = lat * Math.PI / 180, lam = (((lon + 180) % 360 + 360) % 360 - 180) * Math.PI / 180;
  let t = phi;
  if (Math.abs(lat) >= 89.99999) t = Math.sign(lat) * Math.PI / 2;
  else for (let i = 0; i < 14; i++) {
    const step = (2 * t + Math.sin(2 * t) - Math.PI * Math.sin(phi)) / (2 + 2 * Math.cos(2 * t));
    t -= step; if (Math.abs(step) < 1e-10) break;
  }
  const r = Math.SQRT2 * 6378137;
  return { x: (2 * r / Math.PI) * lam * Math.cos(t), y: r * Math.sin(t) };
}

export async function loadPopulationDensity(grid = globalThis.__MERIDIAN_POPULATION__) {
  if (!grid) return null;
  const bytes = await inflate(Uint8Array.from(atob(grid.data), c => c.charCodeAt(0)));
  if (bytes.length !== grid.width * grid.height) throw new Error('Invalid population grid dimensions');
  return (lat, lon) => {
    const p = populationPoint(lat, lon);
    if (!p) return 0;
    const col = Math.floor((p.x - grid.west) / grid.cellMetres);
    const row = Math.floor((grid.north - p.y) / grid.cellMetres);
    const q = row >= 0 && row < grid.height && col >= 0 && col < grid.width ? bytes[row * grid.width + col] : 0;
    return 2 ** (q / 12) - 1;
  };
}

/** Fictional people per metre at peak: mapped foot access, nearby floor area, regional density. */
export function pedestrianWeight(access, area, density) {
  if (!access) return 0;
  const floors = Math.min(.19, Math.max(0, area) / 380_000);
  const residents = density == null ? .49 : Math.min(1.85, Math.log2(1 + Math.max(0, density) / 8) / 6.6);
  const sidewalks = access === 2 ? 1.48 : 1;
  // Allow a few destinations/visitors even in residentially sparse business or tourist districts.
  const regionalScale = density == null ? 1 : .12 + .88 * Math.min(1, Math.sqrt(Math.max(0, density) / 180));
  return Math.min(.44, sidewalks * regionalScale * (.001 + residents * .10 + floors * (.35 + residents * .65)));
}

// Keep the simulated daytime crowd plausible even when a rural map has many roads.
// Resident density is not pedestrian footfall: nearby floor area allows commuters and visitors.
export function pedestrianNeighborhoodLimit(density,area){
  if(density==null)return Infinity;
  const d=Math.max(0,density),a=Math.max(0,area);
  return Math.round(8+d/35+1.5*Math.sqrt(d)+Math.min(160,a/1800));
}
