/* Packs a published CityGML city (LoD2) into small files the game can fetch: roofs only, since walls fall straight down from their edges.
   gcc -O3 -D_GNU_SOURCE -o bake-city tools/bake-city.c -lm && unzip -p city.zip '*.gml' | ./bake-city <epsg> <new empty dir> [any] [swap]    then tools/bake-city.py deflates them.
   A cell is 0.01 x 0.0125 degrees. A building: u16 x, u16 y (0.1 m east and south of the cell's north-west corner), u8 roofs; a roof: u8 corners, u8 flat, heights u16 (0.1 m
   above the building's foot; one if flat, else one a corner), corners i16 x, i16 y steps. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define RAD (M_PI / 180)
static int mgi;
static double A = 6378137, F = 1 / 298.257222101, E, G, N, R0, LO0, FE, FN, U, K0;
static int kind, any, swap; /* any: files that do not say which surfaces are roofs; swap: northing comes first */
static double tt(double p) { return tan(M_PI / 4 - p / 2) / pow((1 - E * sin(p)) / (1 + E * sin(p)), E / 2); }
static double mm(double p) { return cos(p) / sqrt(1 - E * E * sin(p) * sin(p)); }
static void setup(int epsg) {
  E = sqrt(F * (2 - F)); U = 1;
  if (epsg == 2263) { /* New York Long Island, US feet */
    double a = (40 + 2. / 3) * RAD, b = (41 + 1. / 30) * RAD, c = (40 + 1. / 6) * RAD;
    kind = 1; LO0 = -74; FE = 300000; FN = 0; U = 1200. / 3937; N = (log(mm(a)) - log(mm(b))) / (log(tt(a)) - log(tt(b))); G = mm(a) / (N * pow(tt(a), N)); R0 = A * G * pow(tt(c), N);
  } else {
    kind = 2; K0 = 1;
    if (epsg == 2169) { LO0 = 6 + 1. / 6; FE = 80000; FN = 100000; R0 = 49 + 5. / 6; } /* Luxembourg */
    else if (epsg == 31256) { A = 6377397.155; F = 1 / 299.1528128; E = sqrt(F * (2 - F)); mgi = 1; LO0 = 16 + 1. / 3; FE = 0; FN = -5000000; R0 = 0; } /* Vienna, on the old Austrian datum */
    else if (epsg == 3059) { LO0 = 24; FE = 500000; FN = -6000000; K0 = 0.9996; R0 = 0; } /* Latvia */
    else { LO0 = (epsg % 100) * 6 - 183; FE = 500000; FN = 0; K0 = 0.9996; R0 = 0; }
  }
}
static double arc(double p) {
  double n = F / (2 - F), r = A / (1 + n) * (1 + n * n / 4 + n * n * n * n / 64);
  return r * (p + (-1.5 * n + 9. / 16 * n * n * n) * sin(2 * p) + 15. / 16 * n * n * sin(4 * p) - 35. / 48 * n * n * n * sin(6 * p));
}
static void geo(double x, double y, double *la, double *lo) {
  x *= U; y *= U;
  if (kind == 1) {
    double X = x - FE, Y = R0 - (y - FN), t = pow(hypot(X, Y) / (A * G), 1 / N), h = atan2(X, Y) / N, p = M_PI / 2 - 2 * atan(t);
    for (int i = 0; i < 5; i++) p = M_PI / 2 - 2 * atan(t * pow((1 - E * sin(p)) / (1 + E * sin(p)), E / 2));
    *la = p / RAD; *lo = LO0 + h / RAD; return;
  }
  double M = arc(R0 * RAD) + (y - FN) / K0, p = M / 6367449.;
  for (int i = 0; i < 6; i++) p -= (arc(p) - M) / 6367449.;
  double e2 = E * E, ep = e2 / (1 - e2), s = sin(p), c = cos(p), t = s / c, T = t * t, C = ep * c * c, n = A / sqrt(1 - e2 * s * s), r = n * (1 - e2) / (1 - e2 * s * s), D = (x - FE) / (n * K0);
  *la = (p - n * t / r * (D * D / 2 - (5 + 3 * T + 10 * C - 4 * C * C - 9 * ep) * pow(D, 4) / 24 + (61 + 90 * T + 298 * C + 45 * T * T) * pow(D, 6) / 720)) / RAD;
  *lo = LO0 + (D - (1 + 2 * T + C) * pow(D, 3) / 6 + (5 - 2 * C + 28 * T) * pow(D, 5) / 120) / c / RAD;
  if (mgi) { /* to WGS 84: seven numbers published for Austria */
    double a = *la * RAD, l = *lo * RAD, v = A / sqrt(1 - e2 * sin(a) * sin(a)), h = 45, X = (v + h) * cos(a) * cos(l), Y = (v + h) * cos(a) * sin(l), Z = (v * (1 - e2) + h) * sin(a), q = RAD / 3600, rx = 5.137 * q, ry = 1.474 * q, rz = 5.297 * q, k = 1 + 2.4232e-6;
    double x2 = 577.326 + k * (X - rz * Y + ry * Z), y2 = 90.129 + k * (rz * X + Y - rx * Z), z2 = 463.919 + k * (-ry * X + rx * Y + Z), B = 6378137, g2 = 6.69437999014e-3, r2 = hypot(x2, y2), f = atan2(z2, r2 * (1 - g2));
    for (int i = 0; i < 5; i++) { double w = B / sqrt(1 - g2 * sin(f) * sin(f)); f = atan2(z2 + g2 * w * sin(f), r2); } *la = f / RAD; *lo = atan2(y2, x2) / RAD;
  }
}
typedef struct { int n; double *p; } Poly;
static Poly P[4096];
static int nP;
static double zmin;
static long nb, bytes, skipped;
static char dir[512];
static FILE *open_cell(int i, int j) {
  static struct { int i, j; FILE *f; } c[200]; static int k;
  for (int q = 0; q < 200; q++) if (c[q].f && c[q].i == i && c[q].j == j) return c[q].f;
  int s = k++ % 200; if (c[s].f) fclose(c[s].f);
  char n[600]; sprintf(n, "%s/%d_%d.raw", dir, i, j); c[s].f = fopen(n, "ab"); c[s].i = i; c[s].j = j; return c[s].f;
}
static unsigned char out[1 << 20];
static int w8(int o, int v) { out[o] = v; return o + 1; }
static int w16(int o, int v) { out[o] = v & 255; out[o + 1] = v >> 8 & 255; return o + 2; }
static double area(Poly *q) { double s = 0; for (int i = 0; i < q->n; i++) { double *a = q->p + 3 * i, *b = q->p + 3 * ((i + 1) % q->n); s += a[0] * b[1] - a[1] * b[0]; } return fabs(s) / 2; }
static void flush_b(void) {
  if (!nP) { zmin = 1e9; return; }
  int keep = 0, first = 1, ax = 0, ay = 0, px = 0, py = 0, o = 5; double top = -1e9, la, lo;
  for (int i = 0; i < nP; i++) for (int k = 0; k < P[i].n; k++) { double z = P[i].p[3 * k + 2]; top = fmax(top, z); }
  if (zmin > 1e8) for (int i = 0; i < nP; i++) for (int k = 0; k < P[i].n; k++) zmin = fmin(zmin, P[i].p[3 * k + 2]);
  if ((top - zmin) * U < 1.5 || (top - zmin) * U > 900) { skipped++; goto end; }
  if (any) { int m = 0; for (int i = 0; i < nP; i++) { double nx = 0, ny = 0, nz = 0, hi = -1e9; for (int k = 0; k < P[i].n; k++) { double a[3], b[3]; for (int c = 0; c < 3; c++) { a[c] = P[i].p[3 * k + c] - (c < 2 ? P[i].p[c] : 0); b[c] = P[i].p[3 * ((k + 1) % P[i].n) + c] - (c < 2 ? P[i].p[c] : 0); } nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); hi = fmax(hi, a[2]); } if (fabs(nz) > 0.05 * sqrt(nx * nx + ny * ny + nz * nz) && hi > zmin + 1) { Poly t = P[m]; P[m] = P[i]; P[i] = t; m++; } } for (int i = m; i < nP; i++) free(P[i].p); nP = m; if (!nP) goto end; }
  geo(P[0].p[0], P[0].p[1], &la, &lo);
  int ci = (int)floor(la * 100), cj = (int)floor(lo * 80);
  double N0 = (ci + 1) / 100., W0 = cj / 80., m = (ci + .5) / 100 * RAD, mLat = 111132.95 - 559.85 * cos(2 * m), mLon = 111412.88 * cos(m) - 93.5 * cos(3 * m);
  for (int i = 0; i < nP && keep < 255; i++) {
    Poly *q = P + i; int v[3 * 256], n = 0; if (area(q) * U * U < 0.5) continue;
    for (int k = 0; k < q->n && n < 255; k++) {
      geo(q->p[3 * k], q->p[3 * k + 1], &la, &lo);
      int x = lrint((lo - W0) * mLon * 10), y = lrint((N0 - la) * mLat * 10), z = lrint((q->p[3 * k + 2] - zmin) * U * 10); if (z < 0) z = 0;
      if (n && v[3 * n - 3] == x && v[3 * n - 2] == y) continue;
      v[3 * n] = x; v[3 * n + 1] = y; v[3 * n + 2] = z; n++;
    }
    while (n > 1 && v[0] == v[3 * n - 3] && v[1] == v[3 * n - 2]) n--;
    if (n < 3) continue;
    if (first) { if (v[0] < 0 || v[1] < 0 || v[0] > 65535 || v[1] > 65535) { skipped++; goto end; } ax = px = v[0]; ay = py = v[1]; first = 0; }
    int flat = 1; for (int k = 1; k < n; k++) if (abs(v[3 * k + 2] - v[2]) > 1) flat = 0;
    if (o + 8 * n + 8 > (int)sizeof out) break;
    o = w8(o, n); o = w8(o, flat); for (int k = 0; k < (flat ? 1 : n); k++) o = w16(o, v[3 * k + 2]);
    for (int k = 0; k < n; k++) { int dx = v[3 * k] - px, dy = v[3 * k + 1] - py; if (abs(dx) > 32000 || abs(dy) > 32000) { skipped++; goto end; } o = w16(o, dx & 65535); o = w16(o, dy & 65535); px = v[3 * k]; py = v[3 * k + 1]; }
    keep++;
  }
  if (keep) { w16(0, ax); w16(2, ay); w8(4, keep); fwrite(out, 1, o, open_cell(ci, cj)); nb++; bytes += o; }
end:
  for (int i = 0; i < nP; i++) free(P[i].p);
  nP = 0; zmin = 1e9;
}
int main(int argc, char **argv) {
  if (argc < 3) return 1;
  setup(atoi(argv[1])); strncpy(dir, argv[2], 500); for (int i = 3; i < argc; i++) { if (!strcmp(argv[i], "any")) any = 1; if (!strcmp(argv[i], "swap")) swap = 1; }
  char *L = NULL; size_t cap = 0; int roof = 0, ground = 0, list = 0, hole = 0, bn = 0, bc = 0; double *b = NULL; zmin = 1e9;
  while (getline(&L, &cap, stdin) > 0) {
    char *s = L;
    for (;;) {
      if (!list) {
        char *t = strchr(s, '<'); if (!t) break; s = t + 1;
        if (!strncmp(s, "bldg:Building ", 14) || !strncmp(s, "bldg:Building>", 14) || !strncmp(s, "gen:GenericCityObject", 21)) flush_b();
        else if (!strncmp(s, "bldg:RoofSurface", 16)) roof = 1;
        else if (!strncmp(s, "/bldg:RoofSurface", 17)) roof = 0;
        else if (!strncmp(s, "bldg:GroundSurface", 18)) ground = 1;
        else if (!strncmp(s, "/bldg:GroundSurface", 19)) ground = 0;
        else if (!strncmp(s, "gml:interior", 12)) hole = 1;
        else if (!strncmp(s, "/gml:interior", 13)) hole = 0;
        else if (!strncmp(s, "gml:posList", 11)) { char *g = strchr(s, '>'); if (!g) break; s = g + 1; list = 1; bn = 0; }
        if (!list) continue;
      }
      while (list) {
        while (*s == ' ' || *s == '\n' || *s == '\r' || *s == '\t') s++;
        if (!*s) break;
        char *e; double d = *s == '<' ? 0 : strtod(s, &e);
        if (*s == '<' || e == s) {
          int k = bn / 3; list = 0;
          if (k > 2 && !hole) { if (swap) for (int i = 0; i < k; i++) { double t = b[3 * i]; b[3 * i] = b[3 * i + 1]; b[3 * i + 1] = t; } if (ground) for (int i = 0; i < k; i++) zmin = fmin(zmin, b[3 * i + 2]); if ((roof || any) && nP < 4096) { P[nP].n = k; P[nP].p = malloc(k * 24); memcpy(P[nP].p, b, k * 24); nP++; } }
          break;
        }
        s = e; if (roof || ground || any) { if (bn >= bc) b = realloc(b, (bc = bc * 2 + 3072) * 8); b[bn++] = d; }
      }
      if (list) break;
    }
  }
  flush_b(); fcloseall(); fprintf(stderr, "%ld buildings, %ld bytes, %ld left out\n", nb, bytes, skipped); return 0;
}
