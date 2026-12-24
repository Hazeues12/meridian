// The sky, clouds and particles paint finished screen colours. When the world is drawn into a picture first (world/post.js), film-like toning comes later,
// so those colours are run backwards through it here and come out the other end exactly as they were painted.
export const RAW = { value: 0 };
const GLSL = `uniform float uRaw;
vec3 unTone(vec3 c) { c = clamp(c, 0., 1.); vec3 v = clamp(mat3(0.64304, 0.05927, 0.00596, 0.31119, 0.93144, 0.06393, 0.04578, 0.00929, 0.93012) * mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)), vec3(.0001), vec3(.965)); vec3 A = .983729 * v - 1., B = .432951 * v - .0245786, C = .238081 * v + .000090537; return max(vec3(0.), mat3(1.76474, -0.14703, -0.03634, -0.67578, 1.16025, -0.16244, -0.08896, -0.01322, 1.19877) * ((-B - sqrt(max(vec3(0.), B * B - 4. * A * C))) / (2. * A))) * (.6 / 1.45); }
`;
/** Light that is added on top (sparks, glows) only needs its curve undone. */
export function rawColour(m) {
  const add = m.blending === 2;
  m.uniforms.uRaw = RAW; const i = m.fragmentShader.lastIndexOf('}'); m.fragmentShader = m.fragmentShader.slice(0, i) + ' if (uRaw > .5) gl_FragColor.rgb = ' + (add ? 'gl_FragColor.rgb * gl_FragColor.rgb' : 'unTone(gl_FragColor.rgb)') + '; }'; const k = m.fragmentShader.indexOf('void main'); m.fragmentShader = m.fragmentShader.slice(0, k) + GLSL + m.fragmentShader.slice(k); return m;
}
