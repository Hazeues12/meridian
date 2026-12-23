#!/usr/bin/env python3
"""Published bus and tram timetables (GTFS) -> public/bus/<name>.json.z, one deflated file a city, plus src/data/local/bus.json (where each city is, and credits).
python3 tools/bake-bus.py catalogue.csv workdir [name ...]. The catalogue is the Mobility Database's (https://mobilitydatabase.org, CC0). Only feeds whose publisher allows
reuse with credit. One ordinary working day, one Saturday and one Sunday: for every route pattern its stops, the seconds from stop to stop and the exact minute each run sets out.
File: { S: [names, lats, lons as steps of 1e-5 degrees], R: [[number, colour, kind]], P: [[route, towards, stops as steps, run times in 10 s, start minutes as steps on a working day, Saturday, Sunday]] }"""
import csv, io, sys, zipfile, collections, json, os, datetime, statistics, math, zlib, urllib.request, traceback
csv.field_size_limit(10**9); TR = ('3', '11', '0', '5', '700', '702', '704', '701', '703', '900', '715', '800', '705')
C = { # name: (feeds, credit, licence, box to keep or None)
 'New York': ([510, 512, 513, 514, 520, 528], 'MTA New York City Transit and MTA Bus', 'MTA developer data terms', None), 'Los Angeles': ([29], 'LA Metro', 'LA Metro developer terms', None), 'San Francisco': ([2886], 'SFMTA', 'SFMTA transit data licence', None),
 'Washington': ([1846], 'WMATA', 'WMATA developer licence', None), 'Boston': ([437], 'MBTA', 'MassDOT developer licence', None), 'Chicago': ([389], 'Chicago Transit Authority', 'CTA developer terms', None), 'Philadelphia': ([502], 'SEPTA', 'SEPTA developer licence', None),
 'Houston': ([2060], 'METRO Houston', 'METRO data terms', None), 'Denver': ([178], 'RTD', 'RTD open data terms', None), 'Dallas': ([152], 'DART', 'DART data terms', None), 'San Diego': ([13], 'San Diego MTS', 'MTS developer terms', None),
 'Toronto': ([732], 'Toronto Transit Commission', 'Open Government Licence Toronto', None), 'Montréal': ([2126], 'Société de transport de Montréal', 'CC BY 4.0', None), 'Vancouver': ([696], 'TransLink', 'TransLink developer terms', None),
 'London': (['https://data.bus-data.dft.gov.uk/timetable/download/gtfs-file/london/'], 'Bus Open Data Service, Department for Transport', 'Open Government Licence v3.0', [51.28, -0.52, 51.70, 0.34]), 'Dublin': ([2635, 2639], 'Transport for Ireland', 'CC BY 4.0', None),
 'Paris': ([1026], 'Île-de-France Mobilités', 'ODbL', [48.78, 2.18, 48.95, 2.50]), 'Berlin': ([3233], 'VBB Verkehrsverbund Berlin-Brandenburg', 'CC BY 4.0', [52.34, 13.10, 52.68, 13.75]), 'Vienna': ([648], 'Wiener Linien, data.gv.at', 'CC BY 4.0', None), 'Brussels': ([3675], 'STIB-MIVB', 'open data licence', None),
 'Rome': ([1294], 'Roma Servizi per la Mobilità', 'CC BY 4.0', None), 'Milan': ([2666], 'ATM, Comune di Milano', 'CC BY 4.0', None), 'Helsinki': ([865], 'HSL', 'CC BY 4.0', [60.13, 24.75, 60.30, 25.15]), 'Warsaw': ([2092], 'ZTM Warszawa', 'CC0', None), 'Lisbon': ([2027], 'Carris Metropolitana', 'open data', None),
 'Tokyo': ([3175], 'Tokyo Metropolitan Bureau of Transportation', 'CC BY 4.0', None), 'Hong Kong': ([1924], 'Transport Department, data.gov.hk', 'DATA.GOV.HK terms', None), 'Melbourne': ([3670], 'Public Transport Victoria', 'CC BY 4.0', [-37.95, 144.80, -37.70, 145.15]), 'Auckland': ([1029], 'Auckland Transport', 'CC BY 4.0', None),
 'Wellington': ([1132], 'Metlink, Greater Wellington', 'CC BY 4.0', None), 'Mexico City': ([1830], 'Gobierno de la Ciudad de México', 'CC BY 4.0', None), 'Santiago': ([3357], 'DTPM', 'DTPM open data', None), 'Buenos Aires': ([1220], 'Gobierno de la Ciudad de Buenos Aires', 'CC BY 2.5 AR', [-34.72, -58.54, -34.52, -58.33]),
}
sec = lambda t: (lambda h, m, s: h * 3600 + m * 60 + s)(*map(int, t.strip().split(':')))
def open_all(path):
    z = zipfile.ZipFile(path); n = [x for x in z.namelist() if x.endswith('.zip')]
    return [zipfile.ZipFile(io.BytesIO(z.read(x))) for x in n] if n else [z] # some publishers put one feed for each kind of service inside another zip
def table(z, n, cols):
    p = next((x for x in z.namelist() if x.split('/')[-1] == n), None)
    if not p: return
    r = csv.reader(io.TextIOWrapper(z.open(p), 'utf-8-sig', errors='replace')); h = [c.strip() for c in next(r)]; ix = [h.index(c) if c in h else -1 for c in cols]; m = max(ix)
    for q in r:
        if len(q) > max(0, min(m, len(h) - 1)) or len(q) >= len(h) - 3: yield [q[i].strip() if 0 <= i < len(q) else '' for i in ix]
def one(z, box, S, sid, R, out):
    rt = {}
    for i, a, b, t, c in table(z, 'routes.txt', ['route_id', 'route_short_name', 'route_long_name', 'route_type', 'route_color']):
        if t in TR or (t.isdigit() and 700 <= int(t) < 800): rt[i] = ((a or b)[:14], c.lower().lstrip('#'), 1 if t in ('0', '5', '900') else 0)
    if not rt: return
    trips, by = {}, collections.Counter()
    for r, s, t, h, d in table(z, 'trips.txt', ['route_id', 'service_id', 'trip_id', 'trip_headsign', 'direction_id']):
        if r in rt: trips[t] = (r, s, h[:34], d); by[s] += 1
    W = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']; cal = [c for c in table(z, 'calendar.txt', ['service_id', 'start_date', 'end_date'] + W) if c[0] in by]; ex = collections.defaultdict(dict)
    for s, d, e in table(z, 'calendar_dates.txt', ['service_id', 'date', 'exception_type']):
        if s in by: ex[d][s] = e
    days = sorted(set(ex) | {c[1] for c in cal} | {c[2] for c in cal}); days = [d for d in days if len(d) == 8]
    if not days: return
    P = lambda k: datetime.datetime.strptime(k, '%Y%m%d'); d, d1 = P(days[0]), P(days[-1]); d = max(d, d1 - datetime.timedelta(days=500)); opts = [[], [], []]
    while d <= d1:
        if d.weekday() in (1, 2, 3, 5, 6):
            k = d.strftime('%Y%m%d'); on = {c[0] for c in cal if c[1] <= k <= c[2] and c[3 + d.weekday()] == '1'}
            for s, e in ex.get(k, {}).items(): on.add(s) if e == '1' else on.discard(s)
            n = sum(by[s] for s in on)
            if n: opts[max(0, d.weekday() - 4)].append((n, k, on))
        d += datetime.timedelta(days=1)
    if not opts[0]: return
    ons = []
    for L, at in zip(opts, (0.7, 0.6, 0.5)): L.sort(key=lambda o: o[0]); ons.append(L[int(len(L) * at)][2] if L else set())
    live = {t for t, v in trips.items() if any(v[1] in on for on in ons)}; fq = collections.defaultdict(list)
    for t, a, b, h in table(z, 'frequencies.txt', ['trip_id', 'start_time', 'end_time', 'headway_secs']):
        if t in live: fq[t].append((sec(a), sec(b), int(float(h))))
    st = {i: (n[:40], float(a), float(o)) for i, n, a, o in table(z, 'stops.txt', ['stop_id', 'stop_name', 'stop_lat', 'stop_lon']) if a and o}; seq = collections.defaultdict(list)
    for t, q, s, a, b in table(z, 'stop_times.txt', ['trip_id', 'stop_sequence', 'stop_id', 'departure_time', 'arrival_time']):
        if t in live and s in st: seq[t].append((int(q), s, a or b))
    pat = collections.defaultdict(list)
    for t, v in seq.items():
        v.sort(); x = [q for q in v if not box or (box[0] < st[q[1]][1] < box[2] and box[1] < st[q[1]][2] < box[3])]
        if len(x) > 2: pat[(trips[t][0], tuple(q[1] for q in x))].append((t, x))
    lines = collections.Counter(); 
    for (r, _), L in pat.items(): lines[r] += len(L)
    for (r, ids), L in pat.items():
        n = sum(sum(max(1, (b - a) // max(60, h)) for a, b, h in fq[t]) if t in fq else 1 for t, _ in L)
        if n < 3 or n < lines[r] * 0.03: continue
        times = []
        for t, x in L[:40]:
            q = [sec(y[2]) if y[2] else None for y in x]
            if q[0] is None: continue
            known = [i for i, y in enumerate(q) if y is not None]
            for a, b in zip(known, known[1:]):
                for i in range(a + 1, b): q[i] = q[a] + (q[b] - q[a]) * (i - a) / (b - a)
            for i in range(known[-1] + 1, len(q)): q[i] = q[i - 1] + 60
            times.append([b - a for a, b in zip(q, q[1:])])
        if not times: continue
        run = [int(max(1, min(250, round(statistics.median(c) / 10)))) for c in zip(*times)]; start = [[], [], []]
        for t, x in L:
            if not x[0][2]: continue
            a0 = sec(x[0][2])
            if t in fq:
                off = a0 - sec(seq[t][0][2]) if seq[t][0][2] else 0
                go = [(q + off) // 60 for a, b, h in fq[t] for q in range(a, b, max(60, h))]
            else: go = [a0 // 60]
            for k, on in enumerate(ons):
                if trips[t][1] in on: start[k] += go
        start = [sorted(set(s % 1440 for s in v)) for v in start]; si = []
        for i in ids:
            if (z, i) not in sid: sid[(z, i)] = len(S); S.append(st[i])
            si.append(sid[(z, i)])
        rk = rt[r]
        if rk not in R: R[rk] = len(R)
        head = collections.Counter(trips[t][2] for t, _ in L).most_common(1)[0][0] or st[ids[-1]][0][:34]; out.append([R[rk], head, si, run, *start])
def step(a): return [a[0]] + [y - x for x, y in zip(a, a[1:])] if a else []
def main():
    cat = {r['mdb_source_id']: r for r in csv.DictReader(open(sys.argv[1], encoding='utf-8-sig'))}; W = sys.argv[2]; os.makedirs('public/bus', exist_ok=True); only = sys.argv[3:]
    for name in only or C:
        feeds, by, lic, box = C[name]; f = 'public/bus/' + name.lower().replace(' ', '-').replace('é', 'e') + '.json.z'; S, sid, R, out = [], {}, {}, []
        try:
            for i in feeds:
                p = f'{W}/bus-{str(i).split("/")[-2] if isinstance(i, str) else i}.zip'
                if not os.path.exists(p):
                    q = [i] if isinstance(i, str) else [u for u in (cat[str(i)]['urls.latest'], cat[str(i)]['urls.direct_download']) if u]
                    for u in q:
                        try: open(p, 'wb').write(urllib.request.urlopen(urllib.request.Request(u, headers={'user-agent': 'Mozilla/5.0'}), timeout=240).read()); break
                        except Exception as e: print(name, i, 'no', str(e)[:80], flush=True)
                for z in open_all(p): one(z, box, S, sid, R, out)
                os.remove(p)
            if not out: print(name, 'nothing', flush=True); continue
            order = sorted(range(len(S)), key=lambda i: (round(S[i][1], 2), S[i][2])); to = {o: n for n, o in enumerate(order)}; S = [S[o] for o in order]
            for p in out: p[2] = step([to[i] for i in p[2]]); p[4:] = [step(v) for v in p[4:]]
            out.sort(key=lambda p: p[0]); d = {'S': [[s[0] for s in S], step([round(s[1] * 1e5) for s in S]), step([round(s[2] * 1e5) for s in S])], 'R': [list(k) for k in R], 'P': out}
            b = zlib.compress(json.dumps(d, separators=(',', ':'), ensure_ascii=False).encode(), 9); open(f, 'wb').write(b); la, lo = [s[1] for s in S], [s[2] for s in S]
            json.dump([name, os.path.basename(f), by, lic, [round(min(la), 3), round(min(lo), 3), round(max(la), 3), round(max(lo), 3)]], open(f'{W}/bus-{name}.meta', 'w'), ensure_ascii=False)
            print(name, len(S), 'stops', len(R), 'routes', len(out), 'patterns', [sum(len(p[k]) for p in out) for k in (4, 5, 6)], 'runs', len(b) // 1024, 'KB', flush=True)
        except Exception: print(name, 'failed', traceback.format_exc()[-300:], flush=True)
    M = [json.load(open(f'{W}/{x}')) for x in sorted(os.listdir(W)) if x.startswith('bus-') and x.endswith('.meta')]; json.dump({'C': M}, open('src/data/local/bus.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(len(M), 'cities')
main()
