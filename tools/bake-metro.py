#!/usr/bin/env python3
"""Published metro timetables (GTFS) -> src/data/local/metro.json, small enough to ship.
python3 tools/bake-metro.py catalogue.csv workdir. The catalogue is the Mobility Database's (https://mobilitydatabase.org, CC0).
Only feeds whose licence allows reuse with credit. Keeps, for the metro lines (route type 1) on one ordinary weekday: stations, the track between
them, seconds from stop to stop, and the minute each train sets out. Nothing else from the feeds is kept."""
import zlib, csv, io, sys, zipfile, collections, json, os, datetime, subprocess, statistics, math
csv.field_size_limit(10**9)
# catalogue id: (name shown, credit, licence, only these agencies or None)
FEEDS = {
 516: ('New York City Subway', 'MTA New York City Transit', 'MTA developer data terms'), 53: ('BART', 'San Francisco Bay Area Rapid Transit District', 'BART developer licence'),
 30: ('Los Angeles Metro Rail', 'LA Metro', 'LA Metro developer terms'), 437: ('Boston subway', 'MBTA', 'MassDOT developer licence'), 389: ('Chicago L', 'Chicago Transit Authority', 'CTA developer terms'),
 502: ('SEPTA Metro', 'SEPTA', 'SEPTA developer licence'), 368: ('MARTA', 'MARTA', 'MARTA developer terms'), 732: ('Toronto subway', 'Toronto Transit Commission', 'Open Government Licence Toronto'),
 2126: ('Montréal métro', 'Société de transport de Montréal', 'CC BY 4.0'), 696: ('SkyTrain', 'TransLink', 'TransLink developer terms'),
 3233: ('Berlin U-Bahn', 'VBB Verkehrsverbund Berlin-Brandenburg', 'CC BY 4.0'), 3362: ('Hamburg U-Bahn', 'Hamburger Verkehrsverbund', 'dl-de/by-2-0'), 779: ('Munich U-Bahn', 'MVV', 'CC BY 4.0'),
 648: ('Vienna U-Bahn', 'Wiener Linien, data.gv.at', 'CC BY 4.0'), 1026: ('Paris Métro', 'Île-de-France Mobilités', 'ODbL'), 2006: ('Lyon métro', 'Sytral / TCL', 'Licence Ouverte'), 2152: ('Lille métro', 'Ilévia', 'Licence Ouverte'),
 794: ('Metro de Madrid', 'Consorcio Regional de Transportes de Madrid', 'CRTM open data licence'), 3052: ('Metro Bilbao', 'Metro Bilbao', 'CC BY 4.0'), 2092: ('Warsaw Metro', 'ZTM Warszawa', 'CC0'),
 2848: ('Sofia Metro', 'Sofia Urban Mobility Centre', 'open data'), 1088: ('Brussels metro', 'STIB-MIVB', 'open data licence'), 3675: ('Brussels metro', 'STIB-MIVB', 'open data licence'), 1294: ('Rome Metro', 'Roma Servizi per la Mobilità', 'CC BY 4.0'), 2666: ('Milan Metro', 'ATM / Comune di Milano', 'CC BY 4.0'),
 1078: ('Oslo T-bane', 'Entur', 'NLOD'), 865: ('Helsinki metro', 'HSL', 'CC BY 4.0'), 990: ('Budapest Metro', 'BKK', 'BKK open data'), 3221: ('Athens Metro', 'OASA', 'open data'),
 3176: ('Toei Subway', 'Tokyo Metropolitan Bureau of Transportation', 'CC BY 4.0'), 3051: ('Singapore MRT', 'Land Transport Authority', 'Singapore Open Data Licence'), 2457: ('Hyderabad Metro', 'Hyderabad Metro Rail', 'HMRL open data'), 3668: ('Delhi Metro', 'DMRC, Delhi open transit data', 'open data'),
 3357: ('Santiago Metro', 'DTPM', 'DTPM open data'), 1830: ('Mexico City Metro', 'Gobierno de la Ciudad de México', 'CC BY 4.0'), 1824: ('İzmir Metro', 'İzmir Büyükşehir Belediyesi', 'open data'), 1017: ('Metro de Málaga', 'Metro de Málaga', 'open data'),
}
def rows(z, n):
    p = next((x for x in z.namelist() if x.split('/')[-1] == n), None)
    if not p: return
    yield from csv.DictReader(io.TextIOWrapper(z.open(p), 'utf-8-sig', errors='replace'))
def enc(pts):
    out, a, b = [], 0, 0
    def e(v):
        v = ~(v << 1) if v < 0 else v << 1
        while v >= 32: out.append(chr((32 | (v & 31)) + 63)); v >>= 5
        out.append(chr(v + 63))
    for la, lo in pts:
        x, y = round(la * 1e5), round(lo * 1e5); e(x - a); e(y - b); a, b = x, y
    return ''.join(out)
def slim(p, tol):
    if len(p) < 3: return p
    k = math.cos(math.radians(p[0][0])); q = [(a * 111320, b * 111320 * k) for a, b in p]; keep = {0, len(p) - 1}; st = [(0, len(p) - 1)]
    while st:
        i, j = st.pop(); ax, ay = q[i]; bx, by = q[j]; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy); m, bi = tol, -1
        for t in range(i + 1, j):
            x, y = q[t][0] - ax, q[t][1] - ay; d = abs(x * dy - y * dx) / L if L > 1 else math.hypot(x, y)
            if d > m: m, bi = d, t
        if bi > 0: keep.add(bi); st += [(i, bi), (bi, j)]
    return [p[i] for i in sorted(keep)]
sec = lambda t: (lambda h, m, s: h * 3600 + m * 60 + s)(*map(int, t.strip().split(':')))
def feed(path, meta):
    z = zipfile.ZipFile(path); R = {r['route_id']: r for r in rows(z, 'routes.txt') if (r.get('route_type') or '').strip() in ('1', '401', '402', '400') or (meta[0] in ('SkyTrain', 'BART') and r['route_type'] in ('1',))}
    if not R: return None
    trips = {}; bysv = collections.Counter()
    for t in rows(z, 'trips.txt'):
        if t['route_id'] in R: trips[t['trip_id']] = (t['route_id'], (t.get('direction_id') or '0').strip() or '0', t['service_id'], t.get('shape_id') or ''); bysv[t['service_id']] += 1
    if not trips: return None
    cal = [c for c in rows(z, 'calendar.txt') or [] if c['service_id'] in bysv]; ex = collections.defaultdict(dict)
    for e in rows(z, 'calendar_dates.txt') or []:
        if e['service_id'] in bysv: ex[e['date']][e['service_id']] = e['exception_type'].strip()
    days = sorted(set(ex) | {c['start_date'] for c in cal} | {c['end_date'] for c in cal}); d0, d1 = (datetime.datetime.strptime(x.strip(), '%Y%m%d') for x in (days[0], days[-1])); best = (0, None, None); d1 = min(d1, d0 + datetime.timedelta(days=370)); tot = collections.Counter(); d = d0; opts = []; ends = [[], []]
    while d <= d1:
        if d.weekday() in (1, 2, 3, 5, 6):
            k = d.strftime('%Y%m%d'); on = {c['service_id'] for c in cal if c['start_date'].strip() <= k <= c['end_date'].strip() and c[('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')[d.weekday()]].strip() == '1'}
            for s, x in ex.get(k, {}).items(): on.add(s) if x == '1' else on.discard(s)
            (ends[d.weekday() - 5] if d.weekday() > 4 else opts).append((sum(bysv[s] for s in on), k, on))
        d += datetime.timedelta(days=1)
    opts = sorted((o for o in opts if o[0]), key=lambda o: o[0])
    if not opts: return None
    n, day, on = opts[int(len(opts) * 0.6)]  # an ordinary weekday, not the busiest
    ends = [(lambda L: L[len(L) // 2][2] if L else set())(sorted((o for o in L if o[0]), key=lambda o: o[0])) for L in ends]
    freq = collections.defaultdict(list)
    for q in rows(z, 'frequencies.txt') or []:
        if q['trip_id'] in trips: freq[q['trip_id']].append((sec(q['start_time']), sec(q['end_time']), int(q['headway_secs'])))
    live = {t for t, v in trips.items() if v[2] in on or v[2] in ends[0] or v[2] in ends[1]}; seq = collections.defaultdict(list)
    for s in rows(z, 'stop_times.txt'):
        if s['trip_id'] in live: seq[s['trip_id']].append((int(s['stop_sequence']), s['stop_id'], s.get('arrival_time') or s.get('departure_time') or '', s.get('departure_time') or s.get('arrival_time') or ''))
    want = {x[1] for v in seq.values() for x in v}; allst = {s['stop_id']: s for s in rows(z, 'stops.txt')}; S, idx = [], {}
    def st(i):
        s = allst[i]; p = allst.get((s.get('parent_station') or '').strip()) or s; key = p['stop_id']
        if key not in idx: idx[key] = len(S); S.append([p['stop_name'].strip()[:48], round(float(s['stop_lat']), 5), round(float(s['stop_lon']), 5)])
        return idx[key]
    pats = collections.defaultdict(list); late = [collections.defaultdict(list), collections.defaultdict(list)]
    for t, v in seq.items():
        v.sort(); ids = []
        for x in v:
            q = st(x[1])
            if not ids or ids[-1] != q: ids.append(q)
        if len(ids) > 1:
            if trips[t][2] in on: pats[(trips[t][0], trips[t][1], tuple(ids))].append(t)
            for e, L in zip(ends, late):
                if trips[t][2] in e: L[(trips[t][0], trips[t][1])].append((tuple(ids), t))
    shp_need, chosen = set(), []
    per = collections.defaultdict(list)
    for (r, d, ids), ts in pats.items(): per[(r, d)].append((ids, ts))
    for (r, d), L in per.items():
        tn = sum(len(t) for _, t in L); L.sort(key=lambda q: (-len(q[1]) * len(q[0]))); used = []
        for ids, ts in L: # a short working is folded into the line it runs along
            host = next((u for u in used if any(tuple(u[0][i:i + len(ids)]) == ids for i in range(len(u[0]) - len(ids) + 1))), None)
            if host: host[1].extend(ts)
            elif len(used) < 4 and (not used or len(ts) >= tn * 0.12): used.append([ids, list(ts), ts])
        extra = [collections.defaultdict(list), collections.defaultdict(list)] # Saturday's and Sunday's trains go with the line whose stations they call at
        for L, X in zip(late, extra):
            for q, t in L[(r, d)]:
                u = next((u for u in used if any(tuple(u[0][i:i + len(q)]) == q for i in range(len(u[0]) - len(q) + 1))), None)
                if u: X[tuple(u[0])].append(t)
        def leaves(ts):
            c = []
            for t in ts:
                x = seq[t][0]; at = x[3] or x[2]
                if t in freq:
                    for a, b, h in freq[t]:
                        for q in range(a, b, max(30, h)): c.append((q // 60) % 1440)
                elif at: c.append((sec(at) // 60) % 1440)
            return c
        for ids, ts, own in used:
            c = leaves(ts); w = [sorted(set(leaves(X[tuple(ids)]))) for X in extra]
            runs = [[] for _ in ids[1:]]
            for t in own[:60]:
                v = seq[t]
                if len(v) != len(ids): continue
                for i in range(1, len(v)):
                    if v[i][2] and v[i - 1][3]: runs[i - 1].append(sec(v[i][2]) - sec(v[i - 1][3]))
            k = math.cos(math.radians(S[ids[0]][1])); geo = [math.hypot((S[a][1] - S[b][1]) * 111320, (S[a][2] - S[b][2]) * 111320 * k) for a, b in zip(ids, ids[1:])]
            run = [int(max(30, min(1500, statistics.median(q) if q and statistics.median(q) > 0 else g / 11 + 25))) for q, g in zip(runs, geo)]
            sh = trips[own[len(own) // 2]][3]; shp_need.add(sh); chosen.append([r, d, ids, run, c, sh, w])
    shp = collections.defaultdict(list)
    for q in rows(z, 'shapes.txt') or []:
        if q['shape_id'] in shp_need: shp[q['shape_id']].append((float(q['shape_pt_sequence']), float(q['shape_pt_lat']), float(q['shape_pt_lon'])))
    ro, P = [], []; rid = {}
    for r, d, ids, run, c, sh, w in chosen:
        if len(c) < 8: continue
        c = sorted(set(c))
        if r not in rid:
            q = R[r]; rid[r] = len(ro); ro.append([(q.get('route_short_name') or q.get('route_long_name') or '').strip()[:18], (q.get('route_color') or '').strip().lower().lstrip('#') or '2b5fa8'])
        rev = next((i for i, p in enumerate(P) if p[0] == rid[r] and p[2] == list(ids[::-1])), None); pts = [(a, b) for _, a, b in sorted(shp.get(sh, []))]
        if rev is None: # only the track between the first and last station of the pattern
            path = pts if len(pts) > 1 else [(S[i][1], S[i][2]) for i in ids]
            if len(pts) > 1:
                near = lambda s: min(range(len(pts)), key=lambda i: (pts[i][0] - s[1]) ** 2 + ((pts[i][1] - s[2]) * 0.75) ** 2); a, b = near(S[ids[0]]), near(S[ids[-1]]); path = pts[min(a, b):max(a, b) + 1]
                if a > b: path = path[::-1]
                if len(path) < 2 or ids[0] == ids[-1]: path = pts
        P.append([rid[r], -1 if rev is None else rev, list(ids), run, c, enc(slim(path, 9)) if rev is None else '', w])
    if not P: return None
    keep = sorted({i for p in P for i in p[2]}); m = {o: n for n, o in enumerate(keep)}
    for p in P: p[2] = [m[i] for i in p[2]]
    return {'name': meta[0], 'by': meta[1], 'lic': meta[2], 'day': day, 'S': [S[i] for i in keep], 'R': ro, 'P': P}
import re
CLEAN = re.compile(r"\s*[-–(,:]*\s*\b(north|south|east|west)(bound)?\b( platform)?\)?$|\s*[-–]?\s*(platform|quai|vía|via|gleis|bstg)\s*\w*$|\s*\((subway|u|metro)\)$|\s+(station|subway)$", re.I)
def merge(r):
    'One entry a station: feeds without parent stations list each platform on its own.'
    S, to, at = [], {}, {}
    for i, (n, la, lo) in enumerate(r['S']):
        c = n
        for _ in range(3): c = CLEAN.sub('', c).strip() or c
        j = next((j for j in at.get(c.lower(), []) if math.hypot((S[j][1] - la) * 111320, (S[j][2] - lo) * 111320 * math.cos(math.radians(la))) < 230), None)
        if j is None: j = len(S); S.append([c, la, lo]); at.setdefault(c.lower(), []).append(j)
        to[i] = j
    r['S'] = S; keep = []; old = {}
    for n, p in enumerate(r['P']):
        ids, run, t = [], [], 0
        for k, i in enumerate(p[2]):
            if k: t += p[3][k - 1]
            if not ids or ids[-1] != to[i]:
                if ids: run.append(min(1500, max(30, t)))
                ids.append(to[i]); t = 0
        p[2], p[3] = ids, run
    for n, p in enumerate(r['P']): # the way back along the same stations needs no track of its own
        if p[1] < 0:
            m = next((q for q in range(n) if r['P'][q][1] < 0 and r['P'][q][0] == p[0] and r['P'][q][2] == p[2][::-1]), None)
            if m is not None: p[1], p[5] = m, ''
    return r
def mins(c):
    'Start minutes as text: steps from the last one, one letter each from ( on, ~ standing for 84 more.'
    o, w = '', 0
    for m in c:
        d = m - w; w = m
        while d >= 84: o += '~'; d -= 84
        o += chr(40 + d)
    return o
DROP = {'İzmir Metro', 'MARTA', 'Budapest Metro', 'Athens Metro'} # coordinates broken in the feed, or no licence stated in the catalogue
if __name__ == '__main__':
    cat = {int(r['mdb_source_id']): r for r in csv.DictReader(open(sys.argv[1], encoding='utf-8-sig'))}; W = sys.argv[2]; out = []; have = set()
    for i, meta in FEEDS.items():
        c = f'{W}/w{i}.json'
        if not os.path.exists(c):
            f = f'{W}/{i}.zip'; got = False
            for u in (cat[i]['urls.latest'], cat[i]['urls.direct_download']):
                if u and subprocess.run(['curl', '-sfL', '-m', '240', '-o', f, u]).returncode == 0 and zipfile.is_zipfile(f): got = True; break
            try: r = feed(f, meta) if got else None
            except Exception as e: r = None; print(i, meta[0], 'ERROR', repr(e)[:160], flush=True)
            json.dump(r, open(c, 'w'))
            if os.path.exists(f): print(i, os.path.getsize(f) >> 20, 'MB', flush=True); os.remove(f)
        r = json.load(open(c)); print(i, meta[0], 'none' if not r else f"{len(r['S'])} stations {len(r['P'])} patterns {sum(len(p[4]) for p in r['P'])} trains {r['day']}", flush=True)
        if r and meta[0] not in have and meta[0] not in DROP: out.append(merge(r)); have.add(meta[0])
    ends = {}
    for s in out:
        ends[s['name']] = [[mins(v) for v in (p.pop() if len(p) > 6 else [[], []])] for p in s['P']]
        for p in s['P']: p[4] = mins(p[4])
    open('public/bus/metro-weekend.json.z', 'wb').write(zlib.compress(json.dumps(ends, ensure_ascii=False, separators=(',', ':')).encode(), 9)) # Saturday and Sunday, fetched when needed
    json.dump({'v': 2, 'systems': out}, open('src/data/local/metro.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(len(out), os.path.getsize('src/data/local/metro.json') >> 10, 'KB')
