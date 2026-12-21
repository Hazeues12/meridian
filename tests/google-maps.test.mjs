import test from 'node:test';
import assert from 'node:assert/strict';
import {coordinateText,mapsURL,embedMapsURL,validEmbedKey} from '../src/ui/google-maps.js';
import {googleMapsPanel,openGoogleMapsViewer} from '../src/ui/google-maps-panel.js';

const origin={lat:40.758,lon:-73.9855}, tokyo={lat:35.6762346,lon:139.6503};
function assertParams(url,path,expected){
  const u=new URL(url);
  assert.equal(u.origin,'https://www.google.com');
  assert.equal(u.pathname,path);
  assert.deepEqual(Object.fromEntries(u.searchParams),expected);
}
test('public Google links use documented no-key map, satellite, Street View and directions URLs',()=>{
  assertParams(mapsURL('map',tokyo),'/maps/search/',{api:'1',query:'35.676235,139.6503'});
  assertParams(mapsURL('satellite',tokyo),'/maps/@',{api:'1',map_action:'map',center:'35.676235,139.6503',zoom:'16',basemap:'satellite'});
  assertParams(mapsURL('street',tokyo),'/maps/@',{api:'1',map_action:'pano',viewpoint:'35.676235,139.6503'});
  assertParams(mapsURL('directions',tokyo,origin),'/maps/dir/',{api:'1',origin:'40.758,-73.9855',destination:'35.676235,139.6503',travelmode:'driving'});
  assert.equal(mapsURL('directions',origin,origin),null);
});

test('map helpers never interpret coordinates, keys or paths as other hostnames',()=>{
  const key='TEST_KEY_TEST_KEY_TEST_KEY_TEST_KEY_001';
  assert.equal(coordinateText({lat:0,lon:-180}),'0,-180');
  for(const point of [null,{lat:91,lon:0},{lat:0,lon:181},{lat:'0&redirect=https://example.org',lon:1},{lat:NaN,lon:0},{lat:0,lon:Infinity}]){
    assert.equal(mapsURL('map',point),null);
    assert.equal(embedMapsURL('map',point,key),null);
  }
  assert.equal(mapsURL('https://example.org',tokyo),null);
  assert.equal(embedMapsURL('directions',tokyo,key),null);
  assert.equal(validEmbedKey(key+'&bad=1'),false);
  assert.equal(embedMapsURL('map',tokyo,''),null);
  assertParams(embedMapsURL('map',tokyo,key),'/maps/embed/v1/view',{key,center:'35.676235,139.6503',zoom:'16',maptype:'roadmap'});
  assertParams(embedMapsURL('satellite',tokyo,key),'/maps/embed/v1/view',{key,center:'35.676235,139.6503',zoom:'16',maptype:'satellite'});
  assertParams(embedMapsURL('street',tokyo,key),'/maps/embed/v1/streetview',{key,location:'35.676235,139.6503'});
});

const el=(tag,props={},...children)=>{
  const e={tag,props,children:[],value:'',listeners:{},addEventListener(k,fn){this.listeners[k]=fn;},
    append(...kids){for(const child of kids){child.parent=this;this.children.push(child);}},
    replaceChildren(...kids){this.children=[];this.append(...kids);},
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);},
    scrollIntoView(){},focus(){}};
  e.append(...children.flat().filter(c=>c&&typeof c==='object'));
  e.text=children.filter(c=>typeof c==='string').join(' ');
  return e;
};
function find(n,p){return p(n)?n:n.children.map(k=>find(k,p)).find(Boolean);}
const btn=(n,label)=>find(n,o=>o.tag==='button'&&o.text===label);
test('changing a comparison target creates links, not requests or embeds',()=>{
  let target=null;
  const p=googleMapsPanel(el,origin,{onTargetChange:a=>{target=a;}});
  assert.equal(find(p.panel,x=>x.tag==='iframe'),undefined);
  assert.equal(btn(p.panel,'Open separate Google viewer'),undefined);
  p.select(tokyo,'Tokyo');
  assert.equal(target.label,'Tokyo');
  const nav=find(p.panel,n=>n.tag==='a'&&n.text==='Driving directions');
  assert.equal(nav.props.href,mapsURL('directions',tokyo,origin));
  assert.match(nav.props.rel,/noopener/);
  assert.equal(find(p.panel,x=>x.tag==='iframe'),undefined);
});

test('Google-only dialog waits for consent and a key, and removes its iframe on close',()=>{
  const body=el('body'),before=globalThis.document,key='TEST_KEY_TEST_KEY_TEST_KEY_TEST_KEY_001';
  globalThis.document={body};
  let exited=false;
  try{
    const session={key:''};
    const exit=openGoogleMapsViewer(el,{...tokyo,label:'Tokyo'},session,()=>{exited=true;});
    const shell=body.children[0];
    assert.equal(find(shell,n=>n.tag==='iframe'),undefined);
    const input=find(shell,n=>n.tag==='input');
    for(const [name,mode] of [['Open in Google Maps','map'],['Open Satellite','satellite'],['Open Street View','street']]){
      const link=find(shell,n=>n.tag==='a'&&n.text===name);
      assert.equal(link.props.href,mapsURL(mode,tokyo));
      assert.equal(new URL(link.props.href).searchParams.has('key'),false);
    }
    input.value='invalid key?';
    btn(shell,'Use key and load map').props.onclick();
    assert.equal(find(shell,n=>n.tag==='iframe'),undefined);
    input.value=key;
    btn(shell,'Use key and load map').props.onclick();
    const frame=find(shell,n=>n.tag==='iframe');
    assert.equal(frame.props.referrerpolicy,'strict-origin-when-cross-origin');
    assert.equal(frame.props.src,embedMapsURL('map',tokyo,key));
    assert.equal(input.value,'');
    btn(shell,'Replace key').props.onclick();
    assert.equal(session.key,'');
    assert.equal(find(shell,n=>n.tag==='iframe'),undefined);
    assert.ok(find(shell,n=>n.tag==='a'&&n.text==='Open in Google Maps'));
    input.value=key;
    btn(shell,'Use key and load map').props.onclick();
    btn(shell,'Forget key').props.onclick();
    assert.equal(session.key,'');
    assert.equal(find(shell,n=>n.tag==='iframe'),undefined);
    exit();
    assert.ok(exited&&body.children.length===0);
  }finally{
    if(before===undefined)delete globalThis.document;else globalThis.document=before;
  }
});
