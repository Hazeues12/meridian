// Which timetable a day runs on: 0 working day, 1 Saturday, 2 Sunday or a public holiday (operators nearly all run Sunday service then).
/** Easter Sunday in the western calendar as [month 1-12, day]. */
export function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return [Math.floor(n / 31), (n % 31) + 1]; }
// 'mm-dd' fixed; 'e+1' days from Easter; 'mm#n.w' the nth weekday w (0 Sunday) of a month, n = -1 the last. Keys are ISO numeric country codes.
const H = {
  840: '01-01 01#3.1 02#3.1 05#-1.1 06-19 07-04 09#1.1 11#4.4 12-25', 124: '01-01 e-2 07-01 09#1.1 10#2.1 12-25', 826: '01-01 e-2 e+1 05#1.1 05#-1.1 08#-1.1 12-25 12-26', 372: '01-01 02#1.1 03-17 e+1 05#1.1 06#1.1 08#1.1 10#-1.1 12-25 12-26',
  250: '01-01 e+1 05-01 05-08 e+39 e+50 07-14 08-15 11-01 11-11 12-25', 276: '01-01 e-2 e+1 05-01 e+39 e+50 10-03 12-25 12-26', 40: '01-01 01-06 e+1 05-01 e+39 e+50 e+60 08-15 10-26 11-01 12-08 12-25 12-26', 756: '01-01 e-2 e+1 e+39 e+50 08-01 12-25 12-26',
  56: '01-01 e+1 05-01 e+39 e+50 07-21 08-15 11-01 11-11 12-25', 528: '01-01 e+1 04-27 e+39 e+50 12-25 12-26', 380: '01-01 01-06 e+1 04-25 05-01 06-02 08-15 11-01 12-08 12-25 12-26', 246: '01-01 01-06 e-2 e+1 05-01 e+39 12-06 12-25 12-26', 616: '01-01 01-06 e+1 05-01 05-03 e+60 08-15 11-01 11-11 12-25 12-26',
  620: '01-01 e-2 04-25 05-01 e+60 06-10 08-15 10-05 11-01 12-01 12-08 12-25', 724: '01-01 01-06 e-2 05-01 08-15 10-12 11-01 12-06 12-08 12-25', 578: '01-01 e-3 e-2 e+1 05-01 05-17 e+39 e+50 12-25 12-26', 752: '01-01 01-06 e-2 e+1 05-01 e+39 06-06 12-25 12-26', 208: '01-01 e-3 e-2 e+1 e+39 e+50 12-25 12-26',
  392: '01-01 01#2.1 02-11 02-23 04-29 05-03 05-04 05-05 07#3.1 08-11 09#3.1 10#2.1 11-03 11-23', 36: '01-01 01-26 e-2 e-1 e+1 04-25 12-25 12-26', 554: '01-01 01-02 02-06 e-2 e+1 04-25 06#1.1 10#4.1 12-25 12-26', 484: '01-01 02#1.1 03#3.1 05-01 09-16 11#3.1 12-25', 152: '01-01 e-2 05-01 05-21 07-16 08-15 09-18 09-19 11-01 12-08 12-25', 32: '01-01 e-2 03-24 04-02 05-01 05-25 06-20 07-09 12-08 12-25', 344: '01-01 e-2 e-1 e+1 05-01 07-01 10-01 12-25 12-26',
};
/** country: ISO numeric code. d: a Date whose UTC fields hold the local date there. */
export function isHoliday(country, d) {
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate(); return (H[+country] ?? '01-01').split(' ').some((r) => {
    if (r[0] === 'e') { const [em, ed] = easter(y), t = new Date(Date.UTC(y, em - 1, ed + Number(r.slice(1)))); return t.getUTCMonth() + 1 === m && t.getUTCDate() === day; }
    const M = Number(r.slice(0, 2)); if (M !== m) return false; if (r[2] === '-') return Number(r.slice(3)) === day; const [n, w] = r.slice(3).split('.').map(Number); if (d.getUTCDay() !== w) return false; return n < 0 ? day + 7 > new Date(Date.UTC(y, m, 0)).getUTCDate() : Math.ceil(day / 7) === n;
  });
}
export function dayKind(country, d) { const w = d.getUTCDay(); return w === 0 || isHoliday(country, d) ? 2 : w === 6 ? 1 : 0; }
/** Local civil time out of the game clock: { now: seconds of the day, kinds: [yesterday, today, tomorrow] }. */
export function civil(clock, lat, lon, country) { const l = clock.local(lat, lon), t = clock.utcMs + l.offset * 3600e3, k = (n) => dayKind(country, new Date(t + n * 864e5)); return { now: ((t % 864e5) + 864e5) % 864e5 / 1000, kinds: [k(-1), k(0), k(1)], ms: clock.utcMs }; }
