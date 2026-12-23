// The main story: "The Meridian Line". Ten chapters across the real world, with people invented for the game. The places are real public ones;
// what happens there, and the drowned village, are not. Plain data: sim/plot.js plays it.
const S = (who, text) => ({ who, text });
export const WHO = { rosa: 'Rosa Vance', theo: 'Theo Park', june: 'Aunt June', aria: 'Aria Cole', edda: 'The Surveyor', ivar: 'Ívar Dal', nadia: 'Dr. Nadia Fahmy', inspector: 'Lucía Paredes' };
export const FINALE = { id: 'surveyor', name: 'The Surveyor', power: 'Holds things exactly where they are', city: 'Greenwich, London', lat: 51.4769, lon: -0.0005, color: 0xd8b45a, hp: 4200, weak: 'impact', story: true, guarded: true,
  tactic: 'While her marker stones stand, nothing can touch her. Break all three, then hit her hard: throw things or fly into her. When she holds the air still you will stop dead, so keep your distance and come in from a new side.',
  taunt: 'Hold still.', defeat: 'The last stone splits. The Surveyor sits down on the wet grass and lets go.', phase2: 'She plants three more stones.', phase3: 'Her hands are shaking. She has to stop to hold the line: hit her then.' };
/**
 * kind: go (reach the place) · find (n marks around it) · event (stop an emergency there) · race (reach the place in time) · beat (n villains beaten in all)
 * · choice (answered on the phone) · boss. say: what is said once it is done.
 */
export const CHAPTERS = [
  { id: 'mark', title: 'A Mark on the Map', steps: [
    { kind: 'go', place: 'The Battery, New York', lat: 40.7033, lon: -74.017, text: 'Meet Rosa Vance at The Battery', say: [S('rosa', 'You came. I am not here about you. Look at the ground.'), S('rosa', 'Brass survey marks. Eleven cities, all set in one night. Nobody ordered them. Find me three.')] },
    { kind: 'find', n: 3, r: 260, place: 'The Battery, New York', lat: 40.7056, lon: -74.0128, thing: 'survey marks', text: 'Find the survey marks', say: [S('rosa', 'Same stamp on every one: a line, and a small zero. Whoever this is, they are measuring something.')] } ] },
  { id: 'fixed', title: 'Fixed Points', steps: [
    { kind: 'go', place: 'the equator monument north of Quito', lat: -0.0022, lon: -78.4558, text: 'Fly to the equator monument in Ecuador', say: [S('inspector', 'My instruments stopped on Tuesday. Not broken: the ground here has stopped moving. Ground always moves.')] },
    { kind: 'find', n: 3, r: 380, place: 'the equator monument', lat: -0.0022, lon: -78.4558, thing: 'marker stones', text: 'Pull out the marker stones', say: [S('inspector', 'The needles are moving again. And now we get all the tremors it was holding back. Go!')] },
    { kind: 'event', type: 'collapse', place: 'Quito', lat: -0.1807, lon: -78.4678, text: 'The ground is catching up: help in Quito', say: [S('rosa', 'So a stone holds everything still, and when it goes, it all comes at once. Who builds a thing like that?')] } ] },
  { id: 'paid', title: 'Paid in Stone', steps: [
    { kind: 'beat', n: 2, text: 'Beat two villains and learn where their power comes from', say: [S('aria', 'Both of them carried a splinter of that stone. Somebody is handing out power and watching what it does.'), S('rosa', 'They are not a gang. They are a field test.')] } ] },
  { id: 'drowned', title: 'The Village That Is Not There', steps: [
    { kind: 'go', place: 'the harbour in Reykjavík', lat: 64.1504, lon: -21.9327, text: 'Find Ívar Dal at the harbour in Reykjavík', say: [S('ivar', 'The stamp? That is Edda\'s. She made the best maps in the north. She drew my village the week before the sea took it.'), S('ivar', 'They told her to correct the map. Take the houses off. She said: no. I will correct the sea.')] },
    { kind: 'find', n: 3, r: 300, place: 'the harbour in Reykjavík', lat: 64.1468, lon: -21.9335, thing: 'pages of her notebook', text: 'Find the pages of her notebook', say: [S('edda', 'A map is a promise that a place will still be there. I am tired of broken promises.')] } ] },
  { id: 'still', title: 'A Quiet Day in Cairo', steps: [
    { kind: 'go', place: 'the Cairo Tower', lat: 30.0459, lon: 31.2243, text: 'Meet Dr. Nadia Fahmy at the Cairo Tower', say: [S('nadia', 'Nothing has gone wrong in this city for nine days. No crash, no fire, no birth. I am a doctor. That last one frightens me.')] },
    { kind: 'event', type: 'villain', place: 'Cairo', lat: 30.0459, lon: 31.2243, text: 'Stop the machine guarding the stone', say: [S('nadia', 'My ward just rang. It is a girl. Seven more on the way.'), S('edda', 'You think I am cruel. Count the ones who did not die this week.')] } ] },
  { id: 'noon', title: 'Noon Everywhere', steps: [
    { kind: 'go', place: 'Merlion Park, Singapore', lat: 1.2868, lon: 103.8545, text: 'Reach the stone in Singapore', say: [S('edda', 'Two stones, two harbours. When both are lit the southern sea stands still. You cannot be in both.')] },
    { kind: 'race', time: 720, place: 'Circular Quay, Sydney', lat: -33.8612, lon: 151.211, text: 'Reach Circular Quay in Sydney before the stone lights', say: [S('theo', 'You just did Singapore to Sydney in, like, a coffee. I timed it. For science.')] } ] },
  { id: 'sentinel', title: 'Sentinel', steps: [
    { kind: 'go', place: 'Shiba Park, Tokyo', lat: 35.6546, lon: 139.748, text: 'Aria wants to talk. Shiba Park, Tokyo', say: [S('aria', 'I set the stones. Eleven cities, one night. I told myself nobody else would drown while I was too slow.'), S('aria', 'She needs someone strong at the zero, to stand there and hold it. Forever. I was going to be that. Now she wants you.')] },
    { kind: 'choice', title: 'Aria set the stones', text: 'Aria worked for the Surveyor because she was tired of arriving too late. She is asking what happens now.', options: [{ id: 'forgive', label: 'Tell her you have been too late as well' }, { id: 'refuse', label: 'Tell her to go home and stay there' }], result: { forgive: 'Aria wipes her face. "Then let us be late together," she says.', refuse: 'Aria nods, once, and leaves. She does not look back.' } } ] },
  { id: 'shadow', title: 'The Long Shadow', steps: [
    { kind: 'beat', n: 4, text: 'Beat four villains in all before the line is finished', say: [S('rosa', 'Every splinter you take back makes her line weaker. She has one place left to finish it.'), S('june', 'It said on the radio the tide did not come in this morning. Is that you or is that her?')] } ] },
  { id: 'zero', title: 'Zero', steps: [
    { kind: 'go', place: 'Greenwich Park, London', lat: 51.4779, lon: -0.0015, text: 'Go to Greenwich, where every map begins', say: [S('edda', 'Longitude zero. Somebody chose this hill, and the whole world agreed to be measured from it. That is all a line is. Agreement.')] },
    { kind: 'find', n: 3, r: 330, place: 'Greenwich Park', lat: 51.4779, lon: -0.0015, thing: 'stones on the line', text: 'Break the stones that feed the line', say: [S('edda', 'Stand here with me. One of us holds the world still, and nobody loses a village again.')] },
    { kind: 'boss', place: 'Greenwich Park', lat: 51.4779, lon: -0.0015, text: 'Stop the Surveyor', say: [S('edda', 'It was a small place. There was a blue door. I can not remember which side the handle was on.')] } ] },
  { id: 'after', title: 'After the Line', steps: [
    { kind: 'choice', title: 'One stone left', text: 'The last stone still works. Leave it standing and the worst things, the ones that end worlds, will not come. But something in every city will stay stuck: a wound that will not close, a storm that never breaks. Or break it, and let the world move.', options: [{ id: 'break', label: 'Break it. Let the world move' }, { id: 'keep', label: 'Leave it standing' }],
      result: { break: 'It splits along an old crack. Somewhere a tide comes in. You will be late again, some day, and you will go anyway.', keep: 'You walk away from it. That night nothing goes wrong anywhere, and you lie awake listening to how quiet it is.' } } ] },
];
export const STEPS = CHAPTERS.flatMap((c, ci) => c.steps.map((s, si) => ({ ...s, ask: s.title, chapter: ci, title: c.title, last: si === c.steps.length - 1 })));
