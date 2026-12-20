// One game clock for the whole world (World Sovereign lesson: connect systems through one clock).
const rad = (d) => (d * Math.PI) / 180;
export const TIME_SCALE = 30; // 1 real second = 30 game seconds (a full day in 48 real minutes)

export class GameClock {
  constructor(t0 = 10.5 * 3600, dayOfYear0 = 353) { // 353 = Dec 19
    this.t = t0;
    this.doy0 = dayOfYear0;
  }
  advance(realDt) { this.t += realDt * TIME_SCALE; }
  get hour() { return (this.t / 3600) % 24; }
  get day() { return Math.floor(this.t / 86400); }
  get dayOfYear() { return ((this.doy0 + this.day - 1) % 365) + 1; }
  /** Solar elevation in radians at the given latitude (local solar time = game hour). */
  sunElevation(latDeg) {
    const dec = rad(-23.44) * Math.cos(((2 * Math.PI) / 365) * (this.dayOfYear + 10));
    const H = rad((this.hour - 12) * 15);
    const lat = rad(latDeg);
    return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H));
  }
}
