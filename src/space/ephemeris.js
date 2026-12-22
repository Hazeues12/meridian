// Where everything in the solar system is, from real orbital data.
// Planets: JPL "Keplerian Elements for Approximate Positions of the Major Planets" (E. M. Standish, valid 1800–2050),
//   https://ssd.jpl.nasa.gov/planets/approx_pos.html : a (AU), e, I, L, long. perihelion, long. node (deg) and their rates per century.
// Moon: the low-precision formula of the Astronomical Almanac (about 0.3° and 0.2 % in distance).
// Sizes, tilts and gravity: NASA planetary fact sheets; pole directions: IAU WGCCRE (RA, Dec of the north pole, J2000).
// Frames: positions come out in km, geocentric, equatorial J2000 (x to the March equinox, z to the celestial north pole).

import { MOON_EL, EPOCH } from './moon-elements.js';

export const AU = 149597870.7, C_KMS = 299792.458, OBLIQ = 23.43928 * Math.PI / 180;
const D = Math.PI / 180;

const EL = { // a e I L varpi Omega, then rates per Julian century
  mercury: [[0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  venus: [[0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255], [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418]],
  earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  mars: [[1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  jupiter: [[5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
};

/** The bodies: radius km, surface gravity m/s², north pole (RA, Dec deg), rotation period h (negative = retrograde).
 *  W: IAU WGCCRE 2015 prime meridian [W0 deg, deg/day] (NAIF pck00011), so the maps face the right way today.
 *  Moons (parent set) follow real orbits (moon-elements.js) and keep one face to their planet, like the real ones. */
export const BODIES = {
  sun: { name: 'Sun', r: 695700, g: 274, pole: [286.13, 63.87], rot: 609.12, W: [84.176, 14.1844] },
  mercury: { name: 'Mercury', r: 2439.7, g: 3.7, pole: [281.0103, 61.4155], rot: 1407.6, tilt: 0.03, W: [329.5988, 6.1385108] },
  venus: { name: 'Venus', r: 6051.8, g: 8.87, pole: [272.76, 67.16], rot: -5832.5, tilt: 177.4, W: [160.20, -1.4813688] },
  earth: { name: 'Earth', r: 6371, g: 9.81, pole: [0, 90], rot: 23.9345, tilt: 23.44 },
  moon: { name: 'Moon', r: 1737.4, g: 1.62, pole: [269.99, 66.54], rot: 655.72, parent: 'earth' },
  mars: { name: 'Mars', r: 3389.5, g: 3.71, pole: [317.68143, 52.8865], rot: 24.623, tilt: 25.19, W: [176.049863, 350.891982443297] },
  phobos: { name: 'Phobos', r: 11.27, g: 0.0057, parent: 'mars' },
  deimos: { name: 'Deimos', r: 6.2, g: 0.003, parent: 'mars' },
  jupiter: { name: 'Jupiter', r: 69911, g: 24.79, pole: [268.056595, 64.495303], rot: 9.925, tilt: 3.13, W: [284.95, 870.536] },
  io: { name: 'Io', r: 1821.6, g: 1.796, parent: 'jupiter' },
  europa: { name: 'Europa', r: 1560.8, g: 1.315, parent: 'jupiter' },
  ganymede: { name: 'Ganymede', r: 2634.1, g: 1.428, parent: 'jupiter' },
  callisto: { name: 'Callisto', r: 2410.3, g: 1.235, parent: 'jupiter' },
  saturn: { name: 'Saturn', r: 58232, g: 10.44, pole: [40.589, 83.537], rot: 10.656, tilt: 26.73, rings: [74500, 140220], W: [38.90, 810.7939024] },
  mimas: { name: 'Mimas', r: 198.2, g: 0.064, parent: 'saturn' },
  enceladus: { name: 'Enceladus', r: 252.1, g: 0.113, parent: 'saturn' },
  tethys: { name: 'Tethys', r: 531.1, g: 0.146, parent: 'saturn' },
  dione: { name: 'Dione', r: 561.4, g: 0.232, parent: 'saturn' },
  rhea: { name: 'Rhea', r: 763.8, g: 0.264, parent: 'saturn' },
  titan: { name: 'Titan', r: 2574.7, g: 1.352, parent: 'saturn' },
  iapetus: { name: 'Iapetus', r: 734.5, g: 0.223, parent: 'saturn' },
  uranus: { name: 'Uranus', r: 25362, g: 8.69, pole: [257.311, -15.175], rot: -17.24, tilt: 97.77, rings: [41837, 51149], W: [203.81, -501.1600928] },
  miranda: { name: 'Miranda', r: 235.8, g: 0.079, parent: 'uranus' },
  ariel: { name: 'Ariel', r: 578.9, g: 0.27, parent: 'uranus' },
  umbriel: { name: 'Umbriel', r: 584.7, g: 0.2, parent: 'uranus' },
  titania: { name: 'Titania', r: 788.9, g: 0.379, parent: 'uranus' },
  oberon: { name: 'Oberon', r: 761.4, g: 0.346, parent: 'uranus' },
  neptune: { name: 'Neptune', r: 24622, g: 11.15, pole: [299.36, 43.46], rot: 16.11, tilt: 28.32, W: [249.978, 541.1397757] },
  triton: { name: 'Triton', r: 1353.4, g: 0.779, parent: 'neptune' },
  pluto: { name: 'Pluto', r: 1188.3, g: 0.62, pole: [132.993, -6.163], rot: -153.29, tilt: 122.5, W: [302.695, 56.3625225] },
  charon: { name: 'Charon', r: 606, g: 0.288, parent: 'pluto' },
};

export const jdOf = (ms) => ms / 86400000 + 2440587.5;
const centuries = (jd) => (jd - 2451545.0) / 36525;
const wrap = (d) => ((d % 360) + 540) % 360 - 180;

/** Heliocentric ecliptic J2000 position of a planet in AU. */
export function helioEcliptic(name, jd) {
  const [e0, r] = EL[name], T = centuries(jd), k = e0.map((v, i) => v + r[i] * T);
  const [a, e, I, L, wbar, O] = k, w = wbar - O, M = wrap(L - wbar);
  let E = M + (e / D) * Math.sin(M * D); // solve Kepler's equation in degrees
  for (let i = 0; i < 8; i++) { const dM = M - (E - (e / D) * Math.sin(E * D)), dE = dM / (1 - e * Math.cos(E * D)); E += dE; if (Math.abs(dE) < 1e-8) break; }
  const xp = a * (Math.cos(E * D) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E * D);
  const cw = Math.cos(w * D), sw = Math.sin(w * D), cO = Math.cos(O * D), sO = Math.sin(O * D), cI = Math.cos(I * D), sI = Math.sin(I * D);
  return [(cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp, (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp, sw * sI * xp + cw * sI * yp];
}
/** Ecliptic → equatorial (rotate about x by the obliquity). */
export const eclToEq = ([x, y, z]) => [x, y * Math.cos(OBLIQ) - z * Math.sin(OBLIQ), y * Math.sin(OBLIQ) + z * Math.cos(OBLIQ)];

/** The Moon, geocentric equatorial, km (Astronomical Almanac low-precision formula). */
export function moonGeo(jd) {
  const T = centuries(jd), s = (x) => Math.sin(x * D), c = (x) => Math.cos(x * D);
  const lam = 218.32 + 481267.881 * T + 6.29 * s(135.0 + 477198.87 * T) - 1.27 * s(259.3 - 413335.36 * T) + 0.66 * s(235.7 + 890534.22 * T) + 0.21 * s(269.9 + 954397.74 * T) - 0.19 * s(357.5 + 35999.05 * T) - 0.11 * s(186.5 + 966404.03 * T);
  const bet = 5.13 * s(93.3 + 483202.02 * T) + 0.28 * s(228.2 + 960400.89 * T) - 0.28 * s(318.3 + 6003.15 * T) - 0.17 * s(217.6 - 407332.21 * T);
  const pi = 0.9508 + 0.0518 * c(135.0 + 477198.87 * T) + 0.0095 * c(259.3 - 413335.36 * T) + 0.0078 * c(235.7 + 890534.22 * T) + 0.0028 * c(269.9 + 954397.74 * T);
  const r = 6378.14 / Math.sin(pi * D);
  return eclToEq([r * c(bet) * c(lam), r * c(bet) * s(lam), r * s(bet)]);
}

/** Unit vector of a north pole given RA/Dec (deg), equatorial. */
export const poleVec = ([ra, dec]) => [Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)];

/** Greenwich mean sidereal time, radians (IAU 1982, good to a fraction of a second here). */
export function gmst(jd) {
  const T = centuries(jd), g = 280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T;
  return (((g % 360) + 360) % 360) * D;
}

/** Every body's geocentric equatorial position (km) at a Julian date. Moons circle their planet's equator. */
export function positions(jd) {
  const out = { earth: [0, 0, 0] }, earthH = eclToEq(helioEcliptic('earth', jd)).map((v) => v * AU);
  out.sun = earthH.map((v) => -v);
  for (const p of ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']) { const h = eclToEq(helioEcliptic(p, jd)).map((v) => v * AU); out[p] = [h[0] - earthH[0], h[1] - earthH[1], h[2] - earthH[2]]; }
  out.moon = moonGeo(jd);
  out.pluto = sub3(eclToEq(kepler(MOON_EL.pluto, jd)), earthH);
  for (const id of Object.keys(BODIES)) { const el = MOON_EL[id]; if (!el || id === 'pluto') continue; const r = kepler(el, jd), c = out[BODIES[id].parent]; out[id] = [c[0] + r[0], c[1] + r[1], c[2] + r[2]]; }
  return out;
}
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Position (km) from osculating elements at their epoch, the mean anomaly advanced by the mean period. Pure. */
export function kepler(el0, jd) {
  let el = el0;
  const t = jd - EPOCH, dn = (el.dnode || 0) * t, dw = (el.dw || 0) * t, M = (el.M + (360 / el.P) * t - dn - dw) % 360, e = el.e; // mean longitude advances at the real rate; node and periapsis drift
  el = { ...el, node: el.node + dn, w: el.w + dw };
  let E = M * D; for (let k = 0; k < 6; k++) E -= (E - e * Math.sin(E) - M * D) / (1 - e * Math.cos(E));
  const xp = el.a * (Math.cos(E) - e), yp = el.a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = el.w * D, O = el.node * D, I = el.i * D, cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
  return [(cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp, (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp, sw * sI * xp + cw * sI * yp];
}
/** A moon's orbit normal (unit, equatorial): its spin axis too, since these moons keep one face to the planet. */
export function orbitPole(id) { const el = MOON_EL[id]; if (!el) return null; const I = el.i * D, O = el.node * D; return [Math.sin(I) * Math.sin(O), -Math.sin(I) * Math.cos(O), Math.cos(I)]; }
/** Days of one orbit (moons) — what a day lasts on a tidally locked moon. */
export const periodDays = (id) => MOON_EL[id]?.P;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const hash = (s) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 1000; return h / 1000; };

/** Latitude/longitude/height (deg, deg, km) above a spherical Earth, from a geocentric equatorial position. */
export function eciToGeo(p, jd) {
  const th = gmst(jd), x = p[0] * Math.cos(-th) - p[1] * Math.sin(-th), y = p[0] * Math.sin(-th) + p[1] * Math.cos(-th), r = Math.hypot(p[0], p[1], p[2]);
  return { lat: Math.asin(p[2] / r) / D, lon: Math.atan2(y, x) / D, h: r - BODIES.earth.r };
}
/** The reverse: a point above the Earth to geocentric equatorial km. */
export function geoToEci(lat, lon, hKm, jd) {
  const r = BODIES.earth.r + hKm, th = gmst(jd) + lon * D, cl = Math.cos(lat * D);
  return [r * cl * Math.cos(th), r * cl * Math.sin(th), r * Math.sin(lat * D)];
}
/** East, north, up unit vectors at a place, equatorial. */
export function enuAt(lat, lon, jd) {
  const th = gmst(jd) + lon * D, sl = Math.sin(lat * D), cl = Math.cos(lat * D), ct = Math.cos(th), st = Math.sin(th);
  return { e: [-st, ct, 0], n: [-sl * ct, -sl * st, cl], u: [cl * ct, cl * st, sl] };
}
