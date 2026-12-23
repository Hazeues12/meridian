// The character creator shown at start-up (and from the menu): pick a hero type, name it, choose its colours.
// The hero stands in front of the camera and turns slowly so every change shows on the real model.
import { TOUCH } from '../core/device.js';
import { ARCHETYPES, ARCHETYPE, ensureCharacter } from '../hero/archetypes.js';

const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const pick = (cls, list, now) => list.map(([v, label]) => `<div><button class="pick-${cls}" data-v="${v}" aria-pressed="${now === v}" style="width:100%;padding:9px 0;border-radius:10px;border:1.5px solid ${now === v ? '#f0c24b' : 'rgba(255,255,255,.2)'};background:rgba(255,255,255,.05);color:#fff;font:inherit;font-size:13px">${label}</button></div>`).join('');
const escapeHTML = value => String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const num = (s) => parseInt(String(s).replace('#', ''), 16);

const CSS = `
#mcreate{position:fixed;inset:0;z-index:80;display:flex;justify-content:flex-end;pointer-events:none;font:14px/1.4 system-ui,sans-serif;color:#f2f6ff}
#mcreate .panel{pointer-events:auto;width:min(440px,100%);height:100%;overflow-y:auto;background:linear-gradient(90deg,rgba(6,10,20,.55),rgba(6,10,20,.92) 18%);padding:22px 22px 110px;box-sizing:border-box;-webkit-overflow-scrolling:touch}
#mcreate h1{font-size:24px;margin:0 0 2px;letter-spacing:.02em}#mcreate .sub{opacity:.7;margin:0 0 16px;font-size:13px}
#mcreate .grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:14px}
#mcreate .card{border:1.5px solid rgba(255,255,255,.14);border-radius:12px;padding:9px 8px;background:rgba(255,255,255,.04);cursor:pointer;text-align:left;color:inherit;font:inherit;min-height:62px}
#mcreate .card b{display:block;font-size:13.5px}#mcreate .card span{font-size:11px;opacity:.7;line-height:1.25;display:block}
#mcreate .card.on{border-color:#f0c24b;background:rgba(240,194,75,.14)}
#mcreate .sw{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:3px;vertical-align:-1px}
#mcreate .about{background:rgba(255,255,255,.05);border-radius:12px;padding:12px;margin-bottom:14px;font-size:13px}
#mcreate .about .k{opacity:.75;font-size:12px;margin-top:8px}
#mcreate label{display:block;font-size:12px;opacity:.8;margin:12px 0 5px}
#mcreate input[type=text]{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.35);color:#fff;font:inherit;font-size:16px}
#mcreate .cols{display:flex;gap:10px}#mcreate .cols>div{flex:1;text-align:center;font-size:11px;opacity:.85}
#mcreate input[type=color]{width:100%;height:40px;border:none;border-radius:10px;background:none;padding:0;cursor:pointer}
#mcreate .row{display:flex;align-items:center;gap:8px;margin-top:12px;font-size:13px}
#mcreate .go{position:fixed;right:22px;bottom:20px;width:min(396px,calc(100% - 44px));padding:15px;border:none;border-radius:14px;background:#f0c24b;color:#141414;font:700 16px system-ui,sans-serif;cursor:pointer;pointer-events:auto;box-shadow:0 6px 24px #0008}
#mcreate .panel::after{content:'';position:fixed;right:0;bottom:0;width:min(440px,100%);height:96px;background:linear-gradient(180deg,rgba(6,10,20,0),rgba(6,10,20,.96) 45%);pointer-events:none}
#mcreate .note{font-size:11px;opacity:.55;margin-top:14px}
@media (max-width:620px){#mcreate .panel{align-self:flex-end;height:63%;background:linear-gradient(180deg,rgba(6,10,20,0) 0,rgba(6,10,20,.8) 28px,rgba(6,10,20,.92) 40%);padding-top:26px}
#mcreate .grid{grid-template-columns:1fr 1fr 1fr}#mcreate .card span{display:none}#mcreate .card{min-height:0;padding:9px 6px;text-align:center}}
`;

export class Creator {
  constructor(game) { this.g = game; this.open = false; this.spin = 0; }

  show() {
    const g = this.g;
    this.draft = ensureCharacter(g.state.character);
    if (!this.el) {
      const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
      this.el = document.createElement('div'); this.el.id = 'mcreate'; this.el.dataset.ui = '1'; document.body.append(this.el); // data-ui: clicks here never grab the mouse for the game
    }
    this.el.style.display = ''; this.open = true; for (const id of ['mhud', 'mtouch']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } // the creator alone on screen
    this._render(); g.kits?.apply(this.draft);
  }

  _render() {
    const top = this.el.querySelector('.panel')?.scrollTop ?? 0; queueMicrotask(() => { const p = this.el.querySelector('.panel'); if (p) p.scrollTop = top; }); // stay where you were in the list
    const d = this.draft, a = ARCHETYPE[d.archetype];
    this.el.innerHTML = `<div class="panel"><h1>Create your hero</h1><p class="sub">Choose what kind of hero you are. You can change this later from Menu → Options. ${TOUCH?'After starting, use the left stick and drag the open screen to look around. Open Map to travel, or Menu → Controls for training.':'After starting, use WASD or arrow keys to move. Open M for the map or Tab → Controls for training.'}</p>
      <div class="about"><b>${a.name}: ${a.kind}</b><br>${a.blurb}${TOUCH ? '' : `<div class="k">${a.controls}</div>`}</div>
      <div class="grid">${ARCHETYPES.map((x) => `<button class="card${x.id === d.archetype ? ' on' : ''}" data-id="${x.id}"><b><i class="sw" style="background:${hex(x.colors.suit)}"></i>${x.name}</b><span>${x.kind}</span></button>`).join('')}</div>
      <label for="mcname">Hero name</label><input id="mcname" type="text" maxlength="24" value="${escapeHTML(d.name)}">
      <label>Colours</label><div class="cols"><div><input type="color" data-c="suit" value="${hex(d.colors.suit)}">Suit</div><div><input type="color" data-c="accent" value="${hex(d.colors.accent)}">Trim</div><div><input type="color" data-c="cape" value="${hex(d.colors.cape)}">Cape</div></div>
      <div class="row"><input id="mccape" type="checkbox" ${d.cape ? 'checked' : ''}><label for="mccape" style="margin:0;opacity:1">Wear a cape</label></div>
      <label>Skin</label><div class="cols">${[0xf3d2b8, 0xe0ac86, 0xc68a5e, 0x9c6640, 0x6e4428, 0x4a2c18].map((t) => `<div><button class="skin" data-skin="${t}" style="width:100%;height:34px;border-radius:10px;border:2px solid ${d.skin === t ? '#f0c24b' : 'transparent'};background:${hex(t)}"></button></div>`).join('')}</div>
      <label>Hair</label><div class="cols"><div><input type="color" data-h="hair" value="${hex(d.hair)}"></div>${pick('cut', [['auto', 'Default'], ['hair', 'Swept'], ['crop', 'Cropped'], ['long', 'Long'], ['spiky', 'Spiky']], d.hairCut)}</div>
      <label>Body</label><div class="cols">${pick('body', [['a', 'Broad'], ['b', 'Curved']], d.body)}</div>
      <label>Build</label><div class="cols">${['slim', 'athletic', 'heavy'].map((b) => `<div><button class="build" data-build="${b}" style="width:100%;padding:9px 0;border-radius:10px;border:1.5px solid ${d.build === b ? '#f0c24b' : 'rgba(255,255,255,.2)'};background:rgba(255,255,255,.05);color:#fff;font:inherit">${b[0].toUpperCase() + b.slice(1)}</button></div>`).join('')}</div>
      <label for="mcheight">Height: <span id="mchv">${Math.round(1.88 * d.height * 100)} cm</span></label><input id="mcheight" type="range" min="0.88" max="1.12" step="0.01" value="${d.height}" style="width:100%">
      <p class="note">Every hero here is an original character.</p></div>
      <button class="go">Start as ${escapeHTML(d.name)}</button>`;
    this.el.querySelectorAll('.card').forEach((b) => b.onclick = () => { // a new type brings its own default name and colours
      const keepName = d.name !== ARCHETYPE[d.archetype].name;
      this.draft = ensureCharacter({ archetype: b.dataset.id, name: keepName ? d.name : undefined, skin: d.skin, hair: d.hair, hairCut: d.hairCut, body: d.body, build: d.build, height: d.height }); this._render(); this.g.kits?.apply(this.draft);
    });
    this.el.querySelector('#mcname').oninput = (e) => { this.draft.name = e.target.value.slice(0, 24) || a.name; this.el.querySelector('.go').textContent = 'Start as ' + this.draft.name; };
    this.el.querySelectorAll('input[type=color]').forEach((i) => i.oninput = () => { this.draft.colors[i.dataset.c] = num(i.value); this.g.kits?.apply(this.draft); });
    this.el.querySelectorAll('.skin').forEach((b) => b.onclick = () => { this.draft.skin = +b.dataset.skin; this._render(); this.g.kits?.apply(this.draft); });
    for (const [cls, key] of [['cut', 'hairCut'], ['body', 'body']]) this.el.querySelectorAll('.pick-' + cls).forEach((b) => b.onclick = () => { this.draft[key] = b.dataset.v; this._render(); this.g.kits?.apply(this.draft); });
    this.el.querySelectorAll('.build').forEach((b) => b.onclick = () => { this.draft.build = b.dataset.build; this._render(); this.g.kits?.apply(this.draft); });
    this.el.querySelector('[data-h="hair"]').oninput = (e) => { this.draft.hair = num(e.target.value); this.g.kits?.apply(this.draft); };
    this.el.querySelector('#mcheight').oninput = (e) => { this.draft.height = +e.target.value; this.el.querySelector('#mchv').textContent = `${Math.round(1.88 * this.draft.height * 100)} cm`; this.g.kits?.apply(this.draft); };
    this.el.querySelector('#mccape').onchange = (e) => { this.draft.cape = e.target.checked; this.g.kits?.apply(this.draft); };
    this.el.querySelector('.go').onclick = () => this.finish();
  }

  finish() {
    const g = this.g; this.draft.created = true;
    g.kits?.apply(ensureCharacter(this.draft)); g.state.character.created = true;
    this.open = false; this.el.style.display = 'none'; for (const id of ['mhud', 'mtouch']) { const e = document.getElementById(id); if (e) e.style.visibility = ''; }
    g.save?.();
    const L=ARCHETYPE[g.state.character.archetype].labels;
    g.ui?.toast?.(TOUCH?`${g.state.character.name} is ready. Hold ${L.primary} or ${L.secondary} to use powers; Menu → Controls for training.`:`${g.state.character.name} is ready. ${L.primary} on left mouse, ${L.secondary} on right. H opens your controls.`, 5);
  }

  /** While open: the hero hovers in front of the camera and turns. */
  step(dt) {
    const g = this.g, av = g.avatar, fs = g.fs; if (!av?.root) return;
    this.spin += dt * 0.5;
    const s = av.kitScale || 1, wide = innerWidth > 620;
    fs.yaw = this.spin; av.root.rotation.y = -this.spin; // turn the hero
    const c = g.camera, d = (wide ? 3.6 : 5.2) * s, side = wide ? 1.1 * s : 0; // on a phone the panel fills the bottom, so the hero sits in the top third
    c.position.set(fs.x + side, fs.y + 0.4 * s, fs.z + d);
    c.lookAt(fs.x + side, fs.y + (wide ? 0.25 * s : -0.3 * d), fs.z);
  }
}
