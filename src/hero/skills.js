// Skill trees: every hero type learns its own powers by using them. Three branches each (the first power, the
// second power, and how they move and save people), four skills per branch. A skill needs a skill point (earned
// with experience from deeds) and mastery of its branch (how often you have actually used that power).
//
// Effects are named numbers the game reads through skill(key): most multiply (×), keys ending in Add add (+).
//   p1, p1Range, p1Cd, p1Cost      the first power's strength, reach, cooldown, energy cost
//   p2, p2Range, p2Cd, p2Cost      the same for the second power (p2 also scales radius and duration)
//   move                           top speed of the hero's own way of moving (flight, running, swimming, leaping)
//   special                        the hero's own move (bullet time, swing, super leap, portal, long blink, boost)
//   rescueSecs, rescueRange, rescueBatchAdd, grabRange, throw, lift, energyAdd, regen

export const MASTERY = [0, 15, 50, 120]; // uses of a branch's power needed for each tier
export const xpForLevel = (lvl) => Math.round(80 + 45 * lvl + 6 * lvl * lvl);

const sk = (id, name, desc, fx) => ({ id, name, desc, fx });
export const TREES = {
  paragon: [
    { name: 'Heat vision', use: 'p1', skills: [sk('pa1', 'Focused gaze', 'Heat vision burns 25 % hotter.', { p1: 1.25 }), sk('pa2', 'Long sight', 'Heat vision reaches 50 % further.', { p1Range: 1.5 }), sk('pa3', 'Efficient burn', 'Heat vision costs 35 % less energy.', { p1Cost: 0.65 }), sk('pa4', 'Solar flare', 'Heat vision burns twice as hot.', { p1: 1.6 })] },
    { name: 'Freeze breath', use: 'p2', skills: [sk('pb1', 'Deep lungs', 'Freeze breath reaches 30 % further.', { p2: 1.3 }), sk('pb2', 'Frost', 'Freeze breath costs a third less.', { p2Cost: 0.66 }), sk('pb3', 'Arctic gale', 'Freeze breath reaches another 40 %.', { p2: 1.4 }), sk('pb4', 'Absolute zero', 'Freeze breath costs half as much.', { p2Cost: 0.5 })] },
    { name: 'Flight and strength', use: 'move', skills: [sk('pc1', 'Slipstream', 'Fly 15 % faster.', { move: 1.15 }), sk('pc2', 'Steel grip', 'Lift 50 % more.', { lift: 1.5, throw: 1.2 }), sk('pc3', 'Sky rescue', 'Carry people out 35 % faster.', { rescueSecs: 0.65 }), sk('pc4', 'Sun battery', 'Hold 40 more energy.', { energyAdd: 40 })] },
  ],
  velocity: [
    { name: 'Lightning punches', use: 'p1', skills: [sk('va1', 'Quick hands', 'Punch 30 % faster.', { p1Cd: 0.7 }), sk('va2', 'Long dash', 'Dash to targets 60 % further away.', { p1Range: 1.6 }), sk('va3', 'Heavy hands', 'Punches hit twice as hard.', { p1: 2 }), sk('va4', 'Infinite mass punch', 'Punches hit three times harder again.', { p1: 3, p1Cost: 0.6 })] },
    { name: 'Whirlwind', use: 'p2', skills: [sk('vb1', 'Wide circle', 'The vortex is 30 % wider.', { p2: 1.3 }), sk('vb2', 'Easy breathing', 'The whirlwind costs 40 % less.', { p2Cost: 0.6 }), sk('vb3', 'Cyclone', 'The vortex is 40 % wider again.', { p2: 1.4 }), sk('vb4', 'Eye of the storm', 'The whirlwind costs almost nothing.', { p2Cost: 0.3 })] },
    { name: 'Speed', use: 'move', skills: [sk('vc1', 'Long stride', 'Run 20 % faster at every speed.', { move: 1.2 }), sk('vc2', 'Thinking fast', 'Bullet time slows the world further.', { special: 1.6 }), sk('vc3', 'Evacuation', 'Clear people out in half the time.', { rescueSecs: 0.5, rescueBatchAdd: 1 }), sk('vc4', 'Past the barrier', 'Run another 35 % faster.', { move: 1.35 })] },
  ],
  tidecaller: [
    { name: 'Water jet', use: 'p1', skills: [sk('ta1', 'Pressure', 'The jet hits 40 % harder.', { p1: 1.4 }), sk('ta2', 'Fire hose', 'The jet reaches 50 % further.', { p1Range: 1.5 }), sk('ta3', 'Wellspring', 'The jet costs 40 % less.', { p1Cost: 0.6 }), sk('ta4', 'Riptide', 'The jet hits twice as hard.', { p1: 2 })] },
    { name: 'Wave', use: 'p2', skills: [sk('tb1', 'Swell', 'Waves are 30 % bigger.', { p2: 1.3 }), sk('tb2', 'Tide timing', 'Raise waves 40 % sooner.', { p2Cd: 0.6 }), sk('tb3', 'Breaker', 'Waves are 50 % bigger again.', { p2: 1.5 }), sk('tb4', 'Tsunami', 'Waves cost half as much.', { p2Cost: 0.5 })] },
    { name: 'Ocean', use: 'move', skills: [sk('tc1', 'Fins', 'Swim 25 % faster.', { move: 1.25 }), sk('tc2', 'Strong legs', 'Leap 30 % higher on land.', { jump: 1.3 }), sk('tc3', 'Lifeguard', 'Pull people from water and wreckage from twice as far.', { rescueRange: 2 }), sk('tc4', 'Deep reserves', 'Hold 40 more water.', { energyAdd: 40 })] },
  ],
  weaver: [
    { name: 'Web shot', use: 'p1', skills: [sk('wa1', 'Rapid spinner', 'Shoot webs 40 % faster.', { p1Cd: 0.6 }), sk('wa2', 'Long shot', 'Webs fly 50 % further.', { p1Range: 1.5 }), sk('wa3', 'Thick strands', 'Webbed drones stay stuck twice as long.', { p1: 2 }), sk('wa4', 'Fine nozzles', 'Web shots use half the fluid.', { p1Cost: 0.5 })] },
    { name: 'Web net', use: 'p2', skills: [sk('wb1', 'Wide weave', 'Nets open 30 % wider.', { p2: 1.3 }), sk('wb2', 'Quick knot', 'Throw nets 40 % sooner.', { p2Cd: 0.6 }), sk('wb3', 'Safety net', 'Nets open 40 % wider again.', { p2: 1.4 }), sk('wb4', 'Thrifty', 'Nets use half the fluid.', { p2Cost: 0.5 })] },
    { name: 'Swinging', use: 'move', skills: [sk('wc1', 'Long line', 'Swing lines reach 40 % further.', { special: 1.4 }), sk('wc2', 'Web pull', 'Pull objects in from 50 % further.', { grabRange: 1.5 }), sk('wc3', 'Web rescue', 'Lower people to safety on a line from twice as far.', { rescueRange: 2 }), sk('wc4', 'Momentum', 'Swing and run 25 % faster.', { move: 1.25, special: 1.2 })] },
  ],
  colossus: [
    { name: 'Smash', use: 'p1', skills: [sk('ca1', 'Heavy fists', 'Smashes hit 40 % harder.', { p1: 1.4 }), sk('ca2', 'Fury', 'Smash 35 % faster.', { p1Cd: 0.65 }), sk('ca3', 'Wrecking ball', 'Smashes reach 50 % further.', { p1Range: 1.5 }), sk('ca4', 'Unstoppable', 'Smashes hit twice as hard.', { p1: 2 })] },
    { name: 'Thunderclap', use: 'p2', skills: [sk('cb1', 'Big hands', 'The shockwave spreads 25 % further.', { p2: 1.25 }), sk('cb2', 'Short temper', 'Clap 40 % sooner.', { p2Cd: 0.6 }), sk('cb3', 'Sonic boom', 'The shockwave spreads 40 % further again.', { p2: 1.4 }), sk('cb4', 'Calm anger', 'Thunderclaps cost half the rage.', { p2Cost: 0.5 })] },
    { name: 'Leaping', use: 'move', skills: [sk('cc1', 'Spring legs', 'Leap 25 % higher and further.', { jump: 1.25 }), sk('cc2', 'Titan grip', 'Lift twice as much.', { lift: 2, throw: 1.4 }), sk('cc3', 'Shoulders', 'Carry three more people at once.', { rescueBatchAdd: 3 }), sk('cc4', 'Mountain bound', 'Super leaps go 60 % higher.', { special: 1.6 })] },
  ],
  arcanist: [
    { name: 'Arcane bolt', use: 'p1', skills: [sk('aa1', 'Sharper bolts', 'Bolts hit 40 % harder.', { p1: 1.4 }), sk('aa2', 'Quick casting', 'Cast 35 % faster.', { p1Cd: 0.65 }), sk('aa3', 'Seeker', 'Bolts lock on from 50 % further.', { p1Range: 1.5 }), sk('aa4', 'Barrage', 'Bolts cost half the mana.', { p1Cost: 0.5, p1: 1.3 })] },
    { name: 'Ward', use: 'p2', skills: [sk('ab1', 'Wider ward', 'Wards are 25 % wider and last longer.', { p2: 1.25 }), sk('ab2', 'Practised sigils', 'Raise wards 40 % sooner.', { p2Cd: 0.6 }), sk('ab3', 'Sanctum', 'Wards are 40 % wider again.', { p2: 1.4 }), sk('ab4', 'Effortless', 'Wards cost half the mana.', { p2Cost: 0.5 })] },
    { name: 'Portals', use: 'move', skills: [sk('ac1', 'Far gate', 'Portals open 50 % further away.', { special: 1.5 }), sk('ac2', 'Levitation', 'Float 30 % faster.', { move: 1.3 }), sk('ac3', 'Gateway rescue', 'Send people to safety through a portal from twice as far.', { rescueRange: 2, rescueSecs: 0.7 }), sk('ac4', 'Wellspring', 'Hold 50 more mana.', { energyAdd: 50 })] },
  ],
  blink: [
    { name: 'Blink', use: 'p1', skills: [sk('ba1', 'Further', 'Blink 40 % further.', { p1Range: 1.4 }), sk('ba2', 'Light step', 'Blinks cost half as much.', { p1Cost: 0.5 }), sk('ba3', 'Blink strike', 'Blink strikes hit twice as hard.', { p1: 2 }), sk('ba4', 'Horizon', 'Long blinks reach twice as far.', { special: 2 })] },
    { name: 'Snatch', use: 'p2', skills: [sk('bb1', 'Reach', 'Snatch people from 50 % further.', { p2: 1.5 }), sk('bb2', 'Gentle hands', 'Snatching costs less.', { p2Cost: 0.6 }), sk('bb3', 'Double snatch', 'Take two people at once.', { rescueBatchAdd: 1 }), sk('bb4', 'Anywhere', 'Snatch from twice as far again.', { p2: 2 })] },
    { name: 'Footwork', use: 'move', skills: [sk('bc1', 'Light feet', 'Move 20 % faster on foot.', { move: 1.2 }), sk('bc2', 'Catch breath', 'Recover stamina 40 % faster.', { regen: 1.4 }), sk('bc3', 'Hit and run', 'Rescues take a third of the time.', { rescueSecs: 0.33 }), sk('bc4', 'Endurance', 'Hold 40 more stamina.', { energyAdd: 40 })] },
  ],
  kinetic: [
    { name: 'Force push', use: 'p1', skills: [sk('ka1', 'Shove', 'Pushes are 40 % stronger.', { p1: 1.4 }), sk('ka2', 'Reach', 'Pushes reach 50 % further.', { p1Range: 1.5 }), sk('ka3', 'Quick mind', 'Push 40 % sooner.', { p1Cd: 0.6 }), sk('ka4', 'Shockwave', 'Pushes are twice as strong and cost less.', { p1: 2, p1Cost: 0.6 })] },
    { name: 'Stasis', use: 'p2', skills: [sk('kb1', 'Wider bubble', 'Stasis bubbles are 30 % wider.', { p2: 1.3 }), sk('kb2', 'Calm', 'Holding costs 40 % less focus.', { p2Cost: 0.6 }), sk('kb3', 'Field', 'Bubbles are 40 % wider again.', { p2: 1.4 }), sk('kb4', 'Stillness', 'Holding costs almost nothing.', { p2Cost: 0.3 })] },
    { name: 'Mind over matter', use: 'move', skills: [sk('kc1', 'Lift', 'Lift twice as much with your mind.', { lift: 2 }), sk('kc2', 'Hurl', 'Throw 50 % harder.', { throw: 1.5 }), sk('kc3', 'Float them out', 'Lift people to safety from 50 % further.', { rescueRange: 1.5, rescueSecs: 0.7 }), sk('kc4', 'Levitation', 'Float 40 % faster.', { move: 1.4 })] },
  ],
  pyre: [
    { name: 'Fireballs', use: 'p1', skills: [sk('fa1', 'Hotter', 'Fireballs hit 40 % harder.', { p1: 1.4 }), sk('fa2', 'Rapid fire', 'Throw fireballs 40 % faster.', { p1Cd: 0.6 }), sk('fa3', 'Inferno', 'Fireballs burst twice as wide.', { p1: 1.5, p1Range: 1.3 }), sk('fa4', 'Controlled burn', 'Fireballs cost half the heat.', { p1Cost: 0.5 })] },
    { name: 'Absorb', use: 'p2', skills: [sk('fb1', 'Draw', 'Absorb fires from 30 % further.', { p2: 1.3 }), sk('fb2', 'Feed', 'Absorbed fire gives 50 % more heat.', { regen: 1.5 }), sk('fb3', 'Firebreak', 'Absorb from 40 % further again.', { p2: 1.4 }), sk('fb4', 'Furnace', 'Hold 50 more heat.', { energyAdd: 50 })] },
    { name: 'Flame flight', use: 'move', skills: [sk('fc1', 'Afterburner', 'Fly 20 % faster.', { move: 1.2 }), sk('fc2', 'Steam shell', 'Water and rain drain half as much.', { special: 2 }), sk('fc3', 'Fire walker', 'Guide people out of fires 40 % faster.', { rescueSecs: 0.6 }), sk('fc4', 'Supernova', 'Fly 30 % faster again.', { move: 1.3 })] },
  ],
  bastion: [
    { name: 'Pulse cannon', use: 'p1', skills: [sk('ia1', 'Capacitors', 'Pulses hit 40 % harder.', { p1: 1.4 }), sk('ia2', 'Cooling fins', 'Fire 35 % faster.', { p1Cd: 0.65 }), sk('ia3', 'Focusing lens', 'Pulses reach 50 % further.', { p1Range: 1.5 }), sk('ia4', 'Overdrive', 'Pulses hit twice as hard for a third less power.', { p1: 1.45, p1Cost: 0.66 })] },
    { name: 'Micro-missiles', use: 'p2', skills: [sk('ib1', 'Bigger rack', 'One more missile per salvo, and they hit harder.', { p2: 1.25 }), sk('ib2', 'Fast reload', 'Fire salvos 40 % sooner.', { p2Cd: 0.6 }), sk('ib3', 'Smart warheads', 'Missiles hit 40 % harder again.', { p2: 1.4 }), sk('ib4', 'Efficient tubes', 'Salvos cost 40 % less.', { p2Cost: 0.6 })] },
    { name: 'Suit systems', use: 'move', skills: [sk('ic1', 'Thrust upgrade', 'Fly 20 % faster.', { move: 1.2 }), sk('ic2', 'Bigger battery', '40 more battery.', { energyAdd: 40 }), sk('ic3', 'Servo arms', 'Lift 50 % more and carry people out faster.', { lift: 1.5, rescueSecs: 0.7 }), sk('ic4', 'Fast dock', 'Recharge 50 % faster.', { regen: 1.5 })] },
  ],
  fulcrum: [
    { name: 'Gravity well', use: 'p1', skills: [sk('ga1', 'Deeper well', 'Wells pull from 25 % further and crush harder.', { p1: 1.25 }), sk('ga2', 'Quick collapse', 'Drop wells 40 % sooner.', { p1Cd: 0.6 }), sk('ga3', 'Long reach', 'Place wells 50 % further away.', { p1Range: 1.5 }), sk('ga4', 'Event horizon', 'Wells are 40 % stronger again.', { p1: 1.4 })] },
    { name: 'Lift field', use: 'p2', skills: [sk('gb1', 'Wide field', 'Lift fields are 30 % wider.', { p2: 1.3 }), sk('gb2', 'Light touch', 'Holding a field costs 40 % less.', { p2Cost: 0.6 }), sk('gb3', 'Zero-g zone', 'Fields are 40 % wider again.', { p2: 1.4 }), sk('gb4', 'Feather fall', 'Float people to safety two at a time more.', { rescueBatchAdd: 1 })] },
    { name: 'Gravity flight', use: 'move', skills: [sk('gc1', 'Free fall', 'Fall-fly 25 % faster.', { move: 1.25 }), sk('gc2', 'Crater', 'Crush landings spread 40 % wider.', { special: 1.4 }), sk('gc3', 'Mass lift', 'Lift twice as much.', { lift: 2, throw: 1.3 }), sk('gc4', 'Anchor', 'Pull builds back 50 % faster.', { regen: 1.5 })] },
  ],
  rime: [
    { name: 'Ice shards', use: 'p1', skills: [sk('ra1', 'Sharp ice', 'Shards hit 40 % harder and freeze longer.', { p1: 1.4 }), sk('ra2', 'Flurry', 'Throw shards 40 % faster.', { p1Cd: 0.6 }), sk('ra3', 'Long throw', 'Shards fly 50 % further.', { p1Range: 1.5 }), sk('ra4', 'Permafrost', 'Frozen things stay frozen twice as long.', { p1: 1.5 })] },
    { name: 'Frost wave', use: 'p2', skills: [sk('rb1', 'Cold breath', 'Frost waves reach 30 % further.', { p2: 1.3 }), sk('rb2', 'Quick chill', 'Breathe frost 40 % sooner.', { p2Cd: 0.6 }), sk('rb3', 'Blizzard', 'Frost waves reach 40 % further again.', { p2: 1.4 }), sk('rb4', 'Cool head', 'Frost waves cost 40 % less.', { p2Cost: 0.6 })] },
    { name: 'Skating', use: 'move', skills: [sk('rc1', 'Glide', 'Skate 20 % faster.', { move: 1.2 }), sk('rc2', 'Big air', 'Ice ramps throw you 40 % higher.', { special: 1.4 }), sk('rc3', 'Ice slide', 'Slide people out 40 % faster.', { rescueSecs: 0.6 }), sk('rc4', 'Deep cold', 'Chill comes back 50 % faster.', { regen: 1.5 })] },
  ],
  arclight: [
    { name: 'Chain lightning', use: 'p1', skills: [sk('la1', 'High voltage', 'Lightning hits 30 % harder and jumps further down the chain.', { p1: 1.3 }), sk('la2', 'Quick discharge', 'Throw lightning 35 % faster.', { p1Cd: 0.65 }), sk('la3', 'Long arc', 'Reach targets 50 % further away.', { p1Range: 1.5 }), sk('la4', 'Storm chain', 'Lightning hits 40 % harder again.', { p1: 1.4 })] },
    { name: 'Pulse', use: 'p2', skills: [sk('lb1', 'Wide pulse', 'Pulses spread 30 % further.', { p2: 1.3 }), sk('lb2', 'Recharge', 'Pulse again 40 % sooner.', { p2Cd: 0.6 }), sk('lb3', 'Blackout', 'Pulses spread 40 % further again.', { p2: 1.4 }), sk('lb4', 'Efficient', 'Pulses cost 40 % less.', { p2Cost: 0.6 })] },
    { name: 'Bolt dash', use: 'move', skills: [sk('lc1', 'Long bolt', 'Dash 40 % further.', { special: 1.4 }), sk('lc2', 'Cheap trip', 'Dashes cost 40 % less.', { p1Cost: 0.6 }), sk('lc3', 'Jump start', 'Get people out 40 % faster.', { rescueSecs: 0.6 }), sk('lc4', 'Lightning rod', 'Charge builds 50 % faster.', { regen: 1.5 })] },
  ],
};

/** Every hero's progress, stored in state.skills[archetype]. */
export class SkillBook {
  constructor(state) { this.state = state; state.skills ||= {}; }
  of(id) {
    const s = (this.state.skills[id] ||= { xp: 0, level: 1, points: 1, uses: [0, 0, 0], have: [] });
    s.uses ||= [0, 0, 0]; s.have ||= []; return s;
  }
  /** Experience: returns how many levels were gained (each gives a skill point). */
  gain(id, xp) {
    const s = this.of(id); s.xp += xp; let up = 0;
    while (s.xp >= xpForLevel(s.level)) { s.xp -= xpForLevel(s.level); s.level++; s.points++; up++; }
    return up;
  }
  use(id, branch, n = 1) { const s = this.of(id); s.uses[branch] = (s.uses[branch] || 0) + n; }
  /** Why a skill can't be learned yet, or null if it can. */
  blocked(id, skillId) {
    const s = this.of(id), T = TREES[id]; if (!T) return 'No tree';
    for (let b = 0; b < T.length; b++) {
      const k = T[b].skills.findIndex((x) => x.id === skillId); if (k < 0) continue;
      if (s.have.includes(skillId)) return 'Learned';
      if (k > 0 && !s.have.includes(T[b].skills[k - 1].id)) return `Learn ${T[b].skills[k - 1].name} first`;
      if ((s.uses[b] || 0) < MASTERY[k]) return `Use ${T[b].name.toLowerCase()} ${MASTERY[k] - Math.floor(s.uses[b] || 0)} more times`;
      if (s.points < 1) return 'Needs a skill point';
      return null;
    }
    return 'Unknown skill';
  }
  learn(id, skillId) { if (this.blocked(id, skillId)) return false; const s = this.of(id); s.points--; s.have.push(skillId); return true; }
  /** The combined effect of learned skills for a key: multiplied, or added for *Add keys. */
  effect(id, key) {
    const s = this.of(id), add = key.endsWith('Add'); let v = add ? 0 : 1;
    for (const br of TREES[id] || []) for (const k of br.skills) if (s.have.includes(k.id) && k.fx[key] != null) v = add ? v + k.fx[key] : v * k.fx[key];
    return v;
  }
}
