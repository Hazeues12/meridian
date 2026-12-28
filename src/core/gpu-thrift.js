// Two habits that cost nothing on a test bench and everything on a real computer, both cured here for every object at once.
//  1. three.js throws a shader away when the last material using it goes. A ground tile replaced by its sharper picture did exactly that, so the biggest
//     shader in the game was compiled again for almost every tile; on Windows one compile can stop the picture for a good part of a second.
//  2. A moving batch (cars, people, shade) sent its whole list to the graphics chip each frame, empty places included.
/** Hold on to every compiled shader. Call after drawing. */
export function keepShaders(renderer) { const P = renderer.info.programs; if (!P) return 0; let n = 0; for (let i = P.length - 1; i >= 0 && !P[i].kept; i--) { P[i].kept = true; P[i].usedTimes++; n++; } return n; }
const trim = (o, a, key) => {
  if (!a) return; const s = (o[key] ??= { v: -1, up: a.count }); if (s.v < 0) { s.v = a.version; s.up = o.count; return; } // the first upload carries everything
  if (a.version === s.v && o.count <= s.up) return; if (a.updateRanges.length && a.updateRanges[0] !== s.r) { s.v = a.version; s.up = o.count; return; } // its owner already sends only a part
  if (a.version === s.v) a.version++; s.v = a.version; s.up = o.count; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, o.count) * a.itemSize); s.r = a.updateRanges[0];
};
/** Send only the places a batch really uses. Call for each instanced mesh just before drawing. */
export function trimUploads(o) { trim(o, o.instanceMatrix, '_tm'); trim(o, o.instanceColor, '_tc'); }
