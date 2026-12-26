// The browser's own Math.hypot guards against overflow and is many times slower than the plain formula. The game calls it millions of times a minute
// with ordinary numbers, so the plain formula stands in for it (imported first by the page and by each worker, so that both agree to the last digit).
const slow = Math.hypot, sqrt = Math.sqrt;
Math.hypot = function hypot(a, b, c, d) {
  const n = arguments.length;
  if (n === 2) return sqrt(a * a + b * b); if (n === 3) return sqrt(a * a + b * b + c * c); if (n === 4) return sqrt(a * a + b * b + c * c + d * d);
  return slow.apply(Math, arguments);
};
