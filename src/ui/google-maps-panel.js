import {coordinateText,mapsURL,validEmbedKey,embedMapsURL} from './google-maps.js';
const setup='https://developers.google.com/maps/documentation/embed/quickstart';
const terms='https://maps.google.com/help/terms_maps/';
const privacy='https://policies.google.com/privacy';
const offsite={target:'_blank',rel:'noopener noreferrer'};

/** Game map tools only open Google's public Maps URLs. No core service is displayed here. */
export function googleMapsPanel(h,origin,{onTargetChange=()=>{},openViewer=null}={}){
  let target={...origin,label:'Current in-game position'};
  const status=h('div',{class:'muted',role:'status'});
  const pick=h('input',{type:'checkbox',onchange:()=>{
    status.textContent=pick.checked?'Tap the game map to choose a reference point without traveling.':'';
  }});
  const inText=h('b',{role:'status'}),outLinks=h('div',{class:'gmap-actions'});
  const panel=h('details',{class:'card gmap-pane'},
    h('summary',{},'Google Maps'),
    h('p',{class:'muted'},'Online reference only. Google receives the in-game coordinates you choose to open. Meridian keeps its own world data and offline map.'),
    inText,outLinks,
    h('div',{class:'gmap-actions'},
      h('button',{type:'button',onclick:()=>setTarget(origin,'Current in-game position')},'Use current in-game position'),
      h('label',{class:'gmap-pick'},pick,' Pick from game map'),
      openViewer?h('button',{type:'button',onclick:()=>openViewer(target)},'Open separate Google viewer'):null),
    status);
  panel.addEventListener('toggle',()=>{if(!panel.open)pick.checked=false;});

  function setTarget(p,label){
    const coords=coordinateText(p);if(!coords)return false;
    target={lat:p.lat,lon:p.lon,label};pick.checked=false;
    inText.textContent=label+' · '+coords.replace(',',', ');
    outLinks.replaceChildren(...[
      ['map','Open in Google Maps'],['satellite','Satellite'],['street','Street View'],['directions','Driving directions']
    ].flatMap(([id,text])=>{
      const href=mapsURL(id,target,origin);
      return href?[h('a',{class:'gmap-link',...offsite,href},text)]:[];
    }));
    status.textContent='';
    onTargetChange(target);
    return true;
  }
  setTarget(origin,'Current in-game position');
  return {panel,isPicking:()=>pick.checked,select(p,label){
    if(!setTarget(p,label))return;
    panel.open=true;
    panel.scrollIntoView({block:'nearest'});
  }};
}

/** Fully replaces the world map screen. It never reads, caches or feeds Google content into the game. */
export function openGoogleMapsViewer(h,point,session,onClose){
  let mode='map',frame=null,closed=false;
  const title=h('h2',{id:'google-viewer-title'},'Google Maps viewer');
  const status=h('div',{role:'status',class:'muted'});
  const frameBox=h('div');
  const keyField=h('input',{type:'password',placeholder:'Restricted Maps Embed API key','aria-label':'Maps Embed API key',
    autocomplete:'off',spellcheck:'false',maxlength:'100'});
  const close=h('button',{type:'button',onclick:exit},'Close Google viewer');
  const setupRow=h('div',{class:'card'},
    h('p',{},'To load Google here, use a browser key limited to the Maps Embed API and this site. Google requires a billing account for setup, but does not charge per Maps Embed request.'),
    h('p',{class:'muted'},'Your key stays in this tab’s memory and is sent only to Google when loading the viewer. Do not share it in chat.'),
    h('div',{class:'gmap-actions'},keyField,h('button',{type:'button',onclick:enable},'Use key and load map')),
    h('a',{...offsite,href:setup},'Google’s setup instructions'));
  const show=h('button',{type:'button',onclick:()=>load()},'Load Google map');
  const controls=h('div',{class:'gmap-actions'},...[
    ['map','Map'],['satellite','Satellite'],['street','Street View']
  ].map(([id,label])=>h('button',{type:'button',onclick:()=>{mode=id;load();}},label)),
    h('button',{type:'button',onclick:()=>{session.key='';keyField.value='';frame?.remove();frame=null;sync();status.textContent='The key was removed from this tab.';}},'Forget key'));
  const shell=h('section',{class:'mov gmap-only gmap-pane',role:'dialog','aria-modal':'true','aria-labelledby':'google-viewer-title',
    onkeydown:e=>{if(e.key==='Escape'){e.preventDefault();exit();}}},
    h('div',{class:'in'},h('div',{class:'gmap-top'},title,close),
      h('p',{},point.label+' · '+coordinateText(point).replace(',',', ')),
      setupRow,show,controls,status,frameBox,
      h('p',{class:'muted'},'Google Maps features and content are subject to the ',h('a',{...offsite,href:terms},'Google Maps terms'),
        ' and ',h('a',{...offsite,href:privacy},'Google Privacy Policy'),'.')));
  document.body.append(shell);
  sync();close.focus();
  return exit;

  function sync(){
    setupRow.hidden=!!session.key;
    show.hidden=!session.key||!!frame;
    controls.hidden=!session.key;
  }
  function enable(){
    if(!validEmbedKey(keyField.value)){status.textContent='Enter a valid-looking Google Maps Embed API key.';return;}
    session.key=keyField.value.trim();keyField.value='';load();
  }
  function load(){
    const src=embedMapsURL(mode,point,session.key);
    if(!src)return;
    frame=h('iframe',{title:'Google Maps live reference',referrerpolicy:'strict-origin-when-cross-origin',
      allowfullscreen:'',src});
    frameBox.replaceChildren(frame);sync();
    status.textContent='Map supplied directly by Google. If it shows an error, check the key and website restrictions. Street View coverage varies by location.';
  }
  function exit(){
    if(closed)return;
    closed=true;keyField.value='';shell.remove();onClose();
  }
}
