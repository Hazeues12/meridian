// The six original villains. Plain data, so new ones can be added without touching code.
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
];
export const VILLAIN = Object.fromEntries(VILLAINS.map((v) => [v.id, v]));
