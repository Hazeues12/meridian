// The kinds of hero you can create. Every one is an original character type: none uses another publisher's names,
// costumes or symbols. Each maps its powers onto the same controls:
//   primary   = left mouse / RT / the first power button      (the flier's heat vision)
//   secondary = right mouse / LT / the second power button     (the flier's freeze breath)
//   grab      = Q / RB / Grab-throw
//   move      = how they get around (F / Y toggles fly-walk for fliers; Space jumps or rises; Shift is their special)
export const ARCHETYPES = [
  {
    id: 'paragon', style: 'flier', name: 'Paragon', kind: 'The flying powerhouse',
    space: { can: true, how: 'Fly straight up at top speed: past 1,000 km you leave the atmosphere.' },
    resource: { name: 'Solar energy', color: 0x46d6ff, how: 'Sunlight recharges you; orbit overcharges you.' }, rescue: { range: 45, secs: 1.4, alt: 16, batch: 1, verb: 'carry them out' }, grab: { range: 60, throw: 1 },
    blurb: 'Flight to the edge of space, heat vision, freeze breath, and strength enough to lift buildings.',
    move: 'fly', flyMul: 1, scale: 1, cape: true,
    colors: { suit: 0x1a2f6e, accent: 0xf0c24b, cape: 0xf2ecda, trim: 0xc9962c },
    labels: { primary: 'Heat', secondary: 'Freeze', grab: 'Grab / throw', special: 'Boost' },
    beam: { color: 0xff3a1a, range: 900, dps: 1 }, cone: 'ice',
    controls: 'F fly/walk · Space up · C down · Shift boost · left mouse heat vision · right mouse freeze breath · Q grab and throw',
  },
  {
    id: 'velocity', style: 'runner', name: 'Velocity', kind: 'The speedster',
    space: { can: false, how: 'A speedster needs ground under his feet: there is nothing to run on up there.' },
    resource: { name: 'Momentum', color: 0xffd23f, how: 'Builds while you run fast; drains slowly standing still.' }, rescue: { range: 30, secs: 0.35, alt: 8, batch: 1, verb: 'run them out in a blur' }, grab: { range: 10, throw: 2.2 },
    blurb: 'No flight, but nothing on Earth is faster on foot: run up to three times the speed of sound, across water and up walls. Hold Shift to slow the world down.',
    move: 'run', scale: 1, cape: false, waterRun: true, wallRun: true,
    colors: { suit: 0x9c1d1d, accent: 0xffd23f, cape: 0x9c1d1d, trim: 0xffd23f },
    labels: { primary: 'Punches', secondary: 'Whirlwind', grab: 'Grab / throw', special: 'Slow time' },
    beam: { color: 0xffe45c, range: 14, dps: 2.2, short: true }, cone: 'dust',
    controls: 'Arrows run (hold Shift for bullet time) · speed tiers set your top speed · Space jumps · left mouse lightning punches (dashes to whoever you aim at; thieves are disarmed unhurt) · right mouse whirlwind (a vortex that starves fires) · run fast into a wall to run up it · Q grab',
  },
  {
    id: 'tidecaller', style: 'swimmer', name: 'Tidecaller', kind: 'The ocean sovereign',
    space: { can: false, how: 'The Tidecaller belongs to the sea: he cannot reach space.' },
    resource: { name: 'Hydration', color: 0x5fc8ff, how: 'Refills fast in water and slowly near it; dry land wears it down.' }, rescue: { range: 45, secs: 1.2, alt: 16, batch: 1, verb: 'pull them out', water: 2.5 }, grab: { range: 35, throw: 1.1 },
    blurb: 'Swims faster than any ship, breathes underwater, commands water: jets that douse fires and knock threats down, and waves that push hazards back. On land, enormous leaps.',
    move: 'leap', swimMul: 4, jump: 38, leapFwd: 40, scale: 1.05, cape: false,
    colors: { suit: 0x1f6b5c, accent: 0xe0a83a, cape: 0x1f6b5c, trim: 0xe0a83a },
    labels: { primary: 'Water jet', secondary: 'Wave', grab: 'Grab / throw', special: 'Surge' },
    beam: { color: 0x5fc8ff, range: 220, dps: 0.55, douse: true }, cone: 'spray',
    controls: 'Arrows move · Space leaps · in water you swim at boat-beating speed (Shift surges) · left mouse water jet (douses fires, knocks threats down) · right mouse wave (a rolling wall of water) · Q grab',
  },
  {
    id: 'weaver', style: 'crawler', name: 'Weaver', kind: 'The wall-crawling swinger',
    space: { can: false, how: 'There is nothing to swing from above the clouds: the Weaver cannot reach space.' },
    resource: { name: 'Web fluid', color: 0xe8e8f0, how: 'Your web shooters refill at a steady rate.' }, rescue: { range: 110, secs: 1.8, alt: 70, batch: 1, verb: 'lower them down on a web line' }, grab: { range: 90, throw: 1.3, line: true },
    blurb: 'Climbs any wall, swings between buildings on a line, and webs criminals and stolen cars in place without hurting anyone.',
    move: 'swing', jump: 14, scale: 0.95, cape: false, climb: true,
    colors: { suit: 0x23264a, accent: 0xd9d9e3, cape: 0x23264a, trim: 0xd9d9e3 },
    labels: { primary: 'Web shot', secondary: 'Web net', grab: 'Grab / throw', special: 'Swing' },
    beam: { color: 0xf2f2f2, range: 120, dps: 0.25, bind: true }, cone: 'web',
    controls: 'Walk into a wall to climb it · Space jumps · hold Shift in the air to swing from the nearest building · left mouse web shot (binds thieves, stolen cars and drones) · right mouse web net (wraps up everything where it lands) · Q grab',
  },
  {
    id: 'colossus', style: 'giant', name: 'Colossus', kind: 'The unstoppable giant',
    space: { can: false, how: 'Even the Colossus cannot leap out of Earth\'s gravity: his biggest bound tops out a few kilometres up.' },
    resource: { name: 'Rage', color: 0x8fe05a, how: 'Grows when you smash, land hard or get hit; fades when calm.' }, rescue: { range: 40, secs: 2.4, alt: 20, batch: 3, verb: 'carry several out on your shoulders' }, grab: { range: 22, throw: 1.8 },
    blurb: 'Twice human size and stronger than anyone. Leaps kilometres in a single bound, shakes the ground on landing, and smashes anything in the way.',
    move: 'leap', jump: 70, leapFwd: 140, superJump: 3, scale: 2.1, cape: false, strength: 3,
    colors: { suit: 0x3e6b2c, accent: 0x5b3e8c, cape: 0x3e6b2c, trim: 0x5b3e8c },
    labels: { primary: 'Smash', secondary: 'Thunderclap', grab: 'Grab / throw', special: 'Super leap' },
    beam: { color: 0x9bd37a, range: 16, dps: 6, short: true, smash: true }, cone: 'dust',
    controls: 'Arrows move · Space leaps (hold Shift as you jump for a kilometre-high bound) · left mouse smash (wrecks whatever is in front) · right mouse thunderclap (a 70 m shockwave: blows out fires, knocks everything flat) · Q lift almost anything',
  },
  {
    id: 'arcanist', style: 'mystic', name: 'Arcanist', kind: 'The sorcerer',
    space: { can: true, how: 'Open a portal to space from the Powers tab, or levitate up: above 15 km the thin air lets you rise fast.' },
    resource: { name: 'Mana', color: 0xb07aff, how: 'Flows back slowly, fast while you float still and meditate.' }, rescue: { range: 200, secs: 2.4, alt: 200, batch: 1, verb: 'send them through a portal' }, grab: { range: 50, throw: 1 },
    blurb: 'Levitates, casts arcane bolts, raises wards that stop hazards cold, and opens portals: aim and press Shift to step through up to two kilometres.',
    move: 'fly', flyMul: 0.25, flyCap: 60, scale: 1, cape: true,
    colors: { suit: 0x2a1f4f, accent: 0xd6a84a, cape: 0x8c1f2e, trim: 0xd6a84a },
    labels: { primary: 'Bolt', secondary: 'Ward', grab: 'Grab / throw', special: 'Portal' },
    beam: { color: 0xb07aff, range: 600, dps: 0.9 }, cone: 'magic',
    controls: 'F levitate/walk · Space up · C down · Shift opens a portal where you aim (up to 2 km) · left mouse homing bolt (shackles thieves) · right mouse ward dome for 10 s (no fire inside, threats pushed out, falling things float) · Q grab',
  },
  {
    id: 'blink', style: 'blinker', name: 'Blink', kind: 'The teleporter',
    space: { can: true, how: 'Blink up to orbit from the Powers tab (you need to have flown or looked up there: it costs a lot of stamina).' },
    resource: { name: 'Stamina', color: 0x29e0c8, how: 'Recovers quickly on your feet, slowly mid-air.' }, rescue: { range: 45, secs: 0.5, alt: 30, batch: 1, verb: 'blink them out' }, grab: { range: 18, throw: 1 },
    blurb: 'Vanishes and reappears wherever you look, up to 300 metres a jump, chained as fast as you like. Shift jumps 3 km. Right mouse snatches a person to safety.',
    move: 'blink', jump: 10, scale: 1, cape: false,
    colors: { suit: 0x1c1c22, accent: 0x29e0c8, cape: 0x1c1c22, trim: 0x29e0c8 },
    labels: { primary: 'Blink', secondary: 'Snatch', grab: 'Grab / throw', special: 'Long blink' },
    beam: { color: 0x29e0c8, range: 300 }, cone: 'magic',
    controls: 'Arrows move · left mouse blinks to where you aim (300 m); aim at a threat to blink-strike it · tap Shift to jump 3 km ahead, hold Shift to jump anywhere on Earth you have been (or find on the map) · right mouse snatches the nearest person in danger to safety, or, aimed at a drone or thief, jumps THEM away (a drone is dropped from 150 m, a thief lands in a cell) · Q grab',
  },
  {
    id: 'kinetic', style: 'psychic', name: 'Kinetic', kind: 'The telekinetic',
    space: { can: true, how: 'Lift yourself in a bubble of force: above 15 km, where the air thins, you rise and fly at full speed.' },
    resource: { name: 'Focus', color: 0x7ad0ff, how: 'Comes back fast when you hold still, slowly on the move.' }, rescue: { range: 180, secs: 2, alt: 180, batch: 1, verb: 'lift them out with your mind' }, grab: { range: 200, throw: 1.5, float: true },
    blurb: 'Moves things with the mind: lifts cars and rubble from 200 metres away, pushes with a wall of force, catches falling people and debris in mid-air, and levitates.',
    move: 'fly', flyMul: 0.5, flyCap: 140, scale: 1, cape: false, grabRange: 200,
    colors: { suit: 0x5b2a6e, accent: 0x7ad0ff, cape: 0x5b2a6e, trim: 0x7ad0ff },
    labels: { primary: 'Force push', secondary: 'Hold', grab: 'Lift', special: 'Boost' },
    beam: { color: 0x7ad0ff, range: 200, dps: 0.7, push: true }, cone: 'magic',
    controls: 'F levitate/walk · Space up · C down · left mouse force push (throws everything in front) · hold right mouse for a stasis bubble where you look (stops falling things, holds thieves) · Q lifts things up to 200 m away',
  },
  {
    id: 'pyre', style: 'flame', name: 'Pyre', kind: 'The living flame',
    space: { can: true, how: 'Burn upward like a rocket at top speed: past 1,000 km you are in space. Your flame feeds on sunlight out there.' },
    resource: { name: 'Heat', color: 0xff8a1f, how: 'Sunlight and absorbed fire feed you; water and rain put you out.' }, rescue: { range: 60, secs: 2.2, alt: 20, batch: 1, verb: 'guide them out through the flames' }, grab: { range: 40, throw: 1 },
    blurb: 'Bursts into flame and flies fast, throws fire, and can draw a blaze into itself to put it out (and recharge). Water and rain weaken it.',
    move: 'fly', flyMul: 0.7, scale: 1, cape: false, fireBody: true, hatesWater: true,
    colors: { suit: 0xd2531b, accent: 0xffd27a, cape: 0xd2531b, trim: 0xffd27a },
    labels: { primary: 'Fire blast', secondary: 'Absorb', grab: 'Grab / throw', special: 'Boost' },
    beam: { color: 0xff8a1f, range: 500, dps: 1.4, fire: true }, cone: 'fire',
    controls: 'F flame on/walk · Space up · C down · Shift boost · left mouse fireballs that burst · right mouse draws fires into you (puts them out, restores energy) · stay out of water',
  },
  {
    id: 'bastion', style: 'armored', name: 'Bastion', kind: 'The armoured engineer',
    space: { can: true, how: 'Seal the suit and fly straight up: its life support and thrusters carry you past 1,000 km into space.' },
    resource: { name: 'Battery', color: 0x6fd3ff, how: 'Recharges fast when you land and stand still (the suit docks), slowly from its solar skin in daylight.' }, rescue: { range: 60, secs: 1.2, alt: 30, batch: 2, verb: 'carry them out two at a time in the suit\'s arms' }, grab: { range: 50, throw: 1.3 },
    blurb: 'A built hero, not a born one: a flying suit of armour with a pulse cannon, homing micro-missiles, and the strength to lift trucks. Lands to recharge.',
    move: 'fly', flyMul: 0.85, scale: 1.08, cape: false, strength: 2,
    colors: { suit: 0x6e7680, accent: 0x2fb8ff, cape: 0x6e7680, trim: 0x2a2f36 },
    labels: { primary: 'Pulse cannon', secondary: 'Micro-missiles', grab: 'Grab / throw', special: 'Boost' },
    beam: { color: 0x6fd3ff, range: 700, dps: 1 }, cone: 'magic',
    controls: 'F fly/walk · Space up · C down · Shift boost · hold left mouse for pulse cannon (stuns thieves, knocks drones out) · right mouse fires homing micro-missiles at up to four targets · Q grab and throw · land and stand still to recharge',
  },
  {
    id: 'fulcrum', style: 'gravity', name: 'Fulcrum', kind: 'The gravity bender',
    space: { can: true, how: 'Switch gravity off for yourself and fall upward: above 15 km, where the air thins, you rise at full speed.' },
    resource: { name: 'Pull', color: 0xc08bff, how: 'Builds fastest standing on solid ground, slowly while hovering, hardly at all on the move.' }, rescue: { range: 150, secs: 1.6, alt: 120, batch: 2, verb: 'float them down in a pocket of low gravity' }, grab: { range: 120, throw: 1.6, float: true },
    blurb: 'Bends gravity: falls in any direction (that is how Fulcrum flies), drops crushing gravity wells, lifts whole areas off the ground, and slams down from the sky.',
    move: 'fly', flyMul: 0.6, flyCap: 200, scale: 1, cape: true,
    colors: { suit: 0x22182e, accent: 0xc08bff, cape: 0x3a2350, trim: 0x8a5cd6 },
    labels: { primary: 'Gravity well', secondary: 'Lift field', grab: 'Lift', special: 'Crush' },
    beam: { color: 0xc08bff, range: 160 }, cone: 'magic',
    controls: 'F fall-fly/walk · Space up · C down · left mouse drops a gravity well where you aim (pulls threats in, crushes drones, catches thieves) · hold right mouse for a lift field (everything inside floats up, falling people are caught) · Shift in the air crushes down with a shockwave · Q lifts from 120 m',
  },
  {
    id: 'rime', style: 'skater', name: 'Rime', kind: 'The ice skater',
    space: { can: false, how: 'Ice needs air and water to build on: the Rime cannot reach space.' },
    resource: { name: 'Chill', color: 0xbfefff, how: 'Comes back fast near water, in rain or snow and at night; heat and dry sun slow it down.' }, rescue: { range: 40, secs: 1.0, alt: 12, batch: 1, verb: 'slide them out on a ramp of ice' }, grab: { range: 30, throw: 1.1 },
    blurb: 'Skates on a track of ice it lays as it goes, over roads and straight across rivers and the sea. Throws ice shards that freeze threats in place and breathes frost that kills fires.',
    move: 'run', runSpeeds: [10, 30, 60, 100, 140], jump: 16, scale: 1, cape: false, iceTrail: true,
    colors: { suit: 0xe8f4fb, accent: 0x5fb7e6, cape: 0xe8f4fb, trim: 0x2a6f9a },
    labels: { primary: 'Ice shards', secondary: 'Frost wave', grab: 'Grab / throw', special: 'Ice ramp' },
    beam: { color: 0xbfefff, range: 160 }, cone: 'ice',
    controls: 'Arrows skate (speed tiers set the top speed; you skate across water on fresh ice) · Space jumps · hold Shift while moving to launch off an ice ramp and glide · left mouse ice shards (freeze thieves and drones in place) · right mouse frost wave (puts out fires, freezes everything in front) · Q grab',
  },
  {
    id: 'arclight', style: 'storm', name: 'Arclight', kind: 'The living storm',
    space: { can: false, how: 'Lightning needs air to travel through: the Arclight cannot reach space.' },
    resource: { name: 'Charge', color: 0x9fd8ff, how: 'Storms and rain charge you fast; a dense city hums with enough to top you up; open country, slowly.' }, rescue: { range: 50, secs: 0.9, alt: 20, batch: 1, verb: 'jolt the jammed doors open and get them out' }, grab: { range: 25, throw: 1.2 },
    blurb: 'Turns into lightning to dash hundreds of metres in an instant, throws chain lightning that jumps from target to target, and lets out an electromagnetic pulse that drops drones and kills stolen cars.',
    move: 'leap', jump: 30, leapFwd: 24, scale: 1, cape: false,
    colors: { suit: 0x1b2440, accent: 0x9fd8ff, cape: 0x1b2440, trim: 0xf2e46a },
    labels: { primary: 'Chain lightning', secondary: 'Pulse', grab: 'Grab / throw', special: 'Bolt dash' },
    beam: { color: 0x9fd8ff, range: 250 }, cone: 'magic',
    controls: 'Arrows move · Space leaps · Shift dashes as a bolt of lightning where you aim (up to 400 m) · left mouse chain lightning (jumps to three more targets; stuns thieves) · right mouse electromagnetic pulse (drones drop, stolen cars die) · Q grab',
  },
];
export const ARCHETYPE = Object.fromEntries(ARCHETYPES.map((a) => [a.id, a]));
export const DEFAULT_ARCHETYPE = 'paragon';

/** A saved character, cleaned: unknown archetype → Paragon; colours as 24-bit numbers; a name. */
export function ensureCharacter(c) {
  const a = ARCHETYPE[c?.archetype] || ARCHETYPE[DEFAULT_ARCHETYPE];
  const col = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : d);
  return {
    archetype: a.id, name: typeof c?.name === 'string' && c.name.trim() ? c.name.trim().slice(0, 24) : a.name,
    colors: { suit: col(c?.colors?.suit, a.colors.suit), accent: col(c?.colors?.accent, a.colors.accent), cape: col(c?.colors?.cape, a.colors.cape), trim: col(c?.colors?.trim, a.colors.trim) },
    cape: typeof c?.cape === 'boolean' ? c.cape : a.cape, created: !!c?.created,
    skin: col(c?.skin, 0xd8a47c), hair: col(c?.hair, 0x2b1d14), build: ['slim', 'athletic', 'heavy'].includes(c?.build) ? c.build : 'athletic', height: Number.isFinite(c?.height) ? Math.max(0.88, Math.min(1.12, c.height)) : 1,
  };
}

/** The on-screen touch pad for a hero type: [label, kind, code, class]. Fliers climb and dive; ground heroes jump. */
export function padFor(a) {
  const L = a.labels, P = ['bit', 1, 'pri'], S = ['bit', 4, 'sec'];
  const special = { velocity: ['Slow time', 'toggle'], tidecaller: ['Surge', 'toggle'], weaver: ['Swing', 'hold'], colossus: ['Super leap', 'hold'], blink: ['Long jump', 'hold'], arcanist: ['Portal', 'tap'], fulcrum: ['Crush', 'tap'], rime: ['Ice ramp', 'hold'], arclight: ['Bolt dash', 'tap'] }[a.id] || [L.special, 'toggle'];
  const fly = a.move === 'fly';
  return [
    fly ? ['Up', 'hold', 'Space', 'move'] : ['Jump', 'hold', 'Space', 'move'], [L.primary, ...P], [L.secondary, ...S],
    fly ? ['Down', 'hold', 'KeyC', 'move'] : [special[0], special[1], 'ShiftLeft', 'move'], [L.grab, 'tap', 'KeyQ'], ['Rescue', 'hold', 'KeyE'],
    ...(fly ? [[FLY_WORD[a.id] || 'Fly / walk', 'tap', 'KeyF', 'mode'], [special[0], special[1], 'ShiftLeft', 'mode']] : []), ['Brake', 'hold', 'KeyB', 'mode'],
  ];
}
const FLY_WORD = { arcanist: 'Levitate / walk', kinetic: 'Levitate / walk', pyre: 'Flame on / off', bastion: 'Thrusters on / off', fulcrum: 'Fall-fly / walk' };
/** Only the Paragon has x-ray and super-hearing. */
export const hasSenses = (a) => a.id === 'paragon';
/** What moving is called for each type, for the speed readout and the growth list. */
export const MOVE_WORD = { paragon: 'Flight', velocity: 'Running', tidecaller: 'Swimming', weaver: 'Swinging', colossus: 'Leaping', arcanist: 'Levitation', blink: 'Teleporting', kinetic: 'Levitation', pyre: 'Flame flight', bastion: 'Thruster flight', fulcrum: 'Gravity flight', rime: 'Skating', arclight: 'Leaping' };

/** Mission and alert text is written for the Paragon's powers; this names the chosen hero's instead. Pure. */
export function kitWords(text, a, touch = false) {
  if (!text || !a || a.id === 'paragon') return text;
  const L = a.labels, low = (s) => s.toLowerCase();
  const btn = (name, mouse) => (touch ? `${name} button` : `${mouse}: ${name}`);
  let t = String(text)
    .replace(/[Ff]reeze breath \(right mouse\)/g, `${low(L.secondary)} (${touch ? 'button' : '\u0001R'})`)
    .replace(/[Hh]eat vision \(left mouse\)/g, `${low(L.primary)} (${touch ? 'button' : '\u0001L'})`)
    .replace(/\(right mouse\)/g, `(${btn(L.secondary, 'right mouse')})`)
    .replace(/\(left mouse/g, `(${btn(L.primary, 'left mouse')}`)
    .replace(/Heat vision/g, L.primary).replace(/heat vision/g, low(L.primary))
    .replace(/Freeze breath/g, L.secondary).replace(/freeze breath/g, low(L.secondary)).replace(/\bwith heat\b/g, `with ${low(L.primary)}`).replace(/\u0001R/g, 'right mouse').replace(/\u0001L/g, 'left mouse');
  if (a.move !== 'fly') t = t.replace(/\bfly alongside/g, 'get alongside').replace(/\bflying into them/g, 'charging into them').replace(/\bfly into him/g, 'charge into him');
  return t;
}
