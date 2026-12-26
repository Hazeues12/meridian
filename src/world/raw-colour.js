// The sky, clouds and particles paint finished screen colours. When the world is drawn into a picture first (world/post.js), film-like toning comes later,
// so those colours are run backwards through it here and come out the other end exactly as they were painted. The curve is AgX with the print of
// world/quality.js; change one and the other must follow (tests/real-light.test.mjs runs both).
export const RAW = { value: 0 };
export const PRINT = [1.2, 1.18]; // the print: contrast and richness on top of AgX
export const RAW_EXPO = { value: 1.85 }; // the eye's opening now (quality.js): painted colours do not change with it
const M = (r) => { const [a, b, c, d, e, f, g, h, i] = r, D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g); return [(e * i - f * h), (c * h - b * i), (b * f - c * e), (f * g - d * i), (a * i - c * g), (c * d - a * f), (d * h - e * g), (b * g - a * h), (a * e - b * d)].map((v) => v / D); }; // inverse of a row-major 3x3
const mul = (p, q) => Array.from({ length: 9 }, (_, k) => { const r = Math.floor(k / 3), c = k % 3; return p[3 * r] * q[c] + p[3 * r + 1] * q[3 + c] + p[3 * r + 2] * q[6 + c]; });
export const TO2020 = [0.6274, 0.3293, 0.0433, 0.0691, 0.9195, 0.0113, 0.0164, 0.0880, 0.8956], FROM2020 = [1.6605, -0.5876, -0.0728, -0.1246, 1.1329, -0.0083, -0.0182, -0.1006, 1.1187];
export const INSET = [0.856627153315983, 0.0951212405381588, 0.0482516061458583, 0.137318972929847, 0.761241990602591, 0.101439036467562, 0.11189821299995, 0.0767994186031903, 0.811302368396859], OUTSET = [1.1271005818144368, -0.11060664309660323, -0.016493938717834573, -0.1413297634984383, 1.157823702216272, -0.016493938717834257, -0.14132976349843826, -0.11060664309660294, 1.2519364065950405];
const gl = (m) => `mat3(${[0, 3, 6, 1, 4, 7, 2, 5, 8].map((k) => m[k].toFixed(6)).join(', ')})`;
const GLSL = `uniform float uRaw, uRawX;
vec3 unTone(vec3 c) { c = clamp(c, 0., 1.); c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
  c = ${gl(mul(M(OUTSET), [1, 0, 0, 0, 1, 0, 0, 0, 1]))} * pow(max(${gl(M(FROM2020))} * c, vec3(0.)), vec3(1. / 2.2)); float l = dot(c, vec3(.2126, .7152, .0722)); c = pow(clamp(l + (c - l) / ${PRINT[1].toFixed(3)}, .0005, .985), vec3(1. / ${PRINT[0].toFixed(3)}));
  vec3 x = .12 + .68 * c; for (int i = 0; i < 4; i++) { vec3 x2 = x * x, x4 = x2 * x2, f = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232, d = 93. * x4 * x - 200.7 * x4 + 127.84 * x2 * x - 20.604 * x2 + .8596 * x + .1191; x = clamp(x - (f - c) / max(d, .12), 0., 1.); }
  return max(vec3(0.), ${gl(M(mul(INSET, TO2020)))} * exp2(x * 16.5 - 12.47393)) / uRawX; }
`;
/** Light that is added on top (sparks, glows) only needs its curve undone. */
export function rawColour(m) {
  const add = m.blending === 2;
  m.uniforms.uRaw = RAW; m.uniforms.uRawX = RAW_EXPO; const i = m.fragmentShader.lastIndexOf('}'); m.fragmentShader = m.fragmentShader.slice(0, i) + ' if (uRaw > .5) gl_FragColor.rgb = ' + (add ? 'gl_FragColor.rgb * gl_FragColor.rgb' : 'unTone(gl_FragColor.rgb)') + '; }'; const k = m.fragmentShader.indexOf('void main'); m.fragmentShader = m.fragmentShader.slice(0, k) + GLSL + m.fragmentShader.slice(k); return m;
}
