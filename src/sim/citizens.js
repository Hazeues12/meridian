// The people of the town around you. Each one lives in a real building, works at a real mapped business (or studies, or is retired),
// keeps hours, and is the same person every time you come back: everything follows from where they live. How many are children,
// workers, unemployed or old, and what kind of work there is, follows the country's real figures (World Bank).
// No real person is described: names are common first and last names put together at random.
import { CATS, economyOf, seedOf } from '../data/businesses.js';
const H = (n) => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const L = (s) => s.split(' ');
const NAMES = {
  en: [L('James Maria David Linda Marcus Aisha Kevin Grace Tony Denise Luis Emily Andre Nicole Ryan Tasha Omar Beth Carl Jasmine Neil Rosa Dwayne Holly'), L('Smith Johnson Rivera Brown Davis Garcia Miller Jones Wilson Lopez Taylor Moore Jackson Lee Harris Clark Lewis Walker Young King')],
  es: [L('José María Juan Lucía Carlos Sofía Miguel Elena Diego Camila Pedro Rosa Andrés Carmen Pablo Valeria'), L('García Rodríguez Martínez López González Pérez Sánchez Ramírez Torres Flores Díaz Reyes Morales Cruz')],
  pt: [L('João Ana Pedro Mariana Lucas Beatriz Rafael Camila Tiago Juliana Bruno Larissa'), L('Silva Santos Oliveira Souza Lima Pereira Ferreira Costa Almeida Ribeiro')],
  ja: [L('Haruto Yui Sota Aoi Ren Hina Yuto Sakura Kenji Emi Daichi Mio Takumi Naoko'), L('Sato Suzuki Takahashi Tanaka Ito Watanabe Yamamoto Nakamura Kobayashi Kato')],
  zh: [L('Wei Fang Ming Li Jun Xia Hao Mei Lei Yan Bo Ling'), L('Wang Li Zhang Liu Chen Yang Huang Zhao Wu Zhou')],
  ko: [L('Minjun Seoyeon Jiho Hana Junseo Jiwoo Doyun Sumin'), L('Kim Lee Park Choi Jung Kang Cho Yoon')],
  ar: [L('Mohammed Fatima Ahmed Layla Omar Nour Youssef Mariam Khalid Salma Hassan Huda'), L('Hassan Ali Khalil Mansour Haddad Saleh Nasser Farouk Aziz Karim')],
  hi: [L('Aarav Priya Rohan Ananya Vikram Kavya Arjun Neha Sanjay Meera Rahul Divya'), L('Sharma Patel Singh Kumar Gupta Reddy Nair Khan Iyer Das')],
  wa: [L('Chinedu Amara Kwame Ama Emeka Ngozi Kofi Fatou Ibrahim Zainab Tunde Folake'), L('Okafor Mensah Adeyemi Diallo Balogun Boateng Traoré Eze Owusu Bello')],
  sa: [L('Thabo Naledi Sipho Zanele Johan Lerato Mandla Amina Juma Wanjiru Baraka Njeri'), L('Nkosi Dlamini Botha Mokoena Mwangi Otieno Kamau Naidoo Khumalo Wambui')],
  fr: [L('Lucas Emma Hugo Léa Louis Chloé Jules Manon Karim Inès Paul Camille'), L('Martin Bernard Dubois Petit Durand Leroy Moreau Laurent Garcia Roux')],
  de: [L('Lukas Anna Jonas Lena Felix Mia Paul Emma Emre Laura Max Sophie'), L('Müller Schmidt Schneider Fischer Weber Meyer Wagner Becker Yilmaz Hoffmann')],
  it: [L('Marco Giulia Luca Chiara Matteo Sara Andrea Martina Paolo Elena'), L('Rossi Russo Ferrari Esposito Bianchi Romano Colombo Ricci Marino Greco')],
  sl: [L('Ivan Anna Dmitri Olga Piotr Kasia Pavel Marta Milan Elena Jan Eva'), L('Novak Kowalski Ivanov Petrov Horvat Nowak Popov Dvorak Kovac Marek')],
  no: [L('Erik Ingrid Lars Astrid Mikkel Freja Olav Sara Jonas Maja'), L('Hansen Johansson Nielsen Larsen Andersen Berg Lind Karlsson Olsen Holm')],
  se: [L('Budi Siti Somchai Malee Minh Linh Jose Maria Ahmad Nurul Anh Dewi'), L('Santoso Nguyen Tran Reyes Santos Wijaya Rahman Pham Suwan Cruz')],
};
const OF = { 840: 'en', 124: 'en', 826: 'en', 372: 'en', 36: 'en', 554: 'en', 724: 'es', 484: 'es', 32: 'es', 152: 'es', 604: 'es', 170: 'es', 862: 'es', 218: 'es', 76: 'pt', 620: 'pt', 24: 'pt', 508: 'pt', 392: 'ja', 156: 'zh', 158: 'zh', 344: 'zh', 702: 'zh', 410: 'ko', 408: 'ko', 356: 'hi', 50: 'hi', 524: 'hi', 144: 'hi', 566: 'wa', 288: 'wa', 384: 'wa', 686: 'wa', 710: 'sa', 404: 'sa', 834: 'sa', 800: 'sa', 716: 'sa', 250: 'fr', 56: 'fr', 276: 'de', 40: 'de', 756: 'de', 380: 'it', 643: 'sl', 616: 'sl', 203: 'sl', 804: 'sl', 703: 'sl', 191: 'sl', 688: 'sl', 100: 'sl', 578: 'no', 752: 'no', 208: 'no', 246: 'no', 352: 'no', 360: 'se', 458: 'se', 764: 'se', 704: 'se', 608: 'se', 818: 'ar', 682: 'ar', 784: 'ar', 400: 'ar', 422: 'ar', 504: 'ar', 12: 'ar', 788: 'ar', 368: 'ar', 760: 'ar', 792: 'ar' };
const JOB = { fastfood: 'fry cook', restaurant: 'waiter', cafe: 'barista', bakery: 'baker', bar: 'bartender', grocery: 'shelf stacker', convenience: 'cashier', clothes: 'shop assistant', shop: 'shopkeeper', electronics: 'repair tech', books: 'bookseller', pharmacy: 'pharmacist', bank: 'teller', hotel: 'receptionist', beauty: 'hairdresser', fuel: 'attendant', car: 'mechanic', cinema: 'projectionist', gym: 'trainer', office: 'office worker', clinic: 'nurse', hospital: 'nurse', school: 'teacher', library: 'librarian', museum: 'guide', theatre: 'stagehand', civic: 'clerk', worship: 'caretaker', police: 'officer', fire: 'firefighter' };
const MOOD = {
  work: ['Can\'t stop, I start in a few minutes.', 'Late again. Third time this week.', 'Another day, another shift.'], home: ['Long day. Heading home.', 'I just want my sofa.', 'Dinner won\'t cook itself.'],
  ride: ['If I miss this one I\'m late.', 'It\'s always full at this hour.', 'I could walk, but look at my shoes.'],
  shop: ['Just getting a few things.', 'I came out for milk an hour ago.', 'Do you know if they\'re still open?'], school: ['I have a test today!', 'Can you fly me to school?', 'My teacher won\'t believe this.'], stroll: ['Nice day for a walk.', 'The doctor says I should walk more.', 'I like watching the street.'],
};
const HERO = ['Hey, it\'s you!', 'You broke my window in spring.', 'Thanks for last week.', 'My kid has your poster.', 'Mind the traffic lights when you land.'];

// what happens in a life, and how it is told when you meet again
const EVENTS = { adult: [['newjob', 'I changed jobs. Same street, better boss.'], ['promoted', 'I got promoted!'], ['engaged', 'We got engaged!'], ['baby', 'We had a baby. I have not slept since.'], ['pet', 'We got a dog. He runs the house.'], ['course', 'I started night classes.'], ['hurt', 'I broke my wrist. All healed now.'], ['band', 'I joined a band. We are terrible.'], ['marathon', 'I ran my first half marathon.']],
  child: [['tooth', 'I lost a tooth!'], ['team', 'I made the football team!'], ['grade', 'I got the best mark in my class.'], ['bike', 'I can ride a bike now.']], old: [['grandchild', 'I am a grandparent again!'], ['garden', 'My tomatoes won a prize.'], ['cards', 'I run the card club now.']] };
const SPAN = 11; // days between chances for something to change

export class Citizens {
  constructor({ max = 4000 } = {}) { this.max = max; this.people = []; this.homes = []; this.jobs = []; this.at = null; this.econ = economyOf(840); this.n = { home: 0, work: 0, school: 0, out: 0 }; this.cursor = 0; this.bySeed = new Map(); this.interiorClaims = new Set(); }
  reset() { this.people = []; this.at = null; this.homes = []; this.jobs = []; this.bySeed.clear(); this.interiorClaims.clear(); }

  /**
   * Fill the town. homes: [{x, z, key, floors, area}] nearest first; jobs: [{x, z, cat, name}].
   * density: residents per km² here (census), used to decide how full each home is.
   */
  settle(...a) { for (const _ of this.settleSteps(...a)); }
  *settleSteps(homes, jobs, country, density = 4000, transit = []) {
    const people = [], bySeed = new Map(); // those who live here now carry on until the new ones are known
    this.day ??= 0; const far = transit.length ? Math.min(0.55, 0.06 + density / 24000) : 0; // the bigger the town, the more people ride to work
    for (const b of homes) b.folk = null; const E = economyOf(country);
    const floor = homes.reduce((s, b) => s + b.area * b.floors, 0) || 1, land = homes.length ? Math.PI * Math.max(200, Math.hypot(homes.at(-1).x - homes[0].x, homes.at(-1).z - homes[0].z)) ** 2 / 1e6 : 1;
    const perM2 = Math.min(0.035, Math.max(0.002, (density * land) / floor)); // people per square metre of floor
    const schools = jobs.filter((j) => j.cat === 'school'), work = jobs.filter((j) => j.cat !== 'worship');
    let step = 0; for (const b of homes) { if (++step % 12 === 0) yield;
      const s0 = seedOf(b.key), want = b.area * b.floors * perM2, n = Math.max(1, Math.min(40, Math.floor(want + H(s0))));
      for (let k = 0; k < n && people.length < this.max; k++) {
        const s = (s0 + k * 7919) >>> 0, r = H(s) * 100, age = r < E.kids ? 4 + H(s + 1) * 12 : r > 100 - E.old ? 65 + H(s + 1) * 24 : 17 + H(s + 1) * 48;
        const p = { s, home: b, age: Math.floor(age), type: 'worker', job: null, from: 0, to: 0, st: 'home' };
        if (age < 16) { p.type = 'child'; p.job = schools.length ? nearestOf(schools, b, s) : null; p.from = 8 + H(s + 2) * 0.5; p.to = 14.5 + H(s + 3) * 1.5; }
        else if (age >= 65) p.type = 'retired';
        else if (H(s + 4) * 100 < E.jobless * 1.6 || !work.length) p.type = 'jobless';
        else { p.job = nearestOf(work, b, s); const [o, c] = CATS[p.job.cat].hours, len = Math.min(8.5, c - o), late = Math.max(0, c - o - len); p.from = (o + late * H(s + 5)) % 24; p.to = p.from + len; if (H(s + 30) < far) p.via = nearestOf(transit, b, s + 60); }
        p.shopAt = 9.5 + H(s + 6) * 11; p.shop = jobs.length ? jobs[Math.floor(H(s + 7) * jobs.length)] : null;
        if (bySeed.has(s)) continue; // one identity even if two generated homes hash alike
        p.n = people.length; p.of = b; people.push(p); bySeed.set(s, p); (b.folk ??= []).push(p);
      }
      if (people.length >= this.max) break;
    }
    Object.assign(this, { homes, jobs, country, econ: E, people, bySeed }); this.cursor = 0; this.sweep(this.hour ?? 12, true);
  }

  /** Where someone is at an hour: { st: home|work|school|out, to: destination while out, why }. Walking pace sets how long a trip takes. */
  plan(p, hour) {
    const trip = (j) => (j ? Math.min(0.75, Math.hypot(j.x - p.home.x, j.z - p.home.z) / 4700 + 0.06) : 0.1), h = hour;
    if (p.job && p.type !== 'jobless') {
      const via = p.via, t = via ? trip(via) + 0.1 : trip(p.job), within = (a, b) => (h >= a && h < b) || (h + 24 >= a && h + 24 < b), place = p.type === 'child' ? 'school' : 'work';
      if (within(p.from - t, p.from)) return { st: 'out', to: via ?? p.job, why: via ? 'ride' : place, u: (h + (h < p.from - t ? 24 : 0) - p.from + t) / t };
      if (within(p.from + 4, p.from + 4.6) && p.to - p.from > 6 && H(p.s + 8) < 0.45 && !via) return { st: 'out', to: p.shop, why: 'shop', u: 0.5 };
      if (within(p.from, p.to)) return { st: place };
      if (within(p.to, p.to + t)) return { st: 'out', to: p.home, why: 'home', u: (h + (h < p.to ? 24 : 0) - p.to) / t };
    }
    if (p.shop && Math.abs(h - p.shopAt) < 0.55 && H(p.s + 9) < (p.type === 'worker' ? 0.4 : 0.8)) return { st: 'out', to: h < p.shopAt ? p.shop : p.home, why: h < p.shopAt ? (p.type === 'retired' && H(p.s + 10) < 0.5 ? 'stroll' : 'shop') : 'home', u: 0.5 };
    return { st: 'home' };
  }

  /** Keep everyone's whereabouts current, a slice each frame. */
  sweep(hour, all = false) {
    this.hour = hour; const P = this.people, n = all ? P.length : Math.min(P.length, 160); if (!P.length) return;
    if (all || this.cursor === 0) { if (!all && this._c) this.n = this._c; this._c = { home: 0, work: 0, school: 0, out: 0 }; if (all) this.cursor = 0; }
    for (let k = 0; k < n; k++) { const p = P[this.cursor]; const w = this.plan(p, hour); p.st = w.st; p.to2 = w.to; p.why = w.why; this._c[w.st]++; if (++this.cursor >= P.length) { this.cursor = 0; if (all) this.n = this._c; break; } }
  }

  /** Give a walker on the street a life: someone who is out right now, whose way passes near here. */
  bind(a) {
    const prior = a.citizen;
    if (prior && this.bySeed.get(prior.s) === prior && prior.ped === a) return prior;
    if (prior?.ped === a) prior.ped = null;
    // A streamed roster rebuild must not turn an existing walker into a different person.
    // Reattach only to their own identity; otherwise this actor becomes an anonymous passerby.
    if (a.citizen !== undefined || a.lookSeed !== undefined) {
      const same = prior && this.bySeed.get(prior.s);
      if (same?.st === 'out' && same.to2 && !same.ped && !this.interiorClaims.has(same.s)) return this._attach(a, same);
      a.citizen = null; a.dest = null; return null;
    }
    const P = this.people; let best = null, bs = Infinity;
    for (let t = 0; t < 24 && P.length; t++) { const p = P[Math.floor(H(a.id * 131 + t * 17) * P.length)]; if (p.st !== 'out' || p.ped || !p.to2 || this.interiorClaims.has(p.s)) continue; const d = Math.hypot(p.to2.x - a.x, p.to2.z - a.z) + Math.hypot(p.home.x - a.x, p.home.z - a.z) * 0.3; if (d < bs) { bs = d; best = p; } }
    if (!best) { a.citizen = null; return null; }
    return this._attach(a, best);
  }
  _attach(a, p) { p.ped = a; a.citizen = p; a.dest = p.to2; a.lookSeed = p.s; a.lookAge = p.age; return p; }
  release(a) { if (a.citizen?.ped === a) a.citizen.ped = null; a.citizen = null; a.dest = null; }

  name(p) { const [f, l] = NAMES[OF[this.country]] ?? NAMES.en; return `${f[Math.floor(H(p.s + 21) * f.length)]} ${l[Math.floor(H(p.s + 22) * l.length)]}`; }
  /** What they do, in a few words. */
  role(p) { return p.type === 'child' ? 'at school' : p.type === 'retired' ? 'retired' : p.type === 'jobless' ? 'between jobs' : `${JOB[p.job.cat] ?? 'worker'} ${p.via ? `across town, takes the ${p.via.kind}` : `at ${p.job.name}`}`; }
  /** Who they belong to: the people they live with, and one friend from another home. */
  kin(p) {
    const at = p.of?.folk ?? [], adult = (q) => q.age >= 18, out = [], mates = at.filter((q) => q !== p && Math.floor(q.fl ?? this._flat(q)) === Math.floor(p.fl ?? this._flat(p)));
    for (const q of mates) { const gap = p.age - q.age; let rel = 'flatmate'; if (adult(p) && !adult(q)) rel = gap > 45 ? 'grandchild' : 'child'; else if (!adult(p) && adult(q)) rel = gap < -45 ? 'grandparent' : 'parent'; else if (!adult(p)) rel = 'sibling'; else if (Math.abs(gap) < 14 && !out.some((o) => o.rel === 'partner') && !mates.some((o) => o !== q && adult(o) && Math.abs(p.age - o.age) < Math.abs(gap))) rel = 'partner'; else if (gap > 18) rel = 'grown-up child'; else if (gap < -18) rel = 'parent'; out.push({ p: q, rel }); }
    const N = this.people.length, k = N > 3 ? (p.n % 2 ? p.n - 1 : p.n + 1 < N ? p.n + 1 : -1) : -1, half = N >> 1, f = this.people[N > 3 ? (p.n < half ? p.n + half : p.n - half) : -1] ?? this.people[k]; if (f && f !== p && f.of !== p.of && adult(f) === adult(p)) out.push({ p: f, rel: 'friend' }); return out;
  }
  /** Households of up to five in a building of many homes. */
  _flat(p) { const l = p.of.folk; let f = 0, n = 0, size = 1 + Math.floor(H(l[0].s + 77) * 5); for (const q of l) { if (n >= size) { f++; n = 0; size = 1 + Math.floor(H(q.s + 77) * 5); } q.fl = f; n++; } return p.fl; }
  /** What has happened to them between two days. It follows from who they are, so life goes on whether you are here or not. */
  life(p, from, to) { const pool = EVENTS[p.type === 'child' ? 'child' : p.age >= 65 ? 'old' : 'adult'], out = []; for (let k = Math.floor(from / SPAN) + 1; k <= Math.floor(to / SPAN) && out.length < 6; k++) { if (H(p.s + k * 613) > 0.3) continue; const e = pool[Math.floor(H(p.s + k * 977) * pool.length)]; if (!out.some((o) => o.id === e[0])) out.push({ id: e[0], line: e[1], day: k * SPAN }); } return out; }
  /** Who they are to everyone, wherever the map's origin is: used to remember you met. */
  key(p) { return p.s.toString(36); }
  /** A word with someone you may have met: their news since then, or someone in their life. met: { key: [day last met, times] }. */
  chat(p, hour, day, met) {
    const w = this.talk(p, hour), k = this.key(p), was = met[k]; if (was) { const news = this.life(p, was[0], day); if (news.length) { w.line = news.at(-1).line; w.news = news.at(-1).id; } else if (was[1] % 2) { const q = this.kin(p)[0]; if (q) w.line = KIN[q.rel](this.name(q.p).split(' ')[0], this.plan(q.p, hour)); } w.again = true; }
    else if (H(p.s + 5 + Math.floor(day)) < 0.35) { const q = this.kin(p).find((o) => o.rel !== 'flatmate'); if (q) { w.line = KIN[q.rel](this.name(q.p).split(' ')[0], this.plan(q.p, hour)); w.about = q.rel; } }
    met[k] = [Math.floor(day), (was?.[1] ?? 0) + 1]; const all = Object.keys(met); if (all.length > 300) { all.sort((a, b) => met[a][0] - met[b][0]); for (const o of all.slice(0, 40)) delete met[o]; } return w;
  }
  talk(p, hour) { const w = this.plan(p, hour), pool = MOOD[w.why] ?? MOOD.stroll, pick = Math.floor(H(p.s + Math.floor(hour * 4)) * (pool.length + 1)); return { name: this.name(p), age: p.age, role: this.role(p), line: pick >= pool.length ? HERO[p.s % HERO.length] : pool[pick], to: w.to?.name && w.why !== 'home' ? w.to.name : w.why === 'home' ? 'home' : '' }; }
}
const place = (w) => (w.st === 'work' ? 'at work' : w.st === 'school' ? 'at school' : w.st === 'out' ? 'out somewhere' : 'at home');
const KIN = { partner: (n, w) => `${n} is ${place(w)}. ${w.st === 'home' ? 'I should hurry.' : 'We\'ll catch up tonight.'}`, child: (n, w) => `My kid ${n} is ${place(w)}. ${n} draws you on everything.`, 'grown-up child': (n) => `${n} still lives at home. I'm not complaining. Much.`, grandchild: (n) => `I look after ${n} most days.`, parent: (n, w) => `${n} is ${place(w)}, so nobody knows I'm out here.`, grandparent: (n) => `I live with ${n}. Best stories in town.`, sibling: (n) => `Don't tell ${n} I met you. Actually, do.`, flatmate: (n) => `${n} never does the dishes.`, friend: (n, w) => `I'm meeting ${n} later. ${n} is ${place(w)} right now.` };
/** Most people work close by, some far: sample a few and keep the nearest. */
function nearestOf(list, b, s) { let best = null, bd = Infinity; for (let k = 0; k < 4; k++) { const j = list[Math.floor(H(s + 40 + k) * list.length)], d = Math.hypot(j.x - b.x, j.z - b.z); if (d < bd) { bd = d; best = j; } } return best; }
