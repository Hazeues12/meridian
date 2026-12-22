// Secret places: real spots on Earth and in the solar system, each hiding something that is part of Meridian's story.
// Nothing marks them on the map. Rumours on the Powers tab hint where to look; getting close makes the air shimmer.
// Each has a condition that fits the place: be deep enough, high enough, standing on it, looking with x-ray, at night.

export const SECRETS = [
  { id: 'challenger', name: 'Challenger Deep', lat: 11.3733, lon: 142.5917, km: 25, need: { depth: 40 }, hint: 'The deepest water on Earth, in the western Pacific, keeps something cold and old.', lore: 'Wedged in the trench wall: a shard of grey metal that hums against your hand. It is the same alloy as the asteroid you turned away. It has been down here far longer than people have.' },
  { id: 'everest', name: 'Summit of Everest', lat: 27.9881, lon: 86.925, km: 1.5, need: { alt: 8500, ground: true }, hint: 'Stand on the highest ground there is.', lore: 'Under the snow at the very top, a sealed tin. Inside, a note in Rosa\'s handwriting, dated twenty years before you met her: "If you are reading this, he found the way up."' },
  { id: 'richat', name: 'The Eye of the Sahara', lat: 21.124, lon: -11.4017, km: 30, need: { above: 3000 }, hint: 'From high above, a ring of rock in Mauritania looks back at the sky.', lore: 'From up here the rings line up like a target. The innermost ring points due north, straight at the place where the first villain broadcast began.' },
  { id: 'vostok', name: 'Lake Vostok', lat: -77.5, lon: 106.0, km: 60, need: { xray: true }, hint: 'In Antarctica, under four kilometres of ice, there is a lake. Look through the ice.', lore: 'Your x-ray reaches the lake sealed under the ice for fifteen million years. Something down there blinks a light back at you: three short, three long, three short.' },
  { id: 'paranal', name: 'Cerro Paranal', lat: -24.627, lon: -70.404, km: 6, need: { night: true }, hint: 'Visit the observatory domes in the Atacama desert after dark.', lore: 'Every telescope here is aimed at the same dark patch of sky, and none of the astronomers asked them to be. Aria is going to want to see this.' },
  { id: 'grand-canyon', name: 'The floor of the Grand Canyon', lat: 36.1069, lon: -112.1129, km: 4, need: { low: 40 }, hint: 'Go down to the river at the bottom of the Grand Canyon.', lore: 'In a layer of rock almost two billion years old, an imprint of a hand, fingers spread. It is not a fossil. Someone pressed it there, hot, the way you could.' },
  { id: 'nemo', name: 'Point Nemo', lat: -48.8767, lon: -123.3933, km: 40, need: { sea: true }, hint: 'Find the point in the ocean furthest from any land.', lore: 'A lone buoy, drifting, blinking a code. Decoded, it is the serial number engraved on the back of Aria\'s watch.' },
  { id: 'krakatoa', name: 'Anak Krakatau', lat: -6.102, lon: 105.423, km: 3, need: { low: 120 }, hint: 'The volcano in the Sunda Strait that grew back from its own ruin.', lore: 'Down in the crater the rock is glassy and fused in a perfect circle, as though something landed here. The burn is centuries old.' },
  { id: 'son-doong', name: 'Son Doong Cave', lat: 17.4567, lon: 106.2875, km: 3, need: { low: 60, slow: true }, hint: 'The largest cave on Earth, in the jungle of Vietnam. Go in slowly.', lore: 'In a chamber big enough for a city block, the walls are scratched with tallies. Thousands of them. Someone waited here a very long time.' },
  { id: 'baikal', name: 'The depths of Lake Baikal', lat: 53.5, lon: 108.0, km: 40, need: { depth: 25 }, hint: 'The oldest and deepest lake in the world, in Siberia.', lore: 'At the bottom, a ring of stones set by hand, older than any town on Earth. In the middle, the same grey metal again.' },
  { id: 'uluru', name: 'Uluru', lat: -25.3444, lon: 131.0369, km: 3, need: { ground: true, alt: 0 }, hint: 'Stand quietly near the great red rock in the centre of Australia.', lore: 'The rock is warm, warmer than the sun can explain. Put your hand on it and you feel a slow pulse, once a minute, like something sleeping.' },
  { id: 'tranquility', name: 'Tranquility Base', body: 'moon', blat: 0.674, blon: 23.473, km: 40, need: { ground: true }, hint: 'Visit the place on the Moon where people first walked.', lore: 'The flag, the bootprints from 1969, all still here. And beside them, newer prints. Barefoot. Much bigger than a person.' },
  { id: 'daedalus', name: 'Daedalus crater, far side of the Moon', body: 'moon', blat: -5.9, blon: 179.4, km: 300, need: { ground: true }, hint: 'The far side of the Moon never faces Earth. Its biggest crater keeps a secret.', lore: 'In the middle of the crater, where no radio from Earth can ever reach, a transmitter sits in the dust, still running, aimed outward.' },
  { id: 'olympus', name: 'Summit of Olympus Mons', body: 'mars', blat: 18.65, blon: -133.8, km: 250, need: { ground: true }, hint: 'Stand on the tallest volcano in the solar system.', lore: 'At the top of Mars, someone has stacked stones into a small cairn. Under the top stone, a scrap of the same cape fabric you wear.' },
  { id: 'europa', name: 'The ice of Europa', body: 'europa', km: 4000, need: { ground: true }, hint: 'Land on the icy moon of Jupiter.', lore: 'Under your feet the cracks in the ice glow faintly blue, from below. The ocean under the ice is warm. And it is lit.' },
  { id: 'corona', name: 'The edge of the Sun', body: 'sun', km: 1.7e6, need: {}, hint: 'Go as close to the Sun as you can stand.', lore: 'In the glare, for a second, a shape in the corona: an open hand, larger than the Earth, held up as if to say stop.' },
];

const D = Math.PI / 180;
export const kmBetween = (a1, o1, a2, o2) => 2 * 6371 * Math.asin(Math.sqrt(Math.sin(((a2 - a1) * D) / 2) ** 2 + Math.cos(a1 * D) * Math.cos(a2 * D) * Math.sin(((o2 - o1) * D) / 2) ** 2));

/** Does the hero's situation meet a secret's condition? s: { where:'earth'|bodyId, lat, lon, km?, alt, above, depth, ground, xray, night, sea, speed }. Pure. */
export function meets(S, s) {
  if ((S.body || 'earth') !== s.where) return false;
  const d = S.body === 'sun' ? s.km : S.body ? (S.blat != null ? kmBetweenR(S.blat, S.blon, s.lat, s.lon, s.R) : 0) : kmBetween(S.lat, S.lon, s.lat, s.lon);
  if (d > S.km) return false; const n = S.need || {};
  if (n.depth && !(s.depth >= n.depth)) return false;
  if (n.alt != null && n.alt > 0 && !(s.alt >= n.alt)) return false;
  if (n.above && !(s.above >= n.above)) return false;
  if (n.low && !(s.above <= n.low)) return false;
  if (n.ground && !s.ground) return false;
  if (n.xray && !s.xray) return false;
  if (n.night && !s.night) return false;
  if (n.sea && !s.sea) return false;
  if (n.slow && !(s.speed < 15)) return false;
  return true;
}
const kmBetweenR = (a1, o1, a2, o2, R) => (kmBetween(a1, o1, a2, o2) / 6371) * R;

export class Secrets {
  constructor(game) { this.g = game; this.t = 0; game.state.secrets ||= {}; }
  found(id) { return !!this.g.state.secrets[id]; }
  update(dt) {
    this.t += dt; if (this.t < 0.5) return; this.t = 0;
    const g = this.g, s = this._situation(); if (!s) return;
    for (const S of SECRETS) {
      if (this.found(S.id)) continue;
      if (meets(S, s)) { this._find(S); continue; }
      if (s.where === 'earth' && !S.body && kmBetween(S.lat, S.lon, s.lat, s.lon) < Math.max(2, S.km * 1.5)) { const p = g.frame.toLocal(S.lat, S.lon); if (Math.hypot(p.x - g.fs.x, p.z - g.fs.z) < 3000) g.fx?.emit('magic', [p.x, (g.env?.groundAt?.(p.x, p.z) ?? 0) + 3 + Math.random() * 6, p.z], 2, [0, 1.5, 0], 2); } // the air shimmers near a secret
    }
  }
  _situation() {
    const g = this.g, fs = g.fs, P = g.powers;
    if (g.space?.active) {
      const sp = g.space, id = sp.near?.id; if (!id) return null; let lat = null, lon = null;
      if (sp.P && sp._bodyDir) { const c = sp.P[id], d = [sp.pos[0] - c[0], sp.pos[1] - c[1], sp.pos[2] - c[2]], l = Math.hypot(...d), loc = sp._bodyDir(id, d.map((v) => v / l), sp.jd()), ll = sp._latLon(loc); lat = ll.lat; lon = ll.lon; }
      return { where: id, lat, lon, R: (sp.near.d / (sp.near.s || 1)), km: sp.near.d - sp.near.d / (sp.near.s || 1), ground: !!sp.grounded, speed: Math.hypot(...sp.vel) * 1000 };
    }
    const ll = g.frame.toLL(fs.x, fs.z), gnd = g.env?.groundAt?.(fs.x, fs.z) ?? 0;
    return { where: 'earth', lat: ll.lat, lon: ll.lon, alt: fs.y, above: fs.y - Math.max(0, gnd), depth: fs.depth || 0, ground: !!fs.grounded, xray: !!P?.xray, night: (g.sky?.uniforms?.uNight?.value || 0) > 0.5, sea: !!(fs.depth > 0.2 || g.env?.waterColumn?.(fs.x, fs.z)), speed: fs.hSpeed || 0 };
  }
  _find(S) {
    const g = this.g; g.state.secrets[S.id] = Date.now();
    const n = Object.keys(g.state.secrets).length;
    g.ui?.toast?.(`Discovery ${n} of ${SECRETS.length}: ${S.name}. ${S.lore}`, 14);
    g.kits?.skills?.gain?.(g.kits.a.id, 150); g.bus?.emit('secret:found', { id: S.id, name: S.name }); g.save?.();
  }
}
