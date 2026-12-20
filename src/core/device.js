// What kind of device we are on. A phone or tablet (coarse primary pointer) gets on-screen touch controls and a lighter render.
// Outside a browser (unit tests) both are false. Add ?touch=1 or ?touch=0 to the URL to force it either way.
const mm = (q) => typeof matchMedia === 'function' && matchMedia(q).matches;
const force = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('touch') : null;
export const TOUCH = force === '1' ? true : force === '0' ? false : mm('(pointer: coarse)');
export const LOW_POWER = TOUCH;
