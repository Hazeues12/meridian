// The people in the hero's life, the secret identity and the three acts.
// A small cast remembers what you did and texts you about it. A reporter is slowly working out who you are.
// Acts unlock the bigger threats: act 2 brings the named villains, act 3 the world-ending events.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);

export const CAST = {
  rosa: { name: 'Rosa Vance', role: 'Reporter at the Harbor Ledger. She is working out who you are.' },
  theo: { name: 'Theo Park', role: 'Your best friend at work. Covers for you more than he should.' },
  june: { name: 'Aunt June', role: 'Raised you on a farm outside Abilene, Kansas. Knows everything.' },
  aria: { name: 'Aria Cole', role: 'Sentinel, a newer hero. Not sure you are the right person for this.' },
};

export const ACTS = [
  { act: 1, name: 'Act 1: Home', goal: 'Become the hero your city trusts. Finish 20 emergencies or play for 2 hours.' },
  { act: 2, name: 'Act 2: The Nation', goal: 'Named villains strike cities across the US. Beat 3 of them.' },
  { act: 3, name: 'Act 3: The World', goal: 'Threats big enough to end everything. They are rare: at most one a week.' },
];

// What each cast member says about an event. {place}, {villain}, {n} are filled in.
const LINES = {
  rescueBig: { june: 'Saw the news from {place}. {n} people. I am so proud of you, but eat something.', theo: 'Dude. {place}. {n} people. You realise I am covering your shift, right?', aria: '{place}: clean work. Maybe I had you wrong.' },
  lostBig: { june: 'You can\'t carry all of them. Call me when you get home.', aria: '{place}. People died waiting. Where were you?', rosa: 'Still working on my {place} story. Funny how you always seem to be nearby.' },
  lethal: { aria: 'That was a person. You hit them like a truck.', june: 'Be careful with your hands. You were always stronger than you knew.' },
  boom: { theo: 'Did you just break every window on 5th? Asking for the whole office.', rosa: 'Interesting: the sonic boom over {place} was right after you left the office.' },
  villainDown: { aria: '{villain} is down. Okay. That one was good.', june: 'They said {villain} on the radio. Please tell me you are alright.', rosa: 'Big night. My editor wants a name for the hero. Want to give me one?' },
  villainWon: { aria: '{villain} walked out of {place} and you never showed. I did what I could.', june: 'You can\'t be everywhere. But they needed you in {place}.' },
  worldSaved: { june: 'I watched the sky all night. Come home for supper.', theo: 'So, uh, the world almost ended and you were "out sick"?', aria: 'I couldn\'t have done that. Thank you.' },
  worldLost: { june: 'Whatever happened up there, it isn\'t all on you.', aria: 'We failed. Both of us. Let\'s not do that again.' },
  seenChanging: { rosa: 'Someone sent me a blurry photo of a person changing clothes in an alley near you. Weird.', theo: 'Pro tip: the alley behind the office has a camera.' },
  missedShift: { theo: 'Told the boss you had food poisoning. That\'s three this month.', rosa: 'Your office says you were out again during the {place} rescue.' },
  exposed: { rosa: 'I\'m publishing tomorrow. I\'m sorry. People deserve to know who you are.', june: 'Whatever they print, you come home whenever you want.', theo: 'So THAT\'s why you were always late.' },
  vault: { aria: 'Locking people in your private prison? That is not justice.', june: 'Just be sure you can live with it.' },
  hand: { aria: 'Good. The courts get them. That is how it should work.', theo: 'Hope the prison holds this time.' },
  escaped: { aria: '{villain} broke out. Told you the prisons couldn\'t hold them.', rosa: 'Breaking: {villain} is out.' },
  districtBroken: { june: '{place} looks bad on the news. Fly over and let them see you.', aria: 'People in {place} are scared. Patrols help.' },
  rehearse: { aria: 'Training in your fortress? Show me sometime.' },
};

export function ensureStory(st) {
  const s = st && typeof st === 'object' ? st : {};
  s.act = clamp(fin(s.act, 1) | 0, 1, 3);
  s.suspicion = clamp(fin(s.suspicion), 0, 100); s.exposed = !!s.exposed;
  if (!Array.isArray(s.inbox)) s.inbox = []; if (!Array.isArray(s.choices)) s.choices = [];
  if (!s.mood || typeof s.mood !== 'object') s.mood = {};
  for (const k of Object.keys(CAST)) s.mood[k] = clamp(fin(s.mood[k]), -100, 100);
  s.lastMsg = fin(s.lastMsg, -1e9); s.clock = fin(s.clock); s.coverAt = fin(s.coverAt, -1e9);
  return s;
}

export class Story {
  constructor(st, rng = Math.random) { this.s = ensureStory(st); this.rng = rng; }
  get act() { return this.s.act; }
  /** Move to the next act when its conditions are met. Returns the new act number or 0. */
  checkAct({ incidentsDone = 0, played = 0, villainsDefeated = 0 } = {}) {
    const s = this.s;
    if (s.act === 1 && (incidentsDone >= 20 || played >= 7200)) { s.act = 2; return 2; }
    if (s.act === 2 && villainsDefeated >= 3) { s.act = 3; return 3; }
    return 0;
  }
  tick(dt) { this.s.clock += fin(dt); this.s.suspicion = Math.max(0, this.s.suspicion - fin(dt) / 600); }
  /** Something happened; somebody may text you about it. Returns the message or null. vars: { place, villain, n } */
  react(kind, vars = {}, { force = false } = {}) {
    const lines = LINES[kind]; if (!lines) return null;
    const s = this.s;
    if (!force && s.clock - s.lastMsg < 60) return null; // don't bury the player in texts
    const who = Object.keys(lines); const from = who[Math.floor(this.rng() * who.length) % who.length];
    const text = lines[from].replace(/\{place\}/g, vars.place || 'town').replace(/\{villain\}/g, vars.villain || 'the villain').replace(/\{n\}/g, String(vars.n ?? ''));
    const msg = { t: s.clock, from, name: CAST[from].name, text, read: false };
    s.inbox.unshift(msg); if (s.inbox.length > 40) s.inbox.length = 40; s.lastMsg = s.clock;
    const moodDelta = { rescueBig: 4, lostBig: -3, lethal: -10, boom: -2, villainDown: 6, villainWon: -6, worldSaved: 12, worldLost: -8, vault: -5, hand: 3 }[kind] || 0;
    if (moodDelta) for (const k of who) s.mood[k] = clamp(s.mood[k] + moodDelta, -100, 100);
    return msg;
  }
  /** The reporter gets closer. Returns 'exposed' the moment the secret is out. */
  suspect(amount, vars = {}) {
    const s = this.s; if (s.exposed || !(amount > 0)) return null;
    s.suspicion = clamp(s.suspicion + amount, 0, 100);
    if (s.suspicion >= 80 && !s.choices.some((c) => c.id === 'rosa')) this.offer({ id: 'rosa', title: 'Rosa wants to meet', text: 'Rosa Vance asks you for coffee. She has photos, dates and a theory. She says she will listen first.', options: [{ id: 'truth', label: 'Tell her the truth and ask her to keep it' }, { id: 'deny', label: 'Deny everything' }] });
    if (s.suspicion >= 100) { s.exposed = true; this.react('exposed', vars, { force: true }); return 'exposed'; }
    return null;
  }
  /** A cover story: once in a while, being seen as yourself in public lowers suspicion. */
  cover() { const s = this.s; if (s.clock - s.coverAt < 1200 || s.exposed) return false; s.coverAt = s.clock; s.suspicion = Math.max(0, s.suspicion - 20); return true; }
  offer(choice) { if (!this.s.choices.some((c) => c.id === choice.id)) this.s.choices.push(choice); }
  /** Resolve a choice. ctx: { care } decides how Rosa takes the truth. Returns a short result line. */
  choose(id, option, ctx = {}) {
    const s = this.s, k = s.choices.findIndex((c) => c.id === id); if (k < 0) return null;
    const [c] = s.choices.splice(k, 1);
    if (id === 'rosa') {
      if (option === 'truth') {
        if (fin(ctx.care, 75) >= 60 || s.mood.rosa > 10) { s.suspicion = 0; s.mood.rosa = clamp(s.mood.rosa + 30, -100, 100); return 'Rosa listens. She kills the story. "Someone should know who you really are," she says.'; }
        s.suspicion = 95; return 'Rosa hears you out, but she has seen the footage of what you do to people. She says she will think about it.';
      }
      s.suspicion = Math.min(99, s.suspicion + 5); return 'You deny it. Rosa doesn\'t believe you, and now she is sure you are hiding something.';
    }
    return c?.result?.[option] ?? null;
  }
}
