// One purse for all the background building work in a frame. Forest, pavements, rails, signs, surveys and the rest each kept to their own few milliseconds,
// but flying into a new district started all of them at once and the frame paid for the sum. Outside the live loop (tests, tools) there is no limit.
let end = Infinity;
export const frameBegins = (ms) => { end = performance.now() + ms; };
export const frameEnds = () => { end = Infinity; };
/** When to stop: `ms` from now, sooner if the frame's purse is empty, but always at least `least` so nothing starves. */
export const until = (ms, least = 0.3) => { const now = performance.now(); return Math.min(now + ms, Math.max(end, now + least)); };
export const slice = (ms, least) => until(ms, least) - performance.now();
