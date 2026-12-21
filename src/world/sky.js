// Sky dome, sun/moon lights and fog driven by the one game clock.
import * as THREE from 'three';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = {
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uZenith: { value: new THREE.Color(0.15, 0.38, 0.75) },
      uHorizon: { value: new THREE.Color(0.62, 0.78, 0.92) },
      uWaterBlend: { value: 0 },
      uWaterFog: { value: new THREE.Color(0x1a505d) },
      uNight: { value: 0 },
      uTime: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        varying vec3 vDir; uniform vec3 uSun; uniform vec3 uZenith; uniform vec3 uHorizon; uniform float uNight; uniform float uTime; uniform float uWaterBlend; uniform vec3 uWaterFog;
        float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        void main(){
          vec3 d = normalize(vDir);
          float e = clamp(d.y, -0.2, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(max(e,0.0), 0.55));
          if (d.y < 0.0) col = mix(uHorizon, uHorizon*0.6, clamp(-d.y*4.0,0.0,1.0));
          float s = max(dot(d, normalize(uSun)), 0.0);
          col += vec3(1.0,0.75,0.45) * pow(s, 8.0) * 0.35 + vec3(1.0,0.95,0.85) * pow(s, 600.0) * 3.0;
          if (uNight > 0.01 && d.y > 0.0) {
            vec3 g = d*700.0; vec3 q = floor(g); float h = hash(q);
            float dist = length(fract(g) - 0.5);
            col += vec3(step(0.992,h) * smoothstep(0.32, 0.05, dist)) * smoothstep(0.35, 1.0, uNight) * (0.5 + 0.5*sin(uTime*2.0+h*50.0));
          }
          gl_FragColor = vec4(mix(col,linearToOutputTexel(vec4(uWaterFog,1.0)).rgb,uWaterBlend), 1.0);
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), mat);
    this.dome.renderOrder = -1000; this.dome.frustumCulled = false;
    scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xfff2dd, 2.2); scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xc4d6ee, 0x6b6253, 0.9); scene.add(this.hemi); // sky fill: soft and only slightly blue, so shaded walls stay readable
    scene.fog = new THREE.FogExp2(0xa6c8ea, 1 / 30000);
    this.sunDir = new THREE.Vector3(0, 1, 0);
  }

  /** hour in [0,24), sun elevation in radians, latitude sign for the sun's noon side. */
  update(cameraPos, hour, elev, latSign, alt) {
    const ha = ((hour - 12) / 12) * Math.PI;
    const ce = Math.cos(elev);
    this.sunDir.set(-Math.sin(ha) * ce, Math.sin(elev), Math.cos(ha) * ce * (latSign >= 0 ? 1 : -1)).normalize();
    const se = Math.sin(elev);
    const day = smooth(-0.12, 0.22, se);
    const dusk = 1 - smooth(0, 0.28, Math.abs(se));
    const zen = new THREE.Color().lerpColors(new THREE.Color(0.012, 0.018, 0.05), new THREE.Color(0.14, 0.36, 0.74), day);
    const hor = new THREE.Color().lerpColors(new THREE.Color(0.03, 0.045, 0.09), new THREE.Color(0.63, 0.78, 0.92), day);
    hor.lerp(new THREE.Color(1.0, 0.5, 0.25), dusk * 0.55 * smooth(-0.15, 0.1, se));
    this.uniforms.uZenith.value.copy(zen); this.uniforms.uHorizon.value.copy(hor);
    this.uniforms.uSun.value.copy(this.sunDir);
    this.uniforms.uNight.value = 1 - day;
    this.uniforms.uTime.value += 0.016;
    this.dome.position.copy(cameraPos);
    this.sun.position.copy(cameraPos).addScaledVector(this.sunDir, 3000);
    this.sun.target.position.copy(cameraPos);
    this.sun.intensity = 2.4 * day + 0.25 * (1 - day);
    this.sun.color.setRGB(1, 0.95 - 0.25 * dusk, 0.88 - 0.45 * dusk);
    if (day < 0.15) { this.sun.color.set(0x6f86c8); }
    this.hemi.intensity = 0.25 + 1.0 * day;
    this.scene.fog.color.copy(hor);
    this.scene.fog.density = 1 / (26000 + Math.max(0, alt) * 14);
  }
}
