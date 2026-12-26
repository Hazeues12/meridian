import {airProfile,aerialPerspective} from '../vendor/allweather/air.js';
// Sky dome, sun/moon lights and fog driven by the one game clock.
import * as THREE from 'three';
import { rawColour } from './raw-colour.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = {
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uZenith: { value: new THREE.Color(0.15, 0.38, 0.75) },
      uHorizon: { value: new THREE.Color(0.62, 0.78, 0.92) },
      uAir: { value: new THREE.Vector4() },
      uEyeY: { value: 0 },
      uAirMix: { value: 0 },
      uWaterBlend: { value: 0 },
      uWaterFog: { value: new THREE.Color(0x1a505d) },
      uNight: { value: 0 }, uLow: { value: 0 },
      uTime: { value: 0 },
    };
    const mat = rawColour(new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        varying vec3 vDir; uniform vec3 uSun; uniform vec3 uZenith; uniform vec3 uHorizon; uniform float uNight, uLow; uniform float uTime; uniform float uWaterBlend; uniform vec3 uWaterFog;
        uniform vec4 uAir;uniform float uEyeY,uAirMix;
        ${aerialPerspective}
        float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float h2(vec2 p){ p = fract(p*vec2(.1031,.11369)); p += dot(p,p.yx+19.19); return fract((p.x+p.y)*p.x*7.31); }
        float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f*=f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y); }
        void main(){
          vec3 d = normalize(vDir);
          float e = clamp(d.y, -0.2, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(max(e,0.0), 0.68));
          if (d.y < 0.0) col = mix(uHorizon, uHorizon*0.6, clamp(-d.y*4.0,0.0,1.0));
          float s = max(dot(d, normalize(uSun)), 0.0);
          { vec2 a_ = normalize(d.xz + vec2(1e-5)), b_ = normalize(uSun.xz + vec2(1e-5)); float t_ = .5 + .5 * dot(a_, b_), l_ = exp(-max(d.y, 0.) * 5.5); // a low sun gilds its own side of the sky; the far side stays blue with a faint rose band
            col = mix(col, vec3(1., .56, .27), uLow * l_ * pow(t_, 3.) * .72); col = mix(col, vec3(.78, .62, .68), uLow * (1. - t_) * exp(-pow((d.y - .10) * 9., 2.)) * .30); }
          col += vec3(1.0,0.75,0.45) * pow(s, 8.0) * 0.20 + vec3(1.0,0.95,0.85) * (pow(s, 420.0) * 0.32 + pow(s, 4200.0) * 1.1 + smoothstep(.99994, .99997, s) * 6.0); // the sun is half a degree wide; the rest is glare
          if (d.y > .015 && uNight < .98 && uEyeY < 11500.) { // high thin ice cloud, combed out by the wind, drawn over the real cloud cover
            vec2 c = d.xz / (d.y + .16) * vec2(1.1, 2.6) + uTime * .0006; c += (vec2(n2(c * .7), n2(c * .7 + 9.)) - .5) * 1.3; float ci = n2(c * .8) * .5 + n2(c * 2.1) * .27 + n2(c * 5.3) * .15 + n2(c * 11.7) * .08;
            col = mix(col, mix(uHorizon * 1.12, vec3(1.), .35 * (1. - uNight)), smoothstep(.50, .86, ci) * .55 * smoothstep(11500., 9000., uEyeY) * smoothstep(.015, .16, d.y) * (1. - uNight * .85));
          }
          if (uNight > 0.01 && d.y > 0.0) {
            vec3 g = d*700.0; vec3 q = floor(g); float h = hash(q);
            float dist = length(fract(g) - 0.5);
            col += vec3(step(0.992,h) * smoothstep(0.32, 0.05, dist)) * smoothstep(0.35, 1.0, uNight) * (0.5 + 0.5*sin(uTime*2.0+h*50.0));
          }
          float reach=2600./(.70+4.*max(.0,d.y));
          float extinction=weatherTransmission(uAir,reach,uEyeY,uEyeY+max(-.11,d.y)*reach);
          vec3 mist=weatherAir(col,uHorizon,vec3(.44,.56,.64)*(1.-uNight*.82),vec3(.89,.63,.34),
            extinction,s,1.-uNight,uAirMix*.46);
          col=mix(col,mist,uAirMix);
          gl_FragColor = vec4(mix(col,linearToOutputTexel(vec4(uWaterFog,1.0)).rgb,uWaterBlend), 1.0);
        }`,
    }));
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), mat);
    this.dome.renderOrder = -1000; this.dome.frustumCulled = false;
    scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xfff2dd, 2.2); scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xc4d6ee, 0x6b6253, 0.9); scene.add(this.hemi); // sky fill: soft and only slightly blue, so shaded walls stay readable
    scene.fog = new THREE.FogExp2(0xa6c8ea, 1 / 30000);
    this.sunDir = new THREE.Vector3(0, 1, 0);
  }

  setAtmosphere(weather,camera,ground){
    const p=airProfile({clouds:weather.cloud,fog:weather.fog,rain:weather.wet,snow:weather.snow},ground,this._air??={});
    this.uniforms.uAir.value.set(p.x,p.y,p.z,p.w);
    this.uniforms.uEyeY.value=camera.y;
    this.uniforms.uAirMix.value=Math.min(.82,weather.fog*.8+weather.wet*.42+weather.snow*.34);
  }

  /** hour in [0,24), sun elevation in radians, latitude sign for the sun's noon side. */
  update(cameraPos, hour, elev, latSign, alt) {
    const ha = ((hour - 12) / 12) * Math.PI;
    const ce = Math.cos(elev);
    this.sunDir.set(-Math.sin(ha) * ce, Math.sin(elev), Math.cos(ha) * ce * (latSign >= 0 ? 1 : -1)).normalize();
    const se = Math.sin(elev);
    const day = smooth(-0.14, 0.10, se);
    const dusk = 1 - smooth(0, 0.28, Math.abs(se));
    const zen = new THREE.Color().lerpColors(new THREE.Color(0.012, 0.018, 0.05), new THREE.Color(0.20, 0.39, 0.68), day);
    const hor = new THREE.Color().lerpColors(new THREE.Color(0.03, 0.045, 0.09), new THREE.Color(0.75, 0.83, 0.90), day);
    hor.lerp(new THREE.Color(1.0, 0.5, 0.25), dusk * 0.14 * smooth(-0.15, 0.1, se));
    const space = smooth(18000, 90000, Math.max(0, alt || 0)); // above the air the sky goes black, even at noon
    if (space > 0) { zen.lerp(new THREE.Color(0, 0, 0.004), space); hor.lerp(new THREE.Color(0.02, 0.05, 0.12), space * 0.85); }
    this.uniforms.uZenith.value.copy(zen); this.uniforms.uHorizon.value.copy(hor);
    this.uniforms.uSun.value.copy(this.sunDir);
    this.uniforms.uNight.value = 1 - day; this.uniforms.uLow.value = (1 - smooth(0.02, 0.30, se)) * smooth(-0.20, -0.02, se) * (1 - space);
    this.uniforms.uTime.value += 0.016;
    this.dome.position.copy(cameraPos);
    this.sun.position.copy(cameraPos).addScaledVector(this.sunDir, 3000);
    this.sun.target.position.copy(cameraPos);
    this.sun.intensity = 4.9 * day + 0.25 * (1 - day);
    this.sun.color.setRGB(1, 0.95 - 0.25 * dusk, 0.88 - 0.45 * dusk);
    if (day < 0.15) { this.sun.color.set(0x6f86c8); }
    this.hemi.intensity = 0.25 + 0.72 * day;
    this.scene.fog.color.copy(hor);
    this.scene.fog.density = 1 / (26000 + Math.max(0, alt) * 14);
  }
}
