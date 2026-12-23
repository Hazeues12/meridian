// The original villains. Plain data, so new ones can be added without touching code.
// Each has a home city somewhere in the US, a power that threatens the city rather than the hero, and one way in.
export const VILLAINS = [
  {
    id: 'undertow', name: 'Undertow', power: 'Commands water and pressure', city: 'Miami, Florida', lat: 25.7743, lon: -80.1937, color: 0x2a9df4, hp: 2600, weak: 'freeze',
    tactic: 'Floods the streets around him faster than you can drain them. Freeze him (right mouse) to lock the water, then hit him with heat or fly into him.',
    taunt: 'The sea was here first.', defeat: 'Undertow goes down in a sheet of ice.',
  },
  {
    id: 'gridlock', name: 'Gridlock', power: 'Hijacks traffic, signals and machines', city: 'Atlanta, Georgia', lat: 33.749, lon: -84.388, color: 0xf2c14e, hp: 2000, weak: 'heat',
    tactic: 'Sets off pileups all over the area while hopping between rooftops. Find him (super-hearing helps) and bring him down with heat vision.',
    taunt: 'Every car in this city answers to me.', defeat: 'The traffic lights come back on. Gridlock is down.',
  },
  {
    id: 'lodestar', name: 'Lodestar', power: 'Bends gravity in a bubble around her', city: 'Chicago, Illinois', lat: 41.8781, lon: -87.6298, color: 0x9b5de5, hp: 3200, weak: 'heat',
    tactic: 'Tears buildings loose and drops them. Keep her busy: every few seconds she pulls another tower apart. Heat vision or a hard hit breaks her focus.',
    taunt: 'Down is just a suggestion.', defeat: 'Lodestar\'s field collapses and the rubble settles.',
  },
  {
    id: 'eclipse', name: 'Eclipse', power: 'Drains sunlight from everything near him', city: 'Seattle, Washington', lat: 47.6062, lon: -122.3321, color: 0x2b2440, hp: 2400, weak: 'impact',
    tactic: 'Inside his dark field your energy drains and heat vision fails. Throw cars at him (Q) or fly into him fast; your powers come back outside the field.',
    taunt: 'You are only as strong as your star.', defeat: 'The light comes back. Eclipse is out cold.',
  },
  {
    id: 'swarm', name: 'The Swarm', power: 'A machine swarm that builds itself from wreckage', city: 'Detroit, Michigan', lat: 42.3314, lon: -83.0458, color: 0x7a8a6a, hp: 3000, weak: 'heat',
    tactic: 'Its drones keep coming, and every building that falls nearby feeds it more. Destroy the core (the big one) with heat vision, and break as little as you can.',
    taunt: 'We are built from what you break.', defeat: 'The core burns out and the drones fall from the sky.',
  },
  {
    id: 'stormbringer', name: 'Stormbringer', power: 'Steers the weather', city: 'Oklahoma City, Oklahoma', lat: 35.4676, lon: -97.5164, color: 0x5ad1e6, hp: 2800, weak: 'heat',
    tactic: 'Calls a storm and drives lightning into buildings. Fly through the storm and hit him; freeze breath puts out the fires his lightning starts.',
    taunt: 'Sky, take them.', defeat: 'The clouds break. Stormbringer falls.',
  },
  {
    id: 'mire', name: 'Mire', power: 'A walking swamp that breeds crawling sludge', city: 'New Orleans, Louisiana', lat: 29.9511, lon: -90.0715, color: 0x5d7a3a, hp: 2400, weak: 'freeze',
    tactic: 'Sludge crawlers pour out of him and go for anyone on the street. Stop the crawlers before they reach people, and freeze Mire (right mouse) to make him brittle.',
    taunt: 'Everything sinks back into the mud.', defeat: 'Mire dries to a crust and cracks apart.', phase2: 'Mire splits: more crawlers, and he hides behind them.', phase3: 'Mire is boiling over: crawlers everywhere. He slows down to spill them: hit him then.',
  },
  {
    id: 'halcyon', name: 'Halcyon', power: 'A rogue AI that pulls satellites out of orbit', city: 'Houston, Texas', lat: 29.7604, lon: -95.3698, color: 0xd9e6f2, hp: 2600, weak: 'impact',
    tactic: 'Halcyon drags dead satellites down onto the city. Shoot each one down before it hits (watch the sky), and hit Halcyon hard: energy weapons barely scratch its shell.',
    taunt: 'Orbit is just a slower fall.', defeat: 'Halcyon goes dark. The satellites stop falling.', phase2: 'Halcyon calls its repair drones: break them to get through its shield.', phase3: 'Halcyon is pulling down everything it can reach. It has to stop to aim: that is your window.',
  },
  {
    id: 'basalt', name: 'Basalt', power: 'A giant of cooling lava', city: 'Portland, Oregon', lat: 45.5152, lon: -122.6784, color: 0x3a2a24, hp: 3600, weak: 'freeze',
    tactic: 'Basalt walks through the city from tower to tower, smashing each one. Get between him and the buildings, and freeze him: the thermal shock cracks his skin.',
    taunt: 'Your city is just stone that has not melted yet.', defeat: 'Basalt cools solid and crumbles into a hill of black rock.', phase2: 'Basalt\'s lava runs hotter: molten pieces break off and fight for him.', phase3: 'Basalt is cracking open. He stops to roar: strike the glowing cracks.',
  },
  {
    id: 'vesper', name: 'Vesper', power: 'A night sorcerer who opens doors to somewhere dark', city: 'Boston, Massachusetts', lat: 42.3601, lon: -71.0589, color: 0x3b1f5c, hp: 2200, weak: 'heat',
    tactic: 'Vesper hides behind three dark portals that keep spitting out shades. Close every portal first (hit each one until it fails); while one stands, nothing touches her.',
    taunt: 'Every shadow is a door, and I hold the keys.', defeat: 'The last door slams shut, with Vesper on this side of it.', phase2: 'Vesper opens new portals.', phase3: 'Vesper is losing her hold: she flickers in and out. Hit her when she is solid.',
  },
];
import { FINALE } from './plot.js';
export const VILLAIN = Object.fromEntries([...VILLAINS, FINALE].map((v) => [v.id, v])); // the last one belongs to the story: never on the random list
