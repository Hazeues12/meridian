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
  kaida: [
    { name: 'Spirit shots', use: 'p1', skills: [sk('kia1', 'Focused shots', 'Shots hit 40 % harder.', { p1: 1.4 }), sk('kia2', 'Rapid fire', 'Fire 35 % faster.', { p1Cd: 0.65 }), sk('kia3', 'Long reach', 'Shots fly 50 % further.', { p1Range: 1.5 }), sk('kia4', 'Overflow', 'Shots hit 40 % harder for a third less spirit.', { p1: 1.4, p1Cost: 0.66 })] },
    { name: 'Spirit wave', use: 'p2', skills: [sk('kib1', 'Deep breath', 'Waves hit 30 % harder.', { p2: 1.3 }), sk('kib2', 'Long wave', 'Waves reach 50 % further.', { p2Range: 1.5 }), sk('kib3', 'Full power', 'Waves hit 40 % harder again.', { p2: 1.4 }), sk('kib4', 'Calm mind', 'Waves cost 40 % less.', { p2Cost: 0.6 })] },
    { name: 'Aura flight', use: 'move', skills: [sk('kic1', 'Swift aura', 'Fly 20 % faster.', { move: 1.2 }), sk('kic2', 'Far step', 'Instant steps go 50 % further.', { special: 1.5 }), sk('kic3', 'Deep reserves', '40 more spirit.', { energyAdd: 40 }), sk('kic4', 'Meditation', 'Spirit comes back 50 % faster.', { regen: 1.5 })] },
  ],
  wildform: [
    { name: 'Claws', use: 'p1', skills: [sk('wfa1', 'Sharp claws', 'Claws hit 40 % harder.', { p1: 1.4 }), sk('wfa2', 'Quick paws', 'Strike 35 % faster.', { p1Cd: 0.65 }), sk('wfa3', 'Long reach', 'Reach 50 % further.', { p1Range: 1.5 }), sk('wfa4', 'Apex', 'Claws hit 40 % harder again.', { p1: 1.4 })] },
    { name: 'Roar', use: 'p2', skills: [sk('wfb1', 'Loud roar', 'Roars reach 30 % further.', { p2: 1.3 }), sk('wfb2', 'Short breath', 'Roar 40 % sooner.', { p2Cd: 0.6 }), sk('wfb3', 'Terror', 'Roars reach 40 % further again.', { p2: 1.4 }), sk('wfb4', 'Easy roar', 'Roars cost 40 % less.', { p2Cost: 0.6 })] },
    { name: 'Animal forms', use: 'move', skills: [sk('wfc1', 'Fleet', 'Every form moves 20 % faster.', { move: 1.2 }), sk('wfc2', 'Strong back', 'Carry people out 40 % faster.', { rescueSecs: 0.6 }), sk('wfc3', 'Bigger bear', 'Lift 50 % more.', { lift: 1.5, throw: 1.3 }), sk('wfc4', 'Wild heart', 'Wild comes back 50 % faster.', { regen: 1.5 })] },
  ],
  veil: [
    { name: 'Phase strike', use: 'p1', skills: [sk('vea1', 'Deep reach', 'Phase strikes hit 40 % harder.', { p1: 1.4 }), sk('vea2', 'Quick hands', 'Strike 40 % faster.', { p1Cd: 0.6 }), sk('vea3', 'Long arm', 'Reach 50 % further.', { p1Range: 1.5 }), sk('vea4', 'Unmake', 'Phase strikes hit 40 % harder again.', { p1: 1.4 })] },
    { name: 'Sleep touch', use: 'p2', skills: [sk('veb1', 'Wide touch', 'Sleep reaches 30 % further.', { p2: 1.3 }), sk('veb2', 'Soft hands', 'Touch again 40 % sooner.', { p2Cd: 0.6 }), sk('veb3', 'Lullaby', 'Sleep reaches 40 % further again.', { p2: 1.4 }), sk('veb4', 'Gentle', 'Sleep costs 40 % less.', { p2Cost: 0.6 })] },
    { name: 'Phasing', use: 'move', skills: [sk('vec1', 'Drift', 'Float 25 % faster while phased.', { move: 1.25 }), sk('vec2', 'Through walls', 'Walk people out 40 % faster.', { rescueSecs: 0.6 }), sk('vec3', 'Still mind', '40 more focus.', { energyAdd: 40 }), sk('vec4', 'Centered', 'Focus comes back 50 % faster.', { regen: 1.5 })] },
  ],
  nightjar: [
    { name: 'Strike', use: 'p1', skills: [sk('nja1', 'Training', 'Strikes hit 40 % harder.', { p1: 1.4 }), sk('nja2', 'Speed drills', 'Strike 35 % faster.', { p1Cd: 0.65 }), sk('nja3', 'Weighted gloves', 'Strikes hit 30 % harder again.', { p1: 1.3 }), sk('nja4', 'Finisher', 'Strikes hit 40 % harder again.', { p1: 1.4 })] },
    { name: 'Smoke bomb', use: 'p2', skills: [sk('njb1', 'Big cloud', 'Smoke spreads 30 % wider.', { p2: 1.3 }), sk('njb2', 'Quick draw', 'Throw again 40 % sooner.', { p2Cd: 0.6 }), sk('njb3', 'Thick smoke', 'Smoke spreads 40 % wider again.', { p2: 1.4 }), sk('njb4', 'Spare pouches', 'Smoke bombs cost 40 % less.', { p2Cost: 0.6 })] },
    { name: 'Grapple and glide', use: 'move', skills: [sk('njc1', 'Long line', 'The grapple reaches 50 % further.', { special: 1.5 }), sk('njc2', 'Rappel', 'Get people down 40 % faster.', { rescueSecs: 0.6 }), sk('njc3', 'Fit', 'Move 20 % faster.', { move: 1.2 }), sk('njc4', 'Restock', 'Gadgets restock 50 % faster.', { regen: 1.5 })] },
  ],
  verdant: [
    { name: 'Thorn volley', use: 'p1', skills: [sk('vda1', 'Sharp thorns', 'Thorns hit 40 % harder.', { p1: 1.4 }), sk('vda2', 'Quick growth', 'Fire 35 % faster.', { p1Cd: 0.65 }), sk('vda3', 'Long throw', 'Thorns fly 50 % further.', { p1Range: 1.5 }), sk('vda4', 'Briar', 'Thorns hit 40 % harder again.', { p1: 1.4 })] },
    { name: 'Roots', use: 'p2', skills: [sk('vdb1', 'Deep roots', 'Roots spread 30 % wider.', { p2: 1.3 }), sk('vdb2', 'Fast roots', 'Roots grow 40 % sooner.', { p2Cd: 0.6 }), sk('vdb3', 'Old forest', 'Roots spread 40 % wider again.', { p2: 1.4 }), sk('vdb4', 'Seedling', 'Roots cost 40 % less.', { p2Cost: 0.6 })] },
    { name: 'Vines', use: 'move', skills: [sk('vdc1', 'Tall vine', 'Vines carry you 50 % higher.', { special: 1.5 }), sk('vdc2', 'Vine cradle', 'Lower people 40 % faster, two more at a time.', { rescueSecs: 0.6 }), sk('vdc3', 'Spring step', 'Leap 30 % higher.', { jump: 1.3 }), sk('vdc4', 'Photosynthesis', 'Growth comes back 50 % faster.', { regen: 1.5 })] },
  ],
  umbra: [
    { name: 'Shadow tendrils', use: 'p1', skills: [sk('uma1', 'Grasping dark', 'Tendrils hit 40 % harder.', { p1: 1.4 }), sk('uma2', 'Quick shadow', 'Lash out 40 % faster.', { p1Cd: 0.6 }), sk('uma3', 'Long shadow', 'Tendrils reach 50 % further.', { p1Range: 1.5 }), sk('uma4', 'Abyss', 'Tendrils hit 40 % harder again.', { p1: 1.4 })] },
    { name: 'Darkness', use: 'p2', skills: [sk('umb1', 'Deep night', 'Domes are 30 % wider.', { p2: 1.3 }), sk('umb2', 'Dusk', 'Drop darkness 40 % sooner.', { p2Cd: 0.6 }), sk('umb3', 'Eclipse', 'Domes are 40 % wider again.', { p2: 1.4 }), sk('umb4', 'Cheap dark', 'Darkness costs 40 % less.', { p2Cost: 0.6 })] },
    { name: 'Shadows', use: 'move', skills: [sk('umc1', 'Long step', 'Shadow steps go 50 % further.', { special: 1.5 }), sk('umc2', 'Light step', 'Shadow steps cost 40 % less.', { p1Cost: 0.6 }), sk('umc3', 'Quick feet', 'Run 20 % faster.', { move: 1.2 }), sk('umc4', 'Nocturne', 'Shade comes back 50 % faster.', { regen: 1.5 })] },
  ],
  echo: [
    { name: 'Sonic blast', use: 'p1', skills: [sk('eca1', 'Loud', 'Blasts hit 40 % harder.', { p1: 1.4 }), sk('eca2', 'Rapid pulse', 'Blast 35 % faster.', { p1Cd: 0.65 }), sk('eca3', 'Long range', 'Blasts reach 50 % further.', { p1Range: 1.5 }), sk('eca4', 'Shatter', 'Blasts hit 40 % harder again.', { p1: 1.4 })] },
    { name: 'Echolocation', use: 'p2', skills: [sk('ecb1', 'Keen ears', 'Hear 30 % further.', { p2: 1.3 }), sk('ecb2', 'Quick ping', 'Ping 40 % sooner.', { p2Cd: 0.6 }), sk('ecb3', 'Perfect pitch', 'Hear 40 % further again.', { p2: 1.4 }), sk('ecb4', 'Easy listening', 'Pings cost 40 % less.', { p2Cost: 0.6 })] },
    { name: 'Sonic leaps', use: 'move', skills: [sk('ecc1', 'Big boom', 'Boom jumps go 40 % higher.', { special: 1.4 }), sk('ecc2', 'Spring', 'Leap 30 % higher.', { jump: 1.3 }), sk('ecc3', 'Steady hands', 'Lift people out 40 % faster.', { rescueSecs: 0.6 }), sk('ecc4', 'Feedback', 'Resonance builds 50 % faster.', { regen: 1.5 })] },
  ],
  minim: [
    { name: 'Sting', use: 'p1', skills: [sk('mna1', 'Hot wire', 'Stings hit 40 % harder.', { p1: 1.4 }), sk('mna2', 'Rapid sting', 'Sting 35 % faster.', { p1Cd: 0.65 }), sk('mna3', 'Long dart', 'Darts fly 50 % further.', { p1Range: 1.5 }), sk('mna4', 'Overcharge', 'Stings hit 40 % harder again.', { p1: 1.4 })] },
    { name: 'Grow', use: 'p2', skills: [sk('mnb1', 'Taller', 'Grow 25 % bigger; stomps reach further and hit harder.', { p2: 1.25 }), sk('mnb2', 'Efficient', 'Staying giant costs 40 % less.', { p2Cost: 0.6 }), sk('mnb3', 'Colossal', 'Grow 25 % bigger again.', { p2: 1.25 }), sk('mnb4', 'Gentle giant', 'Lift people out 40 % faster.', { rescueSecs: 0.6 })] },
    { name: 'Size shifting', use: 'move', skills: [sk('mnc1', 'Spring', 'Leap 30 % higher.', { jump: 1.3 }), sk('mnc2', 'Quick feet', 'Move 20 % faster.', { move: 1.2 }), sk('mnc3', 'Bigger tank', '40 more particles.', { energyAdd: 40 }), sk('mnc4', 'Reactor', 'Particles build 50 % faster.', { regen: 1.5 })] },
  ],
};

/** Every hero's progress, stored in state.skills[archetype]. */
// The long road: from level 6 every hero chooses who they are becoming. One path at a time, four steps each, and it can be changed
// (the points come back). [guardian: saving people, vanguard: raw power, pathfinder: movement and the hero's own special move]
export const PATH_LEVELS = [6, 9, 13, 18];
const TITLES = {
  paragon: ['Shepherd', 'Sunforged', 'Skylord'], velocity: ['First Responder', 'Thunderfist', 'Horizon Runner'], tidecaller: ['Lifeguard', 'Maelstrom', 'Deep Wanderer'], weaver: ['Safety Net', 'Silk Hunter', 'High Line'], colossus: ['Living Shield', 'Quake', 'Mountain Leaper'], arcanist: ['Warden of Doors', 'Spellstorm', 'Far Walker'],
  blink: ['Vanishing Act', 'Nowhere Strike', 'World Jumper'], kinetic: ['Steady Hand', 'Mindbreaker', 'Weightless'], pyre: ['Fire Warden', 'Wildfire', 'Comet'], bastion: ['Rescue Frame', 'Siege Frame', 'Jet Frame'], fulcrum: ['Soft Landing', 'Event Horizon', 'Free Fall'], rime: ['Ice Bridge', 'Whiteout', 'Glacier Skater'],
  arclight: ['Defibrillator', 'Overload', 'Live Wire'], kaida: ['Kind Spirit', 'Limit Breaker', 'Instant Step'], wildform: ['Pack Leader', 'Apex', 'Migrant'], veil: ['Unseen Friend', 'Cold Touch', 'Through Walls'], nightjar: ['City Watch', 'Long Night', 'Rooftop Runner'],
  verdant: ['Shelter Tree', 'Thornheart', 'Rootwalker'], umbra: ['Quiet Dark', 'Eclipse', 'Shadow Road'], echo: ['Many Hands', 'Chorus', 'Everywhere'], minim: ['Small Mercies', 'Bullet Ant', 'Between Atoms'],
};
const WHAT = [['Guardian', [['Calm voice', 'Carry people out 25 % faster.', { rescueSecs: 0.75 }], ['Open arms', 'Carry one more person, from a little further away.', { rescueBatchAdd: 1, rescueRange: 1.25 }], ['Second wind', 'Recover 30 % faster.', { regen: 1.3 }], ['Nobody left behind', 'Rescues take 40 % less time again, and 30 more energy.', { rescueSecs: 0.6, energyAdd: 30 }]]],
  ['Vanguard', [['Heavier hand', 'The first power is 25 % stronger.', { p1: 1.25 }], ['Both barrels', 'The second power is 25 % stronger.', { p2: 1.25 }], ['Relentless', 'Both powers come back 20 % sooner.', { p1Cd: 0.8, p2Cd: 0.8 }], ['Unleashed', 'Both powers are a third stronger, and the first costs less.', { p1: 1.35, p2: 1.35, p1Cost: 0.75 }]]],
  ['Pathfinder', [['Long stride', 'Move 15 % faster.', { move: 1.15 }], ['Signature move', 'Your special move is 30 % stronger.', { special: 1.3 }], ['Second nature', 'Recover 25 % faster and lift 30 % more.', { regen: 1.25, lift: 1.3 }], ['No horizon', 'Move 20 % faster again, and a stronger special move.', { move: 1.2, special: 1.3 }]]]];
/** The three paths of a hero type: [{ id, title, role, steps: [{ id, name, desc, fx }] }] */
export const pathsOf = (id) => WHAT.map(([role, steps], k) => ({ id: `${id}:${k}`, title: TITLES[id]?.[k] ?? `${role} of the ${id}`, role, steps: steps.map(([name, desc, fx], i) => ({ id: `${id}:${k}:${i}`, name, desc, fx })) }));

export class SkillBook {
  /** Why the next step of a path can't be taken yet, or null. */
  pathBlocked(id, k) {
    const s = this.of(id), at = s.path ?? { k: null, step: 0 }; if (at.k !== null && at.k !== k) return 'You are on another path'; if (at.step >= PATH_LEVELS.length) return 'Path complete';
    if (s.level < PATH_LEVELS[at.step]) return `Reach level ${PATH_LEVELS[at.step]}`; if (s.have.length < 3) return 'Learn three skills first'; return s.points < 1 ? 'Needs a skill point' : null;
  }
  walk(id, k) { if (this.pathBlocked(id, k)) return false; const s = this.of(id); s.path ??= { k: null, step: 0 }; s.path.k = k; s.path.step++; s.points--; return true; }
  /** Leave the path: every point spent on it comes back. */
  leavePath(id) { const s = this.of(id); if (!s.path?.step) return false; s.points += s.path.step; s.path = { k: null, step: 0 }; return true; }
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
    if (s.path?.step && s.path.k !== null) for (const k of WHAT[s.path.k][1].slice(0, s.path.step)) if (k[2][key] != null) v = add ? v + k[2][key] : v * k[2][key];
    return v;
  }
}
