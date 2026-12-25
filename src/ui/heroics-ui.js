// The heroics layer on screen: the alert card (national threats, world-ending events), a status line for the
// district, the sun and your care, captions for super-hearing, and the Threats, Phone and Powers tabs.
import { CAST, ACTS } from '../sim/story.js';
import { ARCHETYPE, MOVE_WORD, kitWords } from '../hero/archetypes.js';
import { TREES, MASTERY, xpForLevel, pathsOf, PATH_LEVELS } from '../hero/skills.js';
import { SECRETS } from '../sim/secrets.js';
import { VILLAINS, VILLAIN } from '../data/villains.js';
import { CHAPTERS } from '../data/plot.js';
import { KINDS } from '../sim/catastrophe.js';
import { ALERT_SECONDS } from '../sim/villains.js';
import { haversine } from '../core/geo.js';

const fmtT = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtD = (m) => (m >= 100000 ? `${Math.round(m / 1000).toLocaleString()} km` : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

export class HeroicsUI {
  constructor(ui, h) {
    this.ui = ui; this.g = ui.g; this.h = h; this.t = 0;
    this.line = h('div', { class: 'sub', style: 'color:#ffe9b0' }); ui.speedo.append(this.line);
    this.alertT = h('div', { style: 'font-weight:700;font-size:14px;color:#ffd0d0' }); this.alertS = h('div', { style: 'font-size:12px;opacity:.9' }); this.alertBar = h('i', { style: 'background:#c28bff' });
    this.alertEl = h('div', { class: 'box', style: 'left:50%;transform:translateX(-50%);top:auto;bottom:118px;max-width:min(560px,92vw);display:none;border-color:#a05;background:rgba(40,8,24,.82)' }, this.alertT, this.alertS, h('div', { class: 'bar' }, this.alertBar));
    this.caption = h('div', { style: 'position:fixed;left:50%;bottom:86px;transform:translateX(-50%);max-width:90vw;background:rgba(0,0,0,.66);color:#fff;font:600 14px system-ui;padding:4px 10px;border-radius:6px;display:none;z-index:5;text-align:center' });
    this.decide = h('div', { class: 'box', style: 'right:16px;top:auto;bottom:220px;display:none;cursor:pointer;border-color:#e0b040' });
    this.decide.onclick = () => { this.ui.tab = 'phone'; this.ui.setOpen('menu'); };
    if (ui.hud.classList.contains('touch')) { this.alertEl.style.bottom = 'auto'; this.alertEl.style.top = '240px'; this.decide.style.bottom = 'auto'; this.decide.style.top = '330px'; } // phones: keep clear of the thumb controls
    ui.hud.append(this.alertEl, this.decide); document.body.append(this.caption);
  }
  tabs() { return [['missions', `Missions${this.g.arcs?.active() ? ' •' : ''}`], ['threats', 'Threats'], ['phone', `Phone${this.g.heroics.story.s.choices.length ? ' (!)' : ''}`], ['powers', 'Powers'], ['skills', `Skills${this.g.kits?.skills.of(this.g.kits.a.id).points ? ' (!)' : ''}`], ['online', this.g.online?.state === 'on' ? 'Online •' : 'Online']]; }
  draw(id, b) { if (id === 'missions') return this._missions(b), true; if (id === 'threats') return this._threats(b), true; if (id === 'phone') return this._phone(b), true; if (id === 'powers') return this._powers(b), true; if (id === 'skills') return this._skills(b), true; if (id === 'online') return this._online(b), true; return false; }

  /** Play with others: the shared world for everyone, or a private room by code. */
  _online(b) {
    const g = this.g, h = this.h, O = g.online, again = () => { if (this.ui.tab === 'online' && g.ui?.open === 'menu') this.ui.renderMenu(); }, row = (...x) => h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0' }, ...x), on = O.state === 'on';
    O.onChange = again;
    b.append(h('h3', {}, 'Play online'), h('p', { class: 'muted' }, on ? (O.room ? `You are in room ${O.room} as ${O.name}. Friends join with the same code.` : `You are in the shared world as ${O.name}.`) : O.state === 'joining' ? 'Joining…' : O.again || O.bootJoin ? (O.why ? O.why + ' Retrying automatically…' : 'Reconnecting…') : O.why || 'See other players\' heroes fly over the same real Earth. Free, no account.'));
    if (O.state === 'off') { const box = h('input', { type: 'text', maxlength: 8, placeholder: 'Room code', 'aria-label': 'Room code', autocapitalize: 'characters', style: 'width:130px;padding:9px;border-radius:8px;border:1px solid #4a659c;background:#0d1830;color:#fff;text-transform:uppercase' }), go = (r) => { O.start(r); };
      if (O.want) b.append(row(h('button', { onclick: () => O.stop() }, 'Cancel reconnect')));
      b.append(row(h('button', { onclick: () => go('') }, 'Join the shared world')), row(box, h('button', { onclick: () => { const c = box.value.trim().toUpperCase(); if (/^[A-Z0-9]{4,8}$/.test(c)) go(c); else this.ui.toast('A room code is 4 to 8 letters or numbers', 3); } }, 'Join a room'), h('button', { onclick: () => go(Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('')) }, 'Make a new room'))); }
    else b.append(row(h('button', { onclick: () => { O.stop(); } }, 'Leave'), on ? h('button', { onclick: () => { O._send(['r']); } }, 'Who is playing?') : null));
    if (on && O.roster) b.append(...(O.roster.length ? O.roster.map(([id, name, lat, lon, type]) => row(h('span', {}, `${name} (${ARCHETYPE[type]?.name ?? 'Hero'})`), h('button', { onclick: () => { g.teleport(lat, lon, 400); g.ui.setOpen(null); } }, 'Fly to them'))) : [h('p', { class: 'muted' }, 'Nobody else is on right now.')]));
    b.append(h('p', { class: 'muted' }, 'The shared world: up to 80 heroes. Others see your hero, what it does and a made-up codename, never the name you typed. There is no chat, only set phrases, and nobody can knock down buildings in your city. In a private room (up to 12) friends see your hero\'s name, and buildings that fall, fall for everyone there and stay down in your own save. Missions, crimes, traffic and saves are your own. Nothing about you is stored.'));
  }

  /** Story missions: one per villain, across real cities. Start one, see where it stands, or give it up. */
  _missions(b) {
    const g = this.g, h = this.h, A = g.arcs; if (!A) return;
    const P = g.plot; if (P) { const c = P.step, lit = P.s.on, names = CHAPTERS.map((q, i) => h('span', { style: `opacity:${i <= (c?.chapter ?? 99) ? 1 : 0.35};margin-right:8px;white-space:nowrap` }, `${i < (c?.chapter ?? 99) ? '✓' : i === c?.chapter ? '▸' : '·'} ${i <= (c?.chapter ?? 99) ? q.title : '…'}`));
      b.append(h('h3', {}, 'Main story: The Meridian Line'), h('div', { style: 'padding:10px;border:1px solid #c9a227;border-radius:10px;margin-bottom:12px' }, h('div', {}, c ? h('b', {}, `${c.title}: `) : h('b', {}, 'Finished. '), c ? P.text() : P.calm ? 'You left the last stone standing.' : 'You let the world move.'), h('div', { class: 'muted', style: 'font-size:12px;margin:6px 0;line-height:1.7' }, ...names),
        c ? h('div', {}, h('button', { onclick: () => { if (c.kind === 'choice' && lit) { this.ui.tab = 'phone'; this.ui.renderMenu(); return; } P.begin(); g.ui.setOpen(null); } }, lit ? (c.kind === 'choice' ? 'Answer on the phone' : 'Show me the way') : P.s.i ? 'Carry on' : 'Begin'), ' ', lit ? h('button', { onclick: () => { P.pause(); this.ui._again(); } }, 'Set aside') : null) : null)); }
    const cur = A.active(); b.append(h('h3', {}, 'Villain missions'), h('div', { class: 'muted' }, 'Each mission follows one villain through a real city: meet a contact, track down what the villain left behind, then stop them. Finishing one gives a skill point.'));
    const confirm = (event, label, action) => {
      if (event.target.dataset.confirm !== 'yes') {
        event.target.dataset.confirm = 'yes'; event.target.textContent = label; return;
      }
      action();
    };
    if (cur) {
      const c = A.current(), paused = g.nav?.to?.source !== 'story' || g.ui.trackedRescue != null;
      b.append(h('div', { style: 'margin:10px 0;padding:10px;border:1px solid #c9a227;border-radius:10px' },
        h('b', {}, c.title), h('div', {}, c.text),
        paused ? h('p', {class:'muted'}, 'Mission progress is saved. Select Show me the way to return to its route.') : null,
        h('div', { style: 'margin-top:6px' },
          h('button', { onclick: () => { A._guide(); g.save?.(); g.ui.setOpen(null); } }, 'Show me the way'), ' ',
          h('button', { onclick: e => confirm(e, 'Confirm give up (progress lost)', () => { A.abandon(); this.ui._again(); }) }, 'Give up'))));
    }
    for (const a of A.list()) {
      const V = VILLAIN[a.villain], state = a.done ? 'Done' : a.active ? 'In progress' : a.locked ? 'Villain locked away' : '';
      b.append(h('div', { style: 'margin:8px 0;padding:8px 10px;background:rgba(255,255,255,.04);border-radius:9px' },
        h('div', {}, h('b', {}, a.title), ` · ${V.name} · ${V.city}`, state ? h('span', { class: 'muted' }, ` · ${state}`) : ''),
        h('div', { style: 'font-size:13px;opacity:.85' }, `${a.contact.name}, ${a.contact.role}, needs you at ${a.place}. ${V.power}.`),
        !a.active && !a.locked ? h('button', { style: 'margin-top:5px', onclick: e => {
          const start = () => { A.start(a.villain); g.ui.setOpen(null); };
          if (cur) confirm(e, 'Confirm switch (current progress lost)', start); else start();
        } }, cur ? 'Switch mission' : a.done ? 'Play again' : 'Start') : ''));
    }
  }

  /** Discoveries found, and rumours of the rest. */
  _secrets(b, h) {
    const st = this.g.state.secrets || {}, found = SECRETS.filter((s) => st[s.id]), left = SECRETS.filter((s) => !st[s.id]);
    b.append(h('h3', {}, `Discoveries (${found.length} of ${SECRETS.length})`));
    for (const s of found) b.append(h('div', { style: 'margin:6px 0' }, h('b', {}, s.name), h('div', { style: 'font-size:13px;opacity:.85' }, s.lore)));
    if (left.length) { b.append(h('div', { class: 'muted', style: 'margin-top:8px' }, 'Rumours:')); for (const s of left.slice(0, 5)) b.append(h('div', { style: 'font-size:13px;opacity:.75;margin:3px 0' }, `· ${s.hint}`)); }
  }

  /** The hero type's skill tree: three branches, learned with points (from deeds) and mastery (from use). */
  _skills(b) {
    const g = this.g, h = this.h, K = g.kits; if (!K) return; const a = K.a, s = K.skills.of(a.id), T = TREES[a.id], need = xpForLevel(s.level);
    b.append(h('h3', {}, `${K.char?.name || a.name} · level ${s.level}`),
      h('div', { class: 'muted' }, `${Math.floor(s.xp)} / ${need} experience to the next level · ${s.points} skill point${s.points === 1 ? '' : 's'} to spend. Experience comes from rescues, catches, fires put out and threats stopped. Using a power is how you master it.`),
      h('div', { class: 'bar', style: 'margin:8px 0 4px;height:6px' }, h('i', { style: `width:${Math.min(100, (s.xp / need) * 100)}%;background:#f0c24b` })),
      h('p', { class: 'muted', style: 'margin:6px 0 12px' }, `${a.resource.name}: ${a.resource.how}`));
    b.append(h('p', {}, g.training?.current() ? h('button', { onclick: () => { g.training.skip(); this.g.ui?.renderMenu?.(); } }, 'Skip training') : h('button', { onclick: () => { g.training?.restart(); this.g.ui?.renderMenu?.(); } }, `Replay ${a.name} training`)));
    const grid = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px' });
    T.forEach((br, bi) => {
      const uses = Math.floor(s.uses[bi] || 0), next = MASTERY.find((m) => m > uses);
      const col = h('div', { style: 'background:rgba(255,255,255,.04);border-radius:12px;padding:10px' }, h('b', {}, br.name), h('div', { class: 'muted', style: 'font-size:12px;margin:2px 0 8px' }, next ? `Mastery ${uses} / ${next} uses` : `Mastered (${uses} uses)`));
      br.skills.forEach((k, ki) => {
        const have = s.have.includes(k.id), why = K.skills.blocked(a.id, k.id);
        const node = h('div', { style: `border:1.5px solid ${have ? '#f0c24b' : why ? 'rgba(255,255,255,.12)' : '#7fd6ff'};border-radius:10px;padding:8px;margin-top:${ki ? 8 : 0}px;opacity:${have || !why ? 1 : 0.6};position:relative` },
          h('b', { style: 'font-size:13px' }, `${have ? '✓ ' : ''}${k.name}`), h('div', { style: 'font-size:12px;opacity:.85;margin:2px 0 4px' }, k.desc));
        if (!have) node.append(why ? h('div', { class: 'muted', style: 'font-size:11px' }, why) : h('button', { onclick: () => { if (K.learn(k.id)) { g.ui?.toast?.(`Learned ${k.name}`, 2.5); this.g.ui?.renderMenu?.(); } } }, 'Learn (1 point)'));
        col.append(node);
      });
      grid.append(col);
    });
    b.append(grid);
    // the long road: three paths, one at a time
    const at = s.path ?? { k: null, step: 0 }; b.append(h('h3', { style: 'margin-top:18px' }, 'Your path'), h('div', { class: 'muted', style: 'margin-bottom:8px' }, `From level ${PATH_LEVELS[0]}, choose who you are becoming. One path at a time. You can leave it and take the points back.`));
    const road = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px' });
    pathsOf(a.id).forEach((p, k) => {
      const on = at.k === k, off = at.k !== null && !on, box = h('div', { style: `background:${on ? 'rgba(240,194,75,.12)' : 'rgba(255,255,255,.04)'};border:1.5px solid ${on ? '#f0c24b' : 'transparent'};border-radius:12px;padding:10px;opacity:${off ? 0.5 : 1}` }, h('b', {}, p.title), h('div', { class: 'muted', style: 'font-size:12px;margin:2px 0 8px' }, p.role));
      p.steps.forEach((q, i) => { const have = on && i < at.step; box.append(h('div', { style: `font-size:12px;margin:5px 0;opacity:${have || (i === (on ? at.step : 0) && !off) ? 1 : 0.6}` }, h('b', {}, `${have ? '✓ ' : ''}${q.name}`), ` · level ${PATH_LEVELS[i]}. ${q.desc}`)); });
      if (!off && !(on && at.step >= PATH_LEVELS.length)) { const why = K.skills.pathBlocked(a.id, k); box.append(why ? h('div', { class: 'muted', style: 'font-size:11px' }, why) : h('button', { onclick: () => { if (K.skills.walk(a.id, k)) { K.refresh(); g.save?.(); g.ui?.toast?.(`${p.title}: ${p.steps[on ? at.step : 0].name}`, 2.5); this.g.ui?.renderMenu?.(); } } }, on ? 'Next step (1 point)' : 'Take this path (1 point)')); }
      if (on) box.append(h('button', { style: 'margin-left:6px', onclick: () => { K.skills.leavePath(a.id); K.refresh(); g.save?.(); this.g.ui?.renderMenu?.(); } }, 'Leave path')); road.append(box);
    }); b.append(road);
  }

  update(dt) {
    const g = this.g, H = g.heroics, h = this.h; this.t -= dt; if (!H) return;
    const name=(this.ui.place||'').split(', ')[0]||'Here';
    if (this.t <= 0 || this.place!==name) {
      this.place=name;this.t = 0.25; const s = H.status();
      this.line.textContent = `${name}: ${s.word} (${Math.round(s.wellbeing)}) · ${s.solarWord}${g.state.hero.energy > 100 ? ' · OVERCHARGED' : ''} · Care: ${s.careWord}`;
      const al = s.alert, cat = s.cat, hero = g.state.hero;
      if (cat) {
        const K = KINDS[cat.kind], n = H.cat.nearest({ lat: hero.lat, lon: hero.lon, alt: g.fs.y });
        this.alertT.textContent = `${cat.training ? 'REHEARSAL · ' : ''}${K.name} · ${cat.target.name} · ${fmtT(cat.t)} left`;
        this.alertS.textContent = n ? `${cat.kind === 'asteroid' ? 'Asteroid' : 'Nearest anchor node'} ${fmtD(n.d)} away, ${fmtD(n.alt)} up. ${cat.kind === 'asteroid' ? (cat.contact ? (H.pushing ? 'PUSHING — keep going!' : 'In contact: fly into it!') : 'Climb and meet it.') : `Ram it above 150 m/s. ${cat.nodes.filter((q) => q.hp <= 0).length}/5 broken.`}` : '';
        this.alertBar.style.width = `${Math.round(cat.progress * 100)}%`; this.alertEl.style.display = 'block';
      } else if (al && !al.engaged) {
        const V = VILLAIN[al.id], km = haversine(hero.lat, hero.lon, al.lat, al.lon) / 1000;
        this.alertT.textContent = `NATIONAL ALERT · ${V.name} · ${V.city}`; this.alertS.textContent = `${Math.round(km).toLocaleString()} km away · ${fmtT(al.t)} left · ${V.power}. Open the map (M) to fly there.`;
        this.alertBar.style.width = `${Math.round(100 * al.t / ALERT_SECONDS)}%`; this.alertEl.style.display = 'block';
      } else this.alertEl.style.display = 'none';
      const ch = H.story.s.choices; this.decide.style.display = ch.length && !this.ui.open ? 'block' : 'none';
      if (ch.length) this.decide.textContent = `Decision waiting: ${ch[0].title} (J)`;
      this.caption.style.display = H.subtitle && !this.ui.open ? 'block' : 'none'; this.caption.textContent = H.subtitle;
    }
  }

  drawMap(c, P) {
    const H = this.g.heroics; if (!H) return;
    c.font = '11px system-ui';
    const al = H.villains.alert; if (al) { const [x, y] = P(al.lat, al.lon), V = VILLAIN[al.id]; c.fillStyle = '#ff3b5c'; c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 4 : 10, a = (k / 10) * Math.PI * 2 - Math.PI / 2; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); c.fillText(`${V.name} · ${V.city}`, x + 12, y + 4); }
    const cat = H.cat.active; if (cat) { const [x, y] = P(cat.target.lat, cat.target.lon); c.strokeStyle = '#c28bff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 14, 0, 7); c.stroke(); c.fillStyle = '#c28bff'; c.fillText(`${KINDS[cat.kind].name} · ${cat.target.name}`, x + 16, y + 4); }
    for (const e of H.live.events) { const [x, y] = P(e.lat, e.lon); c.fillStyle = '#ff9f1c'; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); c.fillText(`${e.title} (${e.source})`, x + 6, y - 4); }
  }

  _threats(b) {
    const g = this.g, H = g.heroics, h = this.h, A = ACTS[H.story.act - 1];
    b.append(h('div', { class: 'row' }, h('b', {}, A.name), h('span', { style: 'opacity:.85' }, ` ${kitWords(A.goal, this.g.kits?.a)}`)));
    b.append(h('p', { style: 'opacity:.85;margin:6px 0' }, 'Trouble comes in six sizes. Small crimes happen all the time; the bigger the threat, the rarer it is. World-ending events can happen at most once a week of real time, and only in Act 3. Rehearse any of them in your fortress training room: the real thing, with no consequences.'));
    const t = h('table', { style: 'width:100%;border-collapse:collapse;font-size:13px' }, h('tr', {}, ...['', 'Threat', 'About every', 'Next possible', 'So far', ''].map((x) => h('th', { style: 'text-align:left;padding:4px;border-bottom:1px solid #334' }, x))));
    for (const r of H.ladderRows()) t.append(h('tr', {}, h('td', { style: 'padding:4px' }, `${r.tier}`), h('td', { style: 'padding:4px' }, h('b', {}, r.name), h('div', { style: 'opacity:.75;font-size:12px' }, r.blurb)), h('td', { style: 'padding:4px' }, r.tier === 6 ? 'a week at most' : `${r.every} of play`), h('td', { style: 'padding:4px' }, r.next), h('td', { style: 'padding:4px' }, String(r.count)), h('td', { style: 'padding:4px' }, h('button', { onclick: () => { this.ui.setOpen(null); H.rehearse(r.tier); } }, 'Rehearse'))));
    b.append(h('div',{class:'table-scroll',tabindex:'0',role:'region','aria-label':'Threat schedule'},t));
    const worst = H.wellbeing.worst(5);
    b.append(h('h3', {}, 'Neighbourhoods'), h('p', { style: 'opacity:.85;margin:4px 0' }, 'Each neighbourhood has a wellbeing score. Disasters, losses and your own damage lower it; rescues, clean catches and patrols (flying low and slow over it) raise it. Hurting places see more street crime.'));
    b.append(worst.length ? h('div', {}, ...worst.map((w) => h('div', { class: 'row' }, h('span', {}, `${w.word} (${Math.round(w.w)})`), h('span', { style: 'opacity:.7' }, ` around ${w.id.split(',').map((v) => (v / 100).toFixed(2)).join(', ')}`)))) : h('div', { style: 'opacity:.75' }, 'Everywhere you have been is doing fine.'));
    b.append(h('h3', {}, 'Villains'), h('div', {}, ...VILLAINS.map((V) => { const r = H.villains.s.roster[V.id]; return h('div', { class: 'row' }, h('b', { style: 'min-width:120px' }, V.name), h('span', { style: 'opacity:.85' }, ` ${V.city} · ${V.power} · ${({ free: r.defeats ? 'at large again' : 'at large', held: 'beaten, awaiting your decision', jailed: 'in federal custody', vault: 'in your vault' })[r.status]}${r.power ? ` · stronger (${r.power})` : ''}`)); })));
  }

  _phone(b) {
    const g = this.g, H = g.heroics, h = this.h, S = H.story.s; H.unread = 0;
    for (const c of [...S.choices]) b.append(h('div', { class: 'box', style: 'position:static;margin:6px 0;border-color:#e0b040' }, h('b', {}, c.title), h('p', { style: 'margin:4px 0' }, c.text), h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, ...c.options.map((o) => h('button', { onclick: () => { const r = H.choose(c.id, o.id); if (r) this.ui.toast(r, 6); this.ui.renderMenu(); } }, o.label)))));
    b.append(h('h3', {}, 'Your secret'), h('div', { class: 'row' }, h('span', {}, S.exposed ? 'Your identity is public.' : `Rosa Vance's suspicion: ${Math.round(S.suspicion)}%`)), h('div', { class: 'bar', style: 'max-width:300px' }, h('i', { style: `width:${S.exposed ? 100 : S.suspicion}%;background:#e0b040` })));
    b.append(h('p', { style: 'opacity:.8;margin:4px 0' }, 'It rises when people see you change (K), when you walk out of shifts, and when you are always near the action while on the clock. It fades over time.'));
    if (!S.exposed) b.append(h('button', { onclick: () => { this.ui.toast(H.story.cover() ? 'You spend an hour very publicly being yourself. Suspicion drops.' : 'You did that recently. Try again later.', 4); this.ui.renderMenu(); } }, 'Be seen in public as yourself'));
    b.append(h('h3', {}, 'Messages'));
    b.append(S.inbox.length ? h('div', {}, ...S.inbox.slice(0, 20).map((m) => h('div', { class: 'row' }, h('b', { style: 'min-width:110px' }, m.name), h('span', {}, m.text)))) : h('div', { style: 'opacity:.75' }, 'No messages yet.'));
    b.append(h('h3', {}, 'People'), h('div', {}, ...Object.entries(CAST).map(([k, c]) => h('div', { class: 'row' }, h('b', { style: 'min-width:110px' }, c.name), h('span', { style: 'opacity:.85' }, `${c.role} · ${S.mood[k] > 20 ? 'warm toward you' : S.mood[k] < -20 ? 'upset with you' : 'neutral'}`)))));
  }

  _powers(b) {
    const g = this.g, H = g.heroics, h = this.h, R = H.restraint.s, s = H.status();
    { const KA0 = g.kits?.a; if (KA0 && (KA0.id === 'arcanist' || KA0.id === 'blink') && !g.space?.active) b.append(h('p', {}, h('button', { onclick: () => { g.ui?.setOpen?.(null); g.space?.portalUp(); } }, KA0.id === 'arcanist' ? 'Open a portal to space' : 'Blink up to orbit'))); }
    if (g.kits?.a?.space && !g.space?.active) b.append(h('p', { class: 'muted', style: 'margin:4px 0' }, `Space: ${g.kits.a.space.how}`));
    b.append(h('p', { style: 'opacity:.85;margin:4px 0' }, 'Your powers grow by being used well. Each level adds 6% to that power, up to level 10.'));
    const KA = g.kits?.a, rename = { heat: KA?.labels.primary, freeze: KA?.labels.secondary, flight: KA && MOVE_WORD[KA.id] };
    for (const r0 of H.growth.rows()) { if (KA && KA.id !== 'paragon' && r0.id === 'hearing') continue; const r = { ...r0, name: (KA && KA.id !== 'paragon' && rename[r0.id]) || r0.name }; b.append(h('div', { class: 'row' }, h('b', { style: 'min-width:130px' }, `${r.name} ${r.level}`), h('div', { class: 'bar', style: 'width:160px;display:inline-block' }, h('i', { style: `width:${r.need ? Math.round(100 * r.xp / r.need) : 100}%;background:#46d6ff` })), h('span', { style: 'opacity:.75;margin-left:8px' }, `+${r.bonus}% · ${r.how}`))); }
    b.append(h('h3', {}, 'Sunlight'), h('p', { style: 'margin:4px 0' }, `Right now: ${s.solarWord} (recharge ×${s.solar.toFixed(2)}). You run on the sun: energy comes back fastest in clear midday light, slowly at night and under cloud. Above the clouds (3 km) the sky is always clear. In orbit, in sunlight, you overcharge up to 150 energy: faster flight while it lasts.`));
    b.append(h('h3', {}, 'Restraint'), h('p', { style: 'margin:4px 0' }, `Care: ${s.careWord} (${Math.round(s.care)}). Clean catches ${R.clean} · rough ${R.rough} · lethal ${R.lethal} · sonic booms over people ${R.boom}.`), h('p', { style: 'opacity:.8;margin:4px 0' }, 'Reach people at under 18 m/s and nobody is hurt; up to 45 m/s they are injured; faster than that kills. Catch falling people while matching their speed (under 12 m/s difference). Stay below Mach 1 low over the city.'));
    this._secrets(b, h);
  }

  options(b, row) {
    const H = this.g.heroics, o = H.opts, h = this.h;
    const tog = (key, label, note) => b.append(h('label', { class: 'row', style: 'display:flex;gap:8px;align-items:flex-start;margin:6px 0' }, Object.assign(h('input', { type: 'checkbox' }), { checked: !!o[key], onchange: (e) => { o[key] = e.target.checked; H.applyOptions(); } }), h('span', {}, h('b', {}, label), h('div', { style: 'opacity:.75;font-size:12px' }, note))));
    b.append(h('h3', {}, 'Photo mode'), h('button', { onclick: () => { this.ui.setOpen(null); this.g.photo?.toggle(true); } }, 'Open photo mode (P)'));
    b.append(h('h3', {}, 'Accessibility and live data'));
    tog('reduceMotion', 'Reduce motion', 'No camera shake or speed streaks, gentler field-of-view change at speed.');
    tog('captions', 'Captions for super-hearing', 'While listening (V), show what you hear, how far, and which way.');
    tog('colorSafe', 'Colour-blind safe markers', 'Emergency markers in orange and blue instead of red and green.');
    if (o.rumble === undefined) o.rumble = true; tog('rumble', 'Controller rumble', 'Vibration on big hits and sonic booms (controllers that support it).');
    tog('liveEarth', 'Live Earth (real events)', 'Real earthquakes (USGS), wildfires, volcanoes and tropical storms (NASA EONET) and US weather warnings (National Weather Service) become relief missions where they are happening. Checked every 10 minutes while online. These are real events that may be hurting real people.');
  }
}
