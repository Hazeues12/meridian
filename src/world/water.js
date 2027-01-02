import { PLANAR, PLANAR_GLSL } from './planar.js';
import { MAX_WATER_PULSES } from '../sim/water-response.js';
import { waterPalette } from '../data/aquatic-habitats.js';
import * as THREE from 'three';
import { roughFromWaves, travelVector } from '../sim/seastate.js';

// One wave field for the water shader and vessel motion, in local metres/seconds.
const SWELLS = [
  { x: .8, z: .6, wave: .096, rate: 1.12, amp: .33 },
  { x: -.28, z: .96, wave: .184, rate: 1.47, amp: .122 },
];
/** The level of the sea now, metres above its mean: one number for the shader, swimmers, ships and the shore. */
export const TIDE = { value: 0 };
export function oceanSwell(x, z, t, rough = .3) {
  const strength = .28 + 1.35 * rough;
  let height = TIDE.value, dx = 0, dz = 0;
  for (const w of SWELLS) {
    const a = (w.x * x + w.z * z) * w.wave - t * w.rate, amp = w.amp * strength;
    height += Math.sin(a) * amp;
    const slope = Math.cos(a) * amp * w.wave;
    dx += w.x * slope; dz += w.z * slope;
  }
  return { height, dx, dz };
}

// Shared with the underside of the surface. Long waves keep their phase through a dive.
export const SURFACE_SWELL_GLSL=`
 float surfaceSwell(vec2 p,float t,float r){
  return (.28+1.35*r)*(${SWELLS.map(w=>`sin(dot(p,vec2(${w.x},${w.z}))*${w.wave}-t*${w.rate})*${w.amp}`).join('+')});
 }
`;
export const waterRoughness = (windSpeed, wet) => Math.min(1, Math.max(0, windSpeed / 19 + wet * .44));

export class WaterSurface {
  constructor(sky, lowPower = false) {
    this.time = 0;
    this.roughness = .25;
    this.lowPower = lowPower;
    this.uniforms = {
      uShelfBox:{value:new THREE.Vector4()},uShelfMask:{value:null},
      uCoastRect:{value:new THREE.Vector4()},uCoastMask:{value:null},uCoastEnabled:{value:0},uCoastDetail:{value:null},uCoastDetailRect:{value:new THREE.Vector4()},
      uTide: TIDE, uWaterTime: { value: 0 }, uSubmerged:{value:0},uDiveLight:{value:new THREE.Vector3(1,0,0)}, uActionT:{value:0},
      uPulses:{value:Array.from({length:MAX_WATER_PULSES},()=>new THREE.Vector4())},
      uWakeA:{value:Array.from({length:8},()=>new THREE.Vector4())},
      uWakeB:{value:Array.from({length:8},()=>new THREE.Vector4())},
      uWaterRough: { value: this.roughness }, uWaterIce: { value: new THREE.Vector2() },
      uWaterWind: { value: new THREE.Vector2(.8,.6) }, uWaterRain: { value: 0 },
      uWaterSun: sky.uniforms.uSun, uWaterSky: sky.uniforms.uZenith,
      uWaterHorizon: sky.uniforms.uHorizon, uWaterNight: sky.uniforms.uNight,
      uMarineColor:{value:new THREE.Color(0x3f7384)}, uMarineDeep:{value:new THREE.Color(0x183d68)},
      uRiverColor:{value:new THREE.Color(0x587f76)}, uLakeColor:{value:new THREE.Color(0x3c6d70)},
      uHabitatMix:{value:new THREE.Vector3(.55,.36,.42)},
    };
  }
  playerResponse(response,underwater){
    const u=this.uniforms;u.uSubmerged.value=underwater?1:0;u.uActionT.value=response.time;
    u.uPulses.value.forEach((v,i)=>{const p=response.pulses[i];v.set(p?.x??0,p?.z??0,p?.t??0,p?.amp??0)});
    const w=response.wakes.slice(-8);
    u.uWakeA.value.forEach((v,i)=>{const s=w[i];v.set(s?.x??0,s?.z??0,s?.dx??0,s?.dz??0)});
    u.uWakeB.value.forEach((v,i)=>{const s=w[i];v.set(s?.length??0,s?.width??0,s?response.time-s.t:0,s?1:0)});
  }
  update(dt, weather, hero) {
    this.time += dt; this.uniforms.uWaterTime.value = this.time;
    this.roughness = this.uniforms.uWaterRough.value = Math.max(waterRoughness(weather.windSpeed, weather.wet), this.sea?.hs != null ? roughFromWaves(this.sea.hs) : 0); // real waves where there is sea data (sim/seastate.js)
    { const ice = weather.usual?.ice; this.uniforms.uWaterIce.value.set(ice?.[0] ?? 0, ice?.[1] ?? 0); if (ice?.[0] > 0) this.roughness = this.uniforms.uWaterRough.value *= 1 - 0.9 * ice[0]; } // a frozen sea lies still
    if (this.sea?.dir != null) { const v = travelVector(this.sea.dir); this.uniforms.uWaterWind.value.set(v.x, v.z); }
    else if (weather.windSpeed > .01) this.uniforms.uWaterWind.value.set(weather.wind.x, weather.wind.z).normalize();
    this.uniforms.uWaterRain.value = weather.wet;
    if (hero && this.time >= (this.paletteAfter ?? 0)) {
      this.paletteAfter=this.time+.25;
      const sea=waterPalette(hero.lat,hero.lon,'sea'), river=waterPalette(hero.lat,hero.lon,'river'), lake=waterPalette(hero.lat,hero.lon,'lake');
      const u=this.uniforms;
      u.uMarineColor.value.setHex(sea.tint);u.uMarineDeep.value.setHex(sea.deep);
      u.uRiverColor.value.setHex(river.tint);u.uLakeColor.value.setHex(lake.tint);
      u.uHabitatMix.value.set(sea.mix,river.mix,lake.mix);
    }
  }
}

const GLSL_SWELL = SWELLS.map(w =>
  `wave(p, vec2(${w.x},${w.z}), ${w.wave}, ${w.rate}, ${w.amp} * strength, clocks)`
).join(' + ');

export const RESPONSE_GLSL = `
 uniform float uSubmerged,uActionT;
 uniform vec4 uPulses[${MAX_WATER_PULSES}],uWakeA[8],uWakeB[8];
 vec2 impactWaves(vec2 p) {
   float height=0., foam=0.;
   for(int j=0;j<${MAX_WATER_PULSES};j++){
     vec4 a=uPulses[j];if(a.w<=0.)continue;
     float age=uActionT-a.z;
     float r=length(p-a.xy), q=(r-(7.+age*(24.+5.*a.w)))/(4.+3.*a.w);
     float env=exp(-age*.16-q*q);
     height += a.w*env*cos(q*2.7);
     foam += min(1.,a.w*.31)*env*max(0.,cos(q*3.7));
   }
   return vec2(height,foam);
 }
 vec2 surfaceWake(vec2 p) {
   float trough=0., foam=0.;
   for(int j=0;j<8;j++){
     vec4 a=uWakeA[j], b=uWakeB[j];if(b.w<.5)continue;
     vec2 off=p-a.xy;
     float along=-dot(off,a.zw), across=abs(dot(off,vec2(-a.w,a.z)));
     if(along<0.||along>b.x)continue;
     float widening=b.y+along*.11+b.z*1.4;
     float fade=(1.-smoothstep(.1,2.25,b.z))*smoothstep(0.,5.,along)*(1.-smoothstep(b.x*.72,b.x,along));
     trough=max(trough,(1.-smoothstep(widening*.2,widening*.7,across))*fade);
     foam=max(foam,exp(-abs(across-widening)*.75)*fade);
   }
   return vec2(trough,foam);
 }`;

// Lambert carries the existing scene fog and tone mapping. Only the water
// fragments replace the direct lighting, using analytic normals and reflected sky.
export function animateWater(material, ocean = false, lowPower = false, precise = false) {
  const old = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) {
    old.call(this, shader, renderer);
    Object.assign(shader.uniforms, this.userData.water.uniforms, PLANAR);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aWater;
      ${ocean ? 'attribute float aBed;' : ''}
      ${RESPONSE_GLSL}
      ${SURFACE_SWELL_GLSL}
      uniform float uWaterTime, uWaterRough, uTide;
      varying float vBare, vLee;
      varying vec3 vWater; varying vec3 vWaterPos;`);
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      vWater = aWater; vBare = 0.; vLee = ${ocean ? '1. - smoothstep(20., 46., -aBed)' : '1.'};
      ${ocean ? `if(uSubmerged < .5 && aWater.x > .01 && aWater.z < .5){ // the tide lifts and drops the sea; where it falls below the bed, the bed lies bare
        float bare=max(0.,aBed-uTide);
        vBare=smoothstep(-.25,.35,aBed-uTide)*step(uTide,-.05);
        transformed.y+=(uTide+bare*step(uTide,0.))*aWater.x;
      }` : 'if(aWater.x > .5 && aWater.x < 1.5)transformed.y+=uTide;'}
      ${ocean ? `if (aWater.y > .01) {
        vec2 seaP = (modelMatrix * vec4(transformed, 1.0)).xz;
        if(uSubmerged < .5){
          float baseSea=surfaceSwell(seaP,uWaterTime,uWaterRough);
          if(aWater.z<.5&&length(cameraPosition.xz-seaP)<2300.)baseSea+=clamp(impactWaves(seaP).x,-.8,.8)-.65*surfaceWake(seaP).x;
          transformed.y+=clamp(baseSea,-1.8,1.8)*aWater.y; // keep the surface a surface: no tall spikes on coarse far-off triangles
        }
      }` : ''}
      ${ocean ? 'if(uSubmerged > .5)transformed.y+=aBed;' : ''}
      vWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #include <project_vertex>`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying float vBare, vLee; uniform float uTide;
      varying vec3 vWater; varying vec3 vWaterPos;
      ${RESPONSE_GLSL}
      uniform float uWaterTime, uWaterRough, uWaterRain, uWaterNight;
      uniform vec2 uWaterWind, uWaterIce;
      uniform vec4 uShelfBox;
      uniform sampler2D uShelfMask,uCoastMask,uCoastDetail;
      uniform vec4 uCoastRect,uCoastDetailRect;
      uniform float uCoastEnabled;
      float coastAt(vec2 p){
        if(uCoastEnabled<.5||uSubmerged>.5)return -1.;
        vec2 k=(p-uCoastRect.xy)*uCoastRect.zw;
        if(min(k.x,k.y)<0.||max(k.x,k.y)>=1.)return -1.;
        float broad=texture2D(uCoastMask,k).r;
        vec2 detail=(p-uCoastDetailRect.xy)*uCoastDetailRect.zw;
        float d=min(min(detail.x,detail.y),min(1.-detail.x,1.-detail.y));
        if(d<0.)return broad;
        float local=texture2D(uCoastDetail,detail).r;
        return mix(broad,local,smoothstep(0.,.04,d));
      }
      float coastAuthority(vec2 p){
        vec2 k=(p-uCoastRect.xy)*uCoastRect.zw;
        return smoothstep(.002,.09,min(min(k.x,k.y),min(1.-k.x,1.-k.y)));
      }
      bool shelfCovers(vec2 p){
        if(uShelfBox.w<.5||uSubmerged>.5)return false;
        vec2 k=(p-uShelfBox.xy)*uShelfBox.z;
        if(min(k.x,k.y)<.11||max(k.x,k.y)>.89)return false; // in the outer ring both are drawn and the close-up water fades in over this one
        return texture2D(uShelfMask,k).r>.5;
      }
      uniform vec3 uWaterSky, uWaterHorizon, uWaterSun;
      uniform vec3 uMarineColor, uMarineDeep, uRiverColor, uLakeColor, uHabitatMix, uDiveLight;
      vec3 wave(vec2 p, vec2 d, float k, float speed, float a, float time) {
        float w = dot(p,d) * k - time * speed;
        return vec3(sin(w)*a, d * (cos(w)*a*k));
      }
      float rpH(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.31); }
      float rpN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(rpH(i), rpH(i + vec2(1., 0.)), f.x), mix(rpH(i + vec2(0., 1.)), rpH(i + vec2(1., 1.)), f.x), f.y); }
      float rpS(vec2 p, vec2 w, float t) { vec2 s = vec2(dot(p, w), dot(p, vec2(-w.y, w.x)) * .55); return rpN(s * .55 + vec2(-t * .35, t * .06)) * .60 + rpN(s * 1.45 + vec2(-t * .7, 3.7 - t * .11) + s.yx * .3) * .27 + rpN(s * 3.6 + vec2(-t * 1.3, 9.2)) * .13; }
      vec3 ripples(vec2 p, vec2 w, float t, float amp) { const float e = .12; float h = rpS(p, w, t); return vec3(h, rpS(p + vec2(e, 0.), w, t) - h, rpS(p + vec2(0., e), w, t) - h) * vec3(1., amp / e, amp / e); } // wind on sheltered water: cat's paws, never a grid
      ${lowPower ? '' : PLANAR_GLSL}
      vec3 shadeWater(vec3 base, float kind) {
        vec2 p = vWaterPos.xz;
        float clocks = uWaterTime;
        vec3 V = normalize(cameraPosition - vWaterPos);
        float lee = kind > 1.5 ? 1. : vLee * (1. - smoothstep(700., 4200., length(cameraPosition - vWaterPos))); // how far this is sheltered water: a harbour or a river mouth. It fades; a switch drew a straight line across the Hudson
        float distanceFade = 1.0-smoothstep(180.0,2400.0,length(cameraPosition-vWaterPos));
        float rough = uWaterRough, strength = .28 + 1.35 * rough;
        vec3 a = vec3(0.);
        float flecks = 0.;
        if (kind < 1.5) {
          // Average crests that are below a pixel, rather than drawing moiré at a grazing angle.
          float footprint=max(length(dFdx(p)),length(dFdy(p)));
          a = (${GLSL_SWELL})*(1.-smoothstep(5.,24.,footprint));
          a += wave(p,uWaterWind,.54,2.55,.055*strength*distanceFade*(1.-smoothstep(.7,5.,footprint)),clocks);
          flecks = smoothstep(.40,.53,a.x)*smoothstep(.40,.84,rough)*distanceFade;
          // The same pigment at every LOD; a different tessellation must not draw a blue band.
          float hazeBlend=smoothstep(250.,13000.,length(cameraPosition-vWaterPos));
          base=mix(vec3(.020,.125,.160),vec3(.014,.080,.124),hazeBlend);
          vec3 regionalSea=mix(uMarineColor,uMarineDeep,(.32+.32*hazeBlend)*(1.-lee));
          base=mix(base,regionalSea,uHabitatMix.x*.82);
          if(distanceFade>.005 && uSubmerged<.5){
            vec2 w=surfaceWake(p), waveFront=impactWaves(p);
            base=mix(base,base*.23,w.x*.91);
            flecks+=max(w.y,waveFront.y);
          }
        } else if (kind < 2.5) {
          vec2 flow = vWater.yz;
          vec2 across = vec2(-flow.y,flow.x);
          a = wave(p,normalize(flow*.88+across*.32),.71,1.72,.032*strength,clocks)
            + wave(p,normalize(flow*.3-across*.9),1.15,1.2,.021*distanceFade,clocks);
          // Elongated patches advect with the mapped line rather than cycling in place.
          float drift = sin(dot(p,flow)*.19 - clocks*.8 + sin(dot(p,across)*.54)*1.3);
          float torn = sin(p.x*.37+2.1*sin(p.y*.29+clocks*.21))*sin(p.y*.43+1.9*sin(p.x*.23-clocks*.17)); // broken patches, never a printed zigzag
          flecks = smoothstep(.72,1.,drift)*smoothstep(.12,.75,torn)*(.10+.18*rough)*distanceFade;
          base = mix(vec3(.032,.139,.134),uRiverColor,uHabitatMix.y*.83);
        } else {
          float pond = step(3.5,kind);
          a = wave(p,uWaterWind,.48,1.08,mix(.048,.025,pond)*strength,clocks);
          ${lowPower ? '' : 'a += wave(p,vec2(-uWaterWind.y,uWaterWind.x),.92,1.17,.018*distanceFade,clocks);'}
          base = mix(mix(vec3(.028,.108,.152),vec3(.055,.12,.086),pond),uLakeColor,uHabitatMix.z*(.83-.20*pond));
        }
        if (lee > .004) { float fp_ = max(length(dFdx(p)), length(dFdy(p))); vec2 wd_ = kind < 2.5 && length(vWater.yz) > .1 ? normalize(vWater.yz + uWaterWind * .4) : normalize(uWaterWind + vec2(.001)); a = mix(a, ripples(p, wd_, clocks, (kind < 2.5 ? .075 : .05) * (.5 + strength)) * vec3(.05, 1., 1.) * (1. - smoothstep(.5, 4., fp_)), lee); }
        float antiAlias = 1.-smoothstep(.34,1.46,max(fwidth(p.x),fwidth(p.y)));
        float fine = (.10+rough*.19)*distanceFade*antiAlias*mix(1.,.34,step(3.5,kind))*${ocean ? 'step(kind,1.5)*smoothstep(.0,.05,vWater.y)' : '0.'};
        vec2 warp=vec2(sin(p.y*.63+p.x*.23-clocks*1.27),cos(p.x*.78-p.y*.22+clocks*.91));
        vec2 nudge=vec2(cos(p.x*2.4+p.y*.8-clocks*3.1+warp.x*1.85),
                        sin(p.y*2.1-p.x*.65+clocks*2.2+warp.y*1.62));
        vec3 N = normalize(vec3(-a.y*.98+nudge.x*fine*.45,1.,-a.z*.98+nudge.y*fine*.45));
        float fresnel = .026+mix(.40,.69,lee)*pow(1.-max(0.,dot(V,N)),4.7);
        float foamShape=.57+.43*sin(dot(p,vec2(1.8,2.6))+sin(p.y*1.43+clocks*1.3)*1.35);
        flecks*=.63+.67*foamShape;
        float wash=sin(dot(p,vec2(.115,.084))+clocks*.57+1.25*sin(p.y*.043-p.x*.063));
        float crossWash=sin(dot(p,vec2(-.092,.154))-clocks*.44+.92*cos(p.x*.036+p.y*.038));
        float washAA=1.-smoothstep(1.4,11.,max(length(dFdx(p)),length(dFdy(p))));
        base*=.99+(.022*wash+.017*crossWash)*washAA+fine*sin(dot(p,vec2(4.2,3.7)))*.075;
        // Far out you see the near faces of the waves, and they mirror the sky well above the horizon: that is why a sea is bluer than the air over it.
        vec3 sky = mix(uWaterHorizon,uWaterSky,smoothstep(.0,.8,max(reflect(-V,N).y,mix(.62,0.,lee))))*(1.-.41*uWaterRain);
        if (lee > .004) { float ry_ = reflect(-V, N).y; sky = mix(sky, mix(sky * .30 + vec3(.022, .024, .018) * (1. - uWaterNight), sky, smoothstep(.05, .30, ry_ + (rpN(p * .02) - .5) * .12)), lee); } // low angles see the far bank, not the sky
        ${lowPower ? '' : 'if(uPlaY.z>.5)discard; { vec4 pl_=planar(vWaterPos,N); if(pl_.a>0.){ sky=mix(sky,pl_.rgb,pl_.a); fresnel=mix(fresnel,.022+.80*pow(1.-max(0.,dot(V,N)),4.2),pl_.a*.8); } } // what stands on the far bank, upside down'}
        float sun = pow(max(0.,dot(N,normalize(uWaterSun+V))),mix(165.,37.,rough))*(1.-uWaterNight)*max(0.,uWaterSun.y)*.43*mix(1.,.25,step(3.5,kind));
        float rain = 0.;
        if (uWaterRain > .03 && distanceFade > .1) {
          vec2 gridP = p*.78, cell = floor(gridP);
          float seed = fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
          vec2 drop=vec2(seed,fract(seed*83.71))*.57+.215;
          float age = fract(clocks*(1.25+seed*.7)+seed), r = length(fract(gridP)-drop);
          rain = (1.-smoothstep(.018,.05,abs(r-age*.38)))*(1.-age)*uWaterRain*distanceFade*.042;
        }
        vec3 open_ = mix(base*(.25+.75*(1.-uWaterNight)),sky,fresnel)
          + vec3(1.,.87,.60)*sun + vec3(.55,.69,.69)*(flecks*.36+rain);
        float ice_ = kind > 1.5 ? uWaterIce.y : max(uWaterIce.x, uWaterIce.y * lee * .8);
        if (ice_ > .01) { // frozen over: snow-covered sheets with dark cracks between them, broken into floes while there is little of it
          float ip_ = max(fwidth(p.x), fwidth(p.y)), far_ = smoothstep(2., 30., ip_), big_ = rpN(p * .011), mid_ = rpN(p * .047 + 5.), sheet_ = smoothstep(0., .07, ice_ * 1.3 - .72 * big_ - .28 * mid_);
          float crack_ = (1. - smoothstep(.004, .016 + ip_ * .012, abs(rpN(p * .018 + 3.) - .5))) * (1. - far_) * .55, bare_ = smoothstep(.56, .78, rpN(p * .03 + 11.)) * .5 * (1. - far_ * .6);
          vec3 snow_ = mix(vec3(.80, .85, .90), vec3(.42, .55, .62), bare_) * (.94 + .1 * mid_), light_ = mix(vec3(.05, .06, .09), mix(vec3(1.), uWaterHorizon * 1.25, .45) * (.45 + .5 * clamp(uWaterSun.y * 2.2, 0., 1.)), 1. - uWaterNight);
          open_ = mix(open_, mix(snow_, vec3(.10, .17, .21), crack_) * light_, sheet_);
        }
        return open_;
      }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float shoreMask=coastAt(vWaterPos.xz), shoreLine=.5-clamp(uTide*.07,-.24,.2); // the water's edge walks in and out
      ${precise?'if(shoreMask<shoreLine)discard; diffuseColor.a*=coastAuthority(vWaterPos.xz);':ocean?'if(shoreMask>=shoreLine && coastAuthority(vWaterPos.xz)>.999)discard;':'if(vWater.x<1.5 && shoreMask>=0. && coastAuthority(vWaterPos.xz)>.999)discard;'}
      ${ocean&&!precise ? `if(shoreMask>=0. && shoreMask<shoreLine && vWater.z<.5){
        // A coarse mesh can have an all-water vertex colour over real mapped land.
        // Do not tint valid aerial/vector paint; only repair the unpainted fallback.
        float missingPaint=1.;
        #ifdef USE_MAP
          missingPaint=1.-texture2D(map,vMapUv).a;
        #endif
        float replaceLand=smoothstep(.50,.93,vWater.x)*missingPaint*coastAuthority(vWaterPos.xz);
        outgoingLight=mix(outgoingLight,vec3(.21,.25,.15),replaceLand);
      }` : ''}
      ${ocean ? 'if(vWater.x>shoreLine+.04 && shelfCovers(vWaterPos.xz))discard;' : 'if(shelfCovers(vWaterPos.xz))discard;'}
      ${ocean ? 'if (vWater.x > shoreLine+.04 && (shoreMask<0. || shoreMask>=shoreLine || vWater.z>.5)) { if(uSubmerged>.5){ vec2 p=vWaterPos.xz; float fines=sin(p.x*2.4+cos(p.y*2.1))*.08; float a=sin(p.x*.81+sin(p.y*.75+uWaterTime*.56)+uWaterTime*.9), b=sin(p.y*.95+cos(p.x*.61+uWaterTime*.5)-uWaterTime*.68); float caustic=pow(max(0.,a*b),5.)*exp(min(0.,vWaterPos.y)*.054); float lamp=uDiveLight.y*(1.-smoothstep(.8,max(2.,uDiveLight.z),length(cameraPosition-vWaterPos))); float contour=1.-smoothstep(.025,.12,abs(fract(vWaterPos.y*.9+.5)-.5)); vec3 sand=mix(vec3(.24,.26,.14),uMarineColor,.17); outgoingLight=sand*(.11+uDiveLight.x*(.66+caustic*.54)+fines)+lamp*(vec3(.06,.15,.15)+contour*vec3(.02,.045,.04)); } else outgoingLight = mix(outgoingLight,shadeWater(outgoingLight,vWater.z>.5?3.0:1.0),(shoreMask>=shoreLine&&vWater.z<.5)?1.:smoothstep(.54,.96,vWater.x)); }' :
      'outgoingLight = shadeWater(outgoingLight,vWater.x);'}
      ${ocean&&!precise?`
      #ifdef USE_MAP
      if(vWater.x<=shoreLine+.04 && uSubmerged<.5){ // rivers, lakes and harbours that are only painted on the ground picture, beyond the loaded blocks: the same water, not a flat blue
        float inked=1.-smoothstep(.035,.085,distance(texture2D(map,vMapUv).rgb,vec3(.040,.140,.245)));
        if(inked>.01)outgoingLight=mix(outgoingLight,shadeWater(outgoingLight,1.),inked);
      }
      #endif`:''}
      ${ocean?'if(vBare>.01&&vWater.x>shoreLine+.04&&uSubmerged<.5){vec2 p=vWaterPos.xz;float rill=sin(p.x*.9+sin(p.y*.31)*2.2)*sin(p.y*1.3+sin(p.x*.23)*1.7);outgoingLight=mix(outgoingLight,(vec3(.33,.27,.19)+.045*rill)*(.18+.82*(1.-uWaterNight)),vBare);}':''}
      #include <opaque_fragment>`);
    if (this.userData.seaMask) { // far ground (world/terrain.js): the mapped shoreline decides sea or land for every pixel, not for every 2 km triangle
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'float seaAt_;\nvoid main() {\n seaAt_ = 1. - texture2D(uGlow, vMapUv).a;').replaceAll('vWater.x', 'seaAt_');
    }
  };
  material.customProgramCacheKey = () => key + (material.userData.seaMask ? '-mask' : '') + (ocean ? '-animated-sea5' : '-animated-water4') + (lowPower ? '-low' : '') + (precise ? '-precise' : '');
  return material;
}
