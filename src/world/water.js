import { waterPalette } from '../data/aquatic-habitats.js';
import * as THREE from 'three';

// One wave field for the water shader and vessel motion, in local metres/seconds.
const SWELLS = [
  { x: .8, z: .6, wave: .096, rate: 1.12, amp: .33 },
  { x: -.28, z: .96, wave: .184, rate: 1.47, amp: .122 },
];
export function oceanSwell(x, z, t, rough = .3) {
  const strength = .28 + 1.35 * rough;
  let height = 0, dx = 0, dz = 0;
  for (const w of SWELLS) {
    const a = (w.x * x + w.z * z) * w.wave - t * w.rate, amp = w.amp * strength;
    height += Math.sin(a) * amp;
    const slope = Math.cos(a) * amp * w.wave;
    dx += w.x * slope; dz += w.z * slope;
  }
  return { height, dx, dz };
}

export const waterRoughness = (windSpeed, wet) => Math.min(1, Math.max(0, windSpeed / 19 + wet * .44));

export class WaterSurface {
  constructor(sky, lowPower = false) {
    this.time = 0;
    this.roughness = .25;
    this.lowPower = lowPower;
    this.uniforms = {
      uWaterTime: { value: 0 }, uWaterRough: { value: this.roughness },
      uWaterWind: { value: new THREE.Vector2(.8,.6) }, uWaterRain: { value: 0 },
      uWaterSun: sky.uniforms.uSun, uWaterSky: sky.uniforms.uZenith,
      uWaterHorizon: sky.uniforms.uHorizon, uWaterNight: sky.uniforms.uNight,
      uMarineColor:{value:new THREE.Color(0x3f7384)}, uMarineDeep:{value:new THREE.Color(0x183d68)},
      uRiverColor:{value:new THREE.Color(0x587f76)}, uLakeColor:{value:new THREE.Color(0x3c6d70)},
      uHabitatMix:{value:new THREE.Vector3(.55,.36,.42)},
    };
  }
  update(dt, weather, hero) {
    this.time += dt; this.uniforms.uWaterTime.value = this.time;
    this.roughness = this.uniforms.uWaterRough.value = waterRoughness(weather.windSpeed, weather.wet);
    if (weather.windSpeed > .01) this.uniforms.uWaterWind.value.set(weather.wind.x, weather.wind.z).normalize();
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

// Lambert carries the existing scene fog and tone mapping. Only the water
// fragments replace the direct lighting, using analytic normals and reflected sky.
export function animateWater(material, ocean = false, lowPower = false) {
  const old = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) {
    old.call(this, shader, renderer);
    Object.assign(shader.uniforms, this.userData.water.uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aWater;
      uniform float uWaterTime, uWaterRough;
      varying vec3 vWater; varying vec3 vWaterPos;`);
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      vWater = aWater;
      ${ocean ? `if (aWater.y > .01) {
        vec2 seaP = (modelMatrix * vec4(transformed, 1.0)).xz;
        transformed.y += sin(dot(seaP,vec2(.8,.6))*.096-uWaterTime*1.12)*.33*(.28+1.35*uWaterRough)*aWater.y;
      }` : ''}
      vWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #include <project_vertex>`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWater; varying vec3 vWaterPos;
      uniform float uWaterTime, uWaterRough, uWaterRain, uWaterNight;
      uniform vec2 uWaterWind;
      uniform vec3 uWaterSky, uWaterHorizon, uWaterSun;
      uniform vec3 uMarineColor, uMarineDeep, uRiverColor, uLakeColor, uHabitatMix;
      vec3 wave(vec2 p, vec2 d, float k, float speed, float a, float time) {
        float w = dot(p,d) * k - time * speed;
        return vec3(sin(w)*a, d * (cos(w)*a*k));
      }
      vec3 shadeWater(vec3 base, float kind) {
        vec2 p = vWaterPos.xz;
        float clocks = uWaterTime;
        vec3 V = normalize(cameraPosition - vWaterPos);
        float distanceFade = 1.0-smoothstep(180.0,2400.0,length(cameraPosition-vWaterPos));
        float rough = uWaterRough, strength = .28 + 1.35 * rough;
        vec3 a = vec3(0.);
        float flecks = 0.;
        if (kind < 1.5) {
          a = ${GLSL_SWELL};
          a += wave(p,uWaterWind,.54,2.55,.055*strength*distanceFade,clocks);
          flecks = smoothstep(.40,.53,a.x)*smoothstep(.40,.84,rough)*distanceFade;
          ${ocean ? 'base = mix(base,vec3(.013,.070,.116),.54);' : 'base = mix(vec3(.020,.125,.160),vec3(.012,.060,.102),1.0-distanceFade*.65);'}
          vec3 regionalSea=mix(uMarineColor,uMarineDeep,${ocean?'max(.44,vWater.y)':'1.0-distanceFade*.72'});
          base=mix(base,regionalSea,uHabitatMix.x*.82);
        } else if (kind < 2.5) {
          vec2 flow = vWater.yz;
          vec2 across = vec2(-flow.y,flow.x);
          a = wave(p,normalize(flow*.88+across*.32),.71,1.72,.032*strength,clocks)
            + wave(p,normalize(flow*.3-across*.9),1.15,1.2,.021*distanceFade,clocks);
          // Elongated patches advect with the mapped line rather than cycling in place.
          float drift = sin(dot(p,flow)*.19 - clocks*.8 + sin(dot(p,across)*.54)*1.3);
          flecks = smoothstep(.85,.99,drift)*(.12+.18*rough)*distanceFade;
          base = mix(vec3(.032,.139,.134),uRiverColor,uHabitatMix.y*.83);
        } else {
          float pond = step(3.5,kind);
          a = wave(p,uWaterWind,.48,1.08,mix(.048,.025,pond)*strength,clocks);
          ${lowPower ? '' : 'a += wave(p,vec2(-uWaterWind.y,uWaterWind.x),.92,1.17,.018*distanceFade,clocks);'}
          base = mix(mix(vec3(.028,.108,.152),vec3(.055,.12,.086),pond),uLakeColor,uHabitatMix.z*(.83-.20*pond));
        }
        float fine = (.10+rough*.19)*distanceFade;
        vec2 nudge = vec2(cos(p.x*2.4+p.y*.8-clocks*3.1),sin(p.y*2.1-p.x*.65+clocks*2.2));
        vec3 N = normalize(vec3(-a.y*1.64+nudge.x*fine*.45,1.,-a.z*1.64+nudge.y*fine*.45));
        float fresnel = .08+.78*pow(1.-max(0.,dot(V,N)),4.);
        vec3 sky = mix(uWaterHorizon,uWaterSky,smoothstep(.0,.8,reflect(-V,N).y));
        float sun = pow(max(0.,dot(N,normalize(uWaterSun+V))),mix(123.,35.,rough))*(1.-uWaterNight)*max(0.,uWaterSun.y)*.55;
        float rain = 0.;
        if (uWaterRain > .03 && distanceFade > .1) {
          vec2 gridP = p*.78, cell = floor(gridP);
          float seed = fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
          float age = fract(clocks*1.5+seed), r = length(fract(gridP)-.5);
          rain = (1.-smoothstep(.018,.05,abs(r-age*.38)))*(1.-age)*uWaterRain*distanceFade*.042;
        }
        return mix(base*(.25+.75*(1.-uWaterNight)),sky,fresnel)
          + vec3(1.,.87,.60)*sun + vec3(.55,.69,.69)*(flecks*.36+rain);
      }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      ${ocean ? 'if (vWater.x > .54) outgoingLight = mix(outgoingLight,shadeWater(outgoingLight,1.0),smoothstep(.54,.96,vWater.x));' :
      'outgoingLight = shadeWater(outgoingLight,vWater.x);'}
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => key + (ocean ? '-animated-sea' : '-animated-water') + (lowPower ? '-low' : '');
  return material;
}
