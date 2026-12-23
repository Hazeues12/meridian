// The hero speaks: a few original lines for each type, said at the right moments, with the mouth moving and a caption by the hero's name.
// The sound is the device's own speech voice (free, works offline on most phones); it can be switched off in Options, and captions stay.
// Lines: [how it talks: pitch, rate], hello, something is wrong, people are safe, it went badly, a hard hit, a word to a passer-by.
export const LINES = {
  paragon: [[0.9, 0.98], 'Quiet morning. Let’s keep it that way.', ['I see it. On my way.', 'Hold on. I’m coming.'], ['Everyone’s out. Good work, all of you.', 'You’re safe now.'], 'I should have been faster.', 'I felt that one.', ['Afternoon. Everything all right?', 'Lovely day for a walk.']],
  velocity: [[1.15, 1.35], 'Okay okay okay, where to first?', ['Already moving!', 'Blink and you’ll miss me.'], ['Done! Was that ten seconds? Felt like ten seconds.', 'All clear, next!'], 'Too slow. Me. How was I too slow?', 'Ow. Wall. Hello, wall.', ['Hi! Bye! Kidding, how are you?', 'You walk so calmly. Teach me.']],
  tidecaller: [[0.8, 0.85], 'The tide is up, and so am I.', ['The water told me first.', 'Make way for the sea.'], ['Breathe. The deep gives you back.', 'Calm water again.'], 'Even the sea loses some.', 'Stone is harder than surf.', ['You smell of salt. Good.', 'Go and look at the ocean today.']],
  weaver: [[1.1, 1.12], 'High place, good view, no lunch. Classic.', ['Swinging by. Get it? Never mind.', 'Hang on, literally.'], ['Stuck the landing!', 'Nobody look down. We’re fine.'], 'My line held. I didn’t.', 'That was a window. Sorry about the window.', ['Don’t mind me, just off the ceiling.', 'Got any snacks?']],
  colossus: [[0.5, 0.75], 'Big day.', ['Move. I’ve got it.', 'Heavy? Good.'], ['All safe. Gently, now.', 'Small people okay. Good.'], 'Hands too big. Too slow.', 'Hm. Tickles.', ['Careful by my feet.', 'You’re very small. I like you.']],
  arcanist: [[0.85, 0.88], 'The signs were odd at breakfast.', ['The threads are pulling. There.', 'By lamp and by line, open.'], ['It is mended. Mostly.', 'The pattern holds.'], 'I read the page wrongly.', 'That was not in the book.', ['Mind the third step tonight.', 'You dreamt of water, yes?']],
  blink: [[1.05, 1.15], 'Here. No, here.', ['Gone.', 'Don’t blink. That’s my job.'], ['Everybody accounted for? Count again.', 'In, out, home.'], 'Right place. Wrong second.', 'Note to self: check for walls.', ['Was I standing here before?', 'Have you seen my other shoe? It’s in Lisbon.']],
  kinetic: [[1.0, 0.92], 'Too many thoughts before coffee.', ['I can feel it from here.', 'Put that down. I’ll do it for you.'], ['Set down softly. There.', 'You can stop being afraid.'], 'I let go too early.', 'My head.', ['You’re worried about nothing, promise.', 'Yes, I heard that. It’s fine.']],
  pyre: [[1.0, 1.1], 'Warming up.', ['Let’s light it.', 'Stand back, I run hot.'], ['Out. And nobody’s singed.', 'That’s how you cool a room.'], 'Burned out too soon.', 'That put me out for a second.', ['Cold today? Not near me.', 'Mind the sleeves.']],
  bastion: [[0.75, 0.95], 'Systems up. Coffee, less so.', ['Target marked. Moving.', 'Plan A. We have a Plan A, right?'], ['All green. Good job, team of one.', 'Zero casualties. I like that number.'], 'I’ll rebuild it better. All of it.', 'That’ll buff out.', ['Don’t lean on the armour, it’s fresh paint.', 'Ask me about torque.']],
  fulcrum: [[0.7, 0.9], 'Up is a matter of opinion.', ['It falls when I say so.', 'Let me lean on it.'], ['Down you come. Easy.', 'Balance restored.'], 'I misjudged the weight of it.', 'Newton sends regards.', ['Feeling light today?', 'Watch your step. All of them.']],
  rime: [[1.1, 1.0], 'Crisp out. Perfect.', ['Sliding in.', 'Chill. I mean it.'], ['Cool heads win.', 'Safe on ice.'], 'It cracked under me.', 'That left a dent. In me.', ['Wrap up warm.', 'Best day for a skate, any day.']],
  arclight: [[1.05, 1.2], 'Air’s charged. So am I.', ['Count to three after the flash.', 'Thunder’s mine.'], ['Storm’s over.', 'Power’s back on. You’re welcome.'], 'Struck out.', 'Grounded. Literally.', ['Your hair’s standing up. Sorry.', 'Smells like rain.']],
  kaida: [[1.0, 1.08], 'Breathe in. Begin.', ['One strike is enough.', 'I’ve trained for this.'], ['Bow, and go home.', 'Well fought. By everyone.'], 'Then I train harder.', 'Good hit. Again.', ['Stand straighter. Better!', 'Have you eaten? Eat.']],
  wildform: [[0.65, 0.95], 'Smells like trouble and bakeries.', ['Got the scent.', 'Run with me.'], ['Pack’s whole.', 'Nobody left behind.'], 'Lost the trail.', 'Grr. Fine. I’m fine.', ['Your dog says hello.', 'You had fish for lunch.']],
  veil: [[1.1, 0.82], 'Half here, as usual.', ['Walls are a suggestion.', 'I’ll slip in.'], ['Out the way I came in. All of us.', 'You felt a chill. That was me.'], 'My hand went straight through.', 'I forgot to be a ghost.', ['Can you see me? Oh. Good.', 'Don’t mind the draught.']],
  nightjar: [[0.72, 0.9], 'City never tells you the whole story.', ['Three exits. I’ll take the fourth.', 'I’ve been expecting this one.'], ['Case closed. For tonight.', 'They’ll talk. They always do.'], 'I missed a clue.', 'Ribs. Those were ribs.', ['See anything unusual? Besides me.', 'You dropped your ticket.']],
  verdant: [[0.95, 0.85], 'Everything’s growing. Listen.', ['The roots are restless.', 'Hold still. The vines have you.'], ['Rest in the shade a while.', 'Green again.'], 'Not everything grows back.', 'I bend. I don’t break.', ['Water your plants today.', 'That oak likes you.']],
  umbra: [[0.5, 0.82], 'Good. It’s getting dark.', ['Look behind you.', 'I’m already there.'], ['The dark kept you safe.', 'Go home. Leave a light on.'], 'Even I lose things in the dark.', 'Daylight. Ugh.', ['Your shadow’s a good listener.', 'You’re standing on me.']],
  echo: [[1.15, 1.05], 'Hear that? That’s the whole city humming.', ['Sounds like trouble in B flat.', 'Turn it up.'], ['And… silence. Lovely.', 'That’s the final note.'], 'I was off by a beat.', 'Rang my own bell.', ['You hum when you walk. Don’t stop.', 'What? Say again? Kidding.']],
  minim: [[1.3, 1.15], 'Everything’s enormous. Love it.', ['Nobody expects the little one.', 'Think small!'], ['Big finish!', 'Pocket-sized, full-sized save.'], 'I felt very small just then.', 'Squashed. Not dead. Squashed.', ['Please check your shoes. Always.', 'You have wonderful shoelaces.']],
};
const SLOT = { hello: 1, start: 2, saved: 3, lost: 4, hit: 5, greet: 6 }, GAP = { hello: 0, greet: 1500, saved: 2500, start: 6000, lost: 3000, hit: 45000 };

export class Voice {
  constructor(g, synth = globalThis.speechSynthesis) {
    this.g = g; this.synth = synth; this.last = -1e9; this.n = 0; const b = g.bus;
    b.on('incident:start', () => this.say('start')); b.on('incident:end', ({ incident: i }) => this.say((i?.saved ?? 0) > 0 || i?.status === 'resolved' ? 'saved' : 'lost'));
    b.on('hero:impact', (e) => { g.avatar.feel?.('wince', 0.9); if ((e?.speed ?? 0) > 140) this.say('hit'); }); b.on('train:saved', () => this.say('saved')); b.on('bridge:saved', () => this.say('saved')); b.on('train:derailed', () => this.say('lost'));
  }
  get aloud() { const F = this.g.state.flags; return !F.heroQuiet && !F.mute; }
  /** Say one of this hero's lines. Returns the text, or null when it is too soon or there is nobody to say it. */
  say(what, now = Date.now()) {
    const g = this.g, L = LINES[g.state.character?.archetype] ?? LINES.paragon; let t = L[SLOT[what]]; if (!t || now - this.last < (GAP[what] ?? 4000) || g.creator?.open) return null; if (Array.isArray(t)) t = t[this.n++ % t.length]; this.last = now;
    const secs = Math.max(1.1, t.length * 0.062 / L[0][1]); g.avatar.speak?.(secs, what === 'saved' ? 'smile' : what === 'lost' ? 'sad' : what === 'start' ? 'stern' : what === 'greet' ? 'smile' : null); g.ui?.caption?.(g.state.character?.name || 'Hero', t, Math.max(2.4, secs + 1.2));
    if (this.aloud && this.synth && typeof SpeechSynthesisUtterance !== 'undefined' && !globalThis.document?.hidden) try { const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.pitch = L[0][0] * (g.state.character?.body === 'b' ? 1.18 : 1); u.rate = L[0][1]; u.volume = Math.min(1, (g.audio?.vol ?? 0.7) + 0.15); const v = this._voice(); if (v) u.voice = v; this.synth.cancel(); this.synth.speak(u); } catch { /* no speech on this device: the caption is enough */ }
    return t;
  }
  _voice() { const all = this.synth.getVoices?.() ?? [], en = all.filter((v) => /^en/i.test(v.lang) && v.localService !== false); if (!en.length) return null; const f = /female|samantha|karen|moira|tessa|zira|aria|jenny|serena|fiona/i, m = /\bmale|daniel|alex\b|fred|david|guy|arthur|aaron|rishi|gordon/i, want = this.g.state.character?.body === 'b' ? f : m; return en.find((v) => want.test(v.name)) ?? en[0]; }
}
