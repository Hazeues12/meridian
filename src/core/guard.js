// Runtime error boundary. A frame that throws must never freeze the game without a word.
// One bad frame is survivable (the next one usually works), a long unbroken streak means the game state is broken and
// carrying on would only spam the console, so after `maxStreak` consecutive failures the guard goes fatal and the caller stops the loop.
export class FrameGuard {
  constructor({ maxStreak = 20, onSoft = null, onFatal = null } = {}) {
    this.maxStreak = maxStreak; this.onSoft = onSoft; this.onFatal = onFatal;
    this.streak = 0; this.total = 0; this.last = null; this.fatal = false;
  }

  /** Runs one frame. Returns true if it completed. Never throws. After a fatal streak it stops calling fn. */
  run(fn) {
    if (this.fatal) return false;
    try { fn(); this.streak = 0; return true; } catch (e) {
      this.total++; this.streak++; this.last = e;
      try { this.onSoft?.(e, this); } catch { /* a failing reporter must not break the guard */ }
      if (this.streak >= this.maxStreak) { this.fatal = true; try { this.onFatal?.(e, this); } catch { /* same */ } }
      return false;
    }
  }
}

export const errorText = (e) => String((e && e.message) || e || 'unknown error').slice(0, 300);
