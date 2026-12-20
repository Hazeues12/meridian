export function createBus() {
  const m = new Map();
  return {
    on(evt, fn) {
      if (!m.has(evt)) m.set(evt, new Set());
      m.get(evt).add(fn);
      return () => m.get(evt)?.delete(fn);
    },
    emit(evt, payload) {
      const s = m.get(evt);
      if (!s) return;
      for (const fn of [...s]) {
        try { fn(payload); } catch (e) { console.error(`bus handler for "${evt}" failed`, e); }
      }
    },
  };
}
export const bus = createBus();
