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
    colors: { suit: 0xc4cad3, accent: 0xff5a1f, cape: 0xc4cad3, trim: 0xff5a1f },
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
    colors: { suit: 0x2f4a55, accent: 0xf0d9a0, cape: 0x2f4a55, trim: 0xf0d9a0 },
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
    colors: { suit: 0x7d4a2c, accent: 0xe0b866, cape: 0x7d4a2c, trim: 0xe0b866 },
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
  {
    id: 'kaida', style: 'ki', name: 'Kaida', kind: 'The spirit-energy fighter',
    space: { can: true, how: 'Wrap yourself in your aura and fly straight up: it holds air and warmth around you all the way into space.' },
    resource: { name: 'Spirit', color: 0xffd76a, how: 'Comes back fastest standing still on the ground and gathering yourself; slowly while hovering; hardly at all on the move.' }, rescue: { range: 70, secs: 1.0, alt: 40, batch: 1, verb: 'catch them in a cushion of spirit energy' }, grab: { range: 45, throw: 1.4 },
    blurb: 'Trained until her life energy became a weapon: she flies on her aura, fires rapid spirit shots, charges a wave that blasts through everything in a line, and instant-steps across a battle in a blink.',
    move: 'fly', flyMul: 0.9, scale: 1, cape: false, strength: 1.5,
    colors: { suit: 0xece7da, accent: 0xe8b23a, cape: 0xece7da, trim: 0x8c2f3a },
    labels: { primary: 'Spirit shots', secondary: 'Spirit wave', grab: 'Grab / throw', special: 'Instant step' },
    beam: { color: 0xffd76a, range: 600 }, cone: 'magic',
    controls: 'F fly/walk · Space up · C down · hold left mouse for rapid spirit shots · hold right mouse to charge a spirit wave, let go to fire it (the longer you charge, the bigger) · Shift instant-steps 60 m where you aim · stand still on the ground to gather spirit',
  },
  {
    id: 'wildform', style: 'beast', name: 'Wildform', kind: 'The shapeshifter',
    space: { can: false, how: 'Every animal it can become needs air: Wildform cannot reach space.' },
    resource: { name: 'Wild', color: 0x9ccf5a, how: 'Comes back fast in parks, woods and open country; slowly in the middle of a dense city.' }, rescue: { range: 40, secs: 1.1, alt: 20, batch: 1, verb: 'carry them out on its back' }, grab: { range: 20, throw: 1.2 },
    blurb: 'Becomes animals: a hawk to fly, a cheetah to run, a bear to smash. Each form has its own claws, speed and strength, and a roar that stops a crowd of thieves in their tracks.',
    move: 'run', runSpeeds: [8, 25, 45, 70, 95], jump: 12, scale: 1, cape: false,
    forms: {
      cheetah: { move: 'run', runSpeeds: [8, 25, 45, 70, 95], jump: 12, scale: 0.95, strength: 1 },
      hawk: { move: 'fly', flyMul: 0.45, flyCap: 120, scale: 0.75, strength: 0.6 },
      bear: { move: 'leap', jump: 18, leapFwd: 10, scale: 1.35, strength: 3 },
    },
    colors: { suit: 0x6b4a2b, accent: 0x9ccf5a, cape: 0x6b4a2b, trim: 0x2d2216 },
    labels: { primary: 'Claws', secondary: 'Roar', grab: 'Grab / throw', special: 'Change form' },
    beam: { color: 0x9ccf5a, range: 40 }, cone: 'magic',
    controls: 'Shift changes form: cheetah (runs at highway speed), hawk (flies), bear (leaps, lifts cars) · left mouse claws whatever is in front of you (the bear hits hardest) · right mouse roars: thieves nearby freeze in fear, drones are knocked back · Q grab',
  },
  {
    id: 'veil', style: 'phantom', name: 'Veil', kind: 'The phaser',
    space: { can: false, how: 'Phasing lets you pass through things, not live without air: Veil cannot reach space.' },
    resource: { name: 'Focus', color: 0xb9c7ff, how: 'Comes back while you are solid and still; phasing drains it.' }, rescue: { range: 45, secs: 1.0, alt: 20, batch: 1, verb: 'walk them out through the walls' }, grab: { range: 15, throw: 1 },
    blurb: 'Turns intangible at will: walks and floats straight through walls, floors and anything thrown at it, reaches inside machines to tear out what makes them work, and puts thieves to sleep with a touch.',
    move: 'leap', jump: 14, leapFwd: 8, scale: 1, cape: false,
    colors: { suit: 0x2b3350, accent: 0xb9c7ff, cape: 0x2b3350, trim: 0x8a9be0 },
    labels: { primary: 'Phase strike', secondary: 'Sleep touch', grab: 'Grab / throw', special: 'Phase' },
    beam: { color: 0xb9c7ff, range: 20 }, cone: 'magic',
    controls: 'Shift turns phasing on and off: while phased you pass through walls and floors and can float (Space up, C down) · left mouse phase strike: reaches inside a drone or car and wrecks it from within · right mouse sleep touch: thieves within reach fall asleep · Q grab',
  },
  {
    id: 'nightjar', style: 'vigilante', name: 'Nightjar', kind: 'The gadget detective',
    space: { can: false, how: 'No powers, just training and gadgets: Nightjar cannot reach space.' },
    resource: { name: 'Gadgets', color: 0xe0c060, how: 'Restocks from hidden caches: stand still on a rooftop to reload fast; slowly anywhere else.' }, rescue: { range: 35, secs: 1.3, alt: 30, batch: 1, verb: 'rappel them down on a line' }, grab: { range: 12, throw: 1 },
    blurb: 'No powers at all: years of training, a grapple line that zips you up to rooftops, a cape that glides, fists that end fights, and smoke bombs that leave a street of thieves cuffed in the haze.',
    move: 'leap', jump: 9, leapFwd: 10, scale: 1, cape: true, glide: true,
    colors: { suit: 0x3a4552, accent: 0xe08a3c, cape: 0x26362f, trim: 0x55616e },
    labels: { primary: 'Strike', secondary: 'Smoke bomb', grab: 'Grab / throw', special: 'Grapple' },
    beam: { color: 0xe0c060, range: 150 }, cone: 'smoke',
    controls: 'Arrows move · Space jumps; hold Space in the air to glide on the cape · Shift fires the grapple where you aim and zips you there (up to 150 m) · left mouse strikes (thieves go down and get cuffed) · right mouse smoke bomb: thieves inside are cuffed, drones lose sight of you · stand still on a roof to restock',
  },
  {
    id: 'verdant', style: 'sylvan', name: 'Verdant', kind: 'The green guardian',
    space: { can: false, how: 'Plants need air, water and soil: Verdant cannot reach space.' },
    resource: { name: 'Growth', color: 0x63c25a, how: 'Sunlight feeds it: fast in bright sun, slowly in shade and at night.' }, rescue: { range: 55, secs: 1.2, alt: 40, batch: 2, verb: 'lower them in a cradle of vines' }, grab: { range: 30, throw: 1.1 },
    blurb: 'Speaks to anything green: fires volleys of thorns that tangle thieves, bursts roots out of the street to hold cars and drones in place, and rides a living vine up the side of any building.',
    move: 'leap', jump: 16, leapFwd: 12, scale: 1, cape: false,
    colors: { suit: 0x2f6b34, accent: 0x9be06a, cape: 0x2f6b34, trim: 0x6b4a2b },
    labels: { primary: 'Thorn volley', secondary: 'Roots', grab: 'Grab / throw', special: 'Vine lift' },
    beam: { color: 0x9be06a, range: 120 }, cone: 'magic',
    controls: 'Arrows move · Space leaps · hold Shift to grow a vine under you that carries you up (let go to drift down on leaves) · left mouse thorn volley (thieves get tangled) · right mouse roots burst up where you aim and hold cars, thieves and drones · Q grab',
  },
  {
    id: 'umbra', style: 'shade', name: 'Umbra', kind: 'The shadow walker',
    space: { can: false, how: 'Shadows need something to fall on: Umbra cannot reach space.' },
    resource: { name: 'Shade', color: 0x7a5cff, how: 'Night is home: fast after dark, slow under the midday sun.' }, rescue: { range: 50, secs: 1.0, alt: 25, batch: 1, verb: 'pull them through the shadows to safety' }, grab: { range: 40, throw: 1.2 },
    blurb: 'Steps into one shadow and out of another hundreds of metres away, lashes out with tendrils of darkness that drag thieves in, and drops a dome of night that leaves drones and gunmen blind.',
    move: 'run', runSpeeds: [8, 20, 35, 55, 70], jump: 12, scale: 1, cape: true,
    colors: { suit: 0x16121f, accent: 0x7a5cff, cape: 0x0d0a14, trim: 0x3b2d66 },
    labels: { primary: 'Shadow tendrils', secondary: 'Darkness', grab: 'Grab / throw', special: 'Shadow step' },
    beam: { color: 0x7a5cff, range: 40 }, cone: 'magic',
    controls: 'Arrows move · Space jumps · Shift shadow-steps up to 250 m where you aim (twice the cost in daylight) · left mouse tendrils drag what you aim at in and hold thieves · right mouse drops a dome of darkness: everything inside is blinded · Q grab',
  },
  {
    id: 'echo', style: 'sonic', name: 'Echo', kind: 'The sound bender',
    space: { can: false, how: 'Sound needs air to travel: Echo cannot reach space.' },
    resource: { name: 'Resonance', color: 0x5fe0c8, how: 'Feeds on noise: fast in a loud, busy city; slowly in quiet country.' }, rescue: { range: 50, secs: 0.9, alt: 25, batch: 1, verb: 'hear exactly where they are and lift them out' }, grab: { range: 20, throw: 1.2 },
    blurb: 'Turns sound into force: a sonic blast that knocks drones out of the air and shatters glass, a boom that launches it over buildings, and echolocation that hears every trapped person for streets around.',
    move: 'leap', jump: 20, leapFwd: 14, scale: 1, cape: false,
    colors: { suit: 0x1b3a3a, accent: 0x5fe0c8, cape: 0x1b3a3a, trim: 0xe8f0ef },
    labels: { primary: 'Sonic blast', secondary: 'Echolocation', grab: 'Grab / throw', special: 'Boom jump' },
    beam: { color: 0x5fe0c8, range: 50 }, cone: 'magic',
    controls: 'Arrows move · Space leaps · Shift boom jump: a sonic boom throws you up and forward · left mouse sonic blast in a cone (knocks drones back, breaks glass) · right mouse echolocation: hear everyone trapped nearby, and rescue faster for a while · Q grab',
  },
  {
    id: 'minim', style: 'shrinker', name: 'Minim', kind: 'The size shifter',
    space: { can: false, how: 'Big or small, you still need to breathe: Minim cannot reach space.' },
    resource: { name: 'Particles', color: 0xff6a8a, how: 'The suit makes them slowly all the time, faster while you are small.' }, rescue: { range: 40, secs: 1.1, alt: 15, batch: 1, verb: 'grow and lift them clear' }, grab: { range: 25, throw: 1.3 },
    blurb: 'Shrinks to the size of a bee to slip through any gap, stings with tiny charged darts, and grows into a giant to stamp out a fight in a few strides.',
    move: 'leap', jump: 12, leapFwd: 10, scale: 1, cape: false,
    colors: { suit: 0x2b5a86, accent: 0xc8e04a, cape: 0x2b5a86, trim: 0x2a2a30 },
    labels: { primary: 'Sting', secondary: 'Grow', grab: 'Grab / throw', special: 'Shrink' },
    beam: { color: 0xff6a8a, range: 120 }, cone: 'magic',
    controls: 'Shift shrinks you to the size of a bee and back (small, you slip through gaps and your stings hit twice as hard) · left mouse sting darts (thieves are stunned) · hold right mouse to grow into a giant: every step shakes the ground, everything near your feet is knocked flat · Q grab',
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
    skin: col(c?.skin, 0xd8a47c), hair: col(c?.hair, 0x2b1d14), body: c?.body === 'b' ? 'b' : 'a', hairCut: ['hair', 'crop', 'long', 'spiky'].includes(c?.hairCut) ? c.hairCut : 'auto', build: ['slim', 'athletic', 'heavy'].includes(c?.build) ? c.build : 'athletic', height: Number.isFinite(c?.height) ? Math.max(0.88, Math.min(1.12, c.height)) : 1,
  };
}

/** The on-screen touch pad for a hero type: [label, kind, code, class]. Fliers climb and dive; ground heroes jump. */
export function padFor(a) {
  const L = a.labels, P = ['bit', 1, 'pri'], S = ['bit', 4, 'sec'];
  const special = { velocity: ['Slow time', 'toggle'], tidecaller: ['Surge', 'toggle'], weaver: ['Swing', 'hold'], colossus: ['Super leap', 'hold'], blink: ['Long jump', 'hold'], arcanist: ['Portal', 'tap'], fulcrum: ['Crush', 'tap'], rime: ['Ice ramp', 'hold'], arclight: ['Bolt dash', 'tap'], kaida: ['Instant step', 'tap'], wildform: ['Change form', 'tap'], veil: ['Phase', 'toggle'], nightjar: ['Grapple', 'tap'], verdant: ['Vine lift', 'hold'], umbra: ['Shadow step', 'tap'], echo: ['Boom jump', 'tap'], minim: ['Shrink', 'toggle'] }[a.id] || [L.special, 'toggle'];
  const fly = a.move === 'fly';
  return [
    fly ? ['Up', 'hold', 'Space', 'move'] : ['Jump', 'hold', 'Space', 'move'], [L.primary, ...P], [L.secondary, ...S],
    fly ? ['Down', 'hold', 'KeyC', 'move'] : [special[0], special[1], 'ShiftLeft', 'move'], [L.grab, 'tap', 'KeyQ'], ['Rescue', 'hold', 'KeyE'],
    ...(fly ? [[FLY_WORD[a.id] || 'Fly / walk', 'tap', 'KeyF', 'mode'], [special[0], special[1], 'ShiftLeft', 'mode']] : []), ['Brake', 'hold', 'KeyB', 'mode'],
  ];
}
const FLY_WORD = { arcanist: 'Levitate / walk', kinetic: 'Levitate / walk', pyre: 'Flame on / off', bastion: 'Thrusters on / off', fulcrum: 'Fall-fly / walk', kaida: 'Aura flight / walk' };
/** Only the Paragon has x-ray and super-hearing. */
export const hasSenses = (a) => a.id === 'paragon';
/** What moving is called for each type, for the speed readout and the growth list. */
export const MOVE_WORD = { paragon: 'Flight', velocity: 'Running', tidecaller: 'Swimming', weaver: 'Swinging', colossus: 'Leaping', arcanist: 'Levitation', blink: 'Teleporting', kinetic: 'Levitation', pyre: 'Flame flight', bastion: 'Thruster flight', fulcrum: 'Gravity flight', rime: 'Skating', arclight: 'Leaping', kaida: 'Aura flight', wildform: 'Animal forms', veil: 'Phasing', nightjar: 'Grapple and glide', verdant: 'Vines', umbra: 'Shadows', echo: 'Sonic leaps', minim: 'Size shifting' };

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
