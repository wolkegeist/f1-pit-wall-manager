import json, math, sys
src, dst = sys.argv[1], sys.argv[2]
d = json.load(open(src))
F = {f['properties']['id']: f for f in d['features']}
# id, gp name (vi), dates, laps, base lap s, compounds H/M/S, abrasion, stress, pit loss s, SC prob, rain prob, overtake difficulty (1 easy-5 hard), official turns, named corners {turn:name}, sourced flags
R = [
("bh-2002","Bahrain","12–14/3",57,96,[1,2,3],5,4,23,.3,.02,2,15,{1:"Turn 1",4:"Turn 4",10:"Turn 10"}),
("sa-2021","Ả Rập Xê Út","",50,92,[2,3,4],2,3,20,.6,.02,3,27,{13:"Banked hairpin",27:"Final corner"}),
("au-1953","Úc","",58,82,[3,4,5],2,3,19,.5,.1,3,14,{1:"Jones",3:"Sports Centre",11:"Waite"}),
("jp-1962","Nhật Bản","",53,94,[1,2,3],3,5,22,.3,.2,4,18,{1:"First Curve",3:"S Curves",7:"Dunlop",8:"Degner 1",11:"Hairpin",13:"Spoon",15:"130R",16:"Casio Triangle"}),
("cn-2004","Trung Quốc","",56,97,[2,3,4],3,3,23,.3,.2,2,16,{1:"Snail (T1)",14:"Hairpin"}),
("us-2022","Miami","",57,91,[3,4,5],2,3,21,.5,.1,3,19,{11:"Chicane",17:"Hairpin"}),
("ca-1978","Canada","21–23/5",70,76,[3,4,5],3,2,18,.6,.2,2,14,{1:"Virage Senna",10:"L'Epingle",14:"Wall of Champions"}),
("mc-1929","Monaco","4–6/6",78,75,[3,4,5],1,1,20,.5,.1,5,19,{1:"Sainte Dévote",3:"Massenet",4:"Casino",5:"Mirabeau",6:"Grand Hotel Hairpin",8:"Portier",10:"Nouvelle Chicane",12:"Tabac",13:"Piscine",18:"La Rascasse",19:"Anthony Noghès"}),
("pt-2008","Bồ Đào Nha","",66,82,[1,2,3],4,4,22,.3,.05,3,15,{1:"Primeira",15:"Galp"}),
("gb-1948","Anh","",52,90,[1,2,3],3,5,20,.3,.3,2,18,{1:"Abbey",3:"Village",4:"The Loop",6:"Brooklands",7:"Luffield",9:"Copse",10:"Maggotts",11:"Becketts",13:"Chapel",15:"Stowe",16:"Vale",17:"Club"}),
("at-1969","Áo","",71,69,[2,3,4],3,3,20,.3,.15,2,10,{1:"Niki Lauda",3:"Remus",4:"Schlossgold"}),
("be-1925","Bỉ","",44,108,[2,3,4],3,4,18,.3,.35,2,19,{1:"La Source",2:"Eau Rouge",3:"Raidillon",5:"Les Combes",8:"Bruxelles",10:"Pouhon",15:"Stavelot",17:"Blanchimont",18:"Bus Stop"}),
("hu-1986","Hungary","30/7–1/8",70,81,[3,4,5],3,3,21,.3,.1,4,14,{1:"Turn 1",4:"Turn 4",11:"Turn 11"}),
("it-1922","Ý (Monza)","3–5/9",53,85,[2,3,4],2,3,24,.3,.1,2,11,{1:"Variante del Rettifilo",3:"Curva Biassono",4:"Variante della Roggia",6:"Lesmo 1",7:"Lesmo 2",8:"Variante Ascari",11:"Curva Alboreto"}),
("es-2026","Tây Ban Nha (Madrid)","",57,92,[2,3,4],3,3,22,.4,.05,3,22,{12:"La Monumental"}),
("az-2016","Azerbaijan","",51,106,[3,4,5],1,3,20,.7,.05,2,20,{1:"Turn 1",8:"Castle section",16:"Turn 16"}),
("tr-2005","Thổ Nhĩ Kỳ","",58,88,[1,2,3],3,5,22,.3,.1,2,14,{1:"Turn 1",8:"Turn 8",12:"Turn 12"}),
("sg-2008","Singapore","8–10/10",62,96,[3,4,5],3,3,28,.8,.15,4,19,{1:"Sheares",7:"Memorial",14:"Turn 14"}),
("us-2012","Mỹ (Austin)","",56,99,[2,3,4],3,4,21,.3,.05,2,20,{1:"Turn 1",3:"Esses",12:"Turn 12"}),
("mx-1962","Mexico City","",71,81,[2,3,4],2,2,22,.3,.05,3,17,{1:"Turn 1",12:"Foro Sol",17:"Peraltada"}),
("br-1940","São Paulo","",71,74,[2,3,4],2,4,21,.4,.35,2,15,{1:"Senna S",4:"Descida do Lago",8:"Laranjinha",10:"Bico de Pato",12:"Junção"}),
("us-2023","Las Vegas","",50,97,[3,4,5],2,2,20,.5,.02,2,17,{5:"Turn 5",14:"Sphere"}),
("qa-2004","Qatar","",57,85,[1,2,3],4,5,26,.3,.02,3,16,{1:"Turn 1",10:"Turn 10"}),
("ae-2009","Abu Dhabi","10–12/12",58,88,[3,4,5],2,3,22,.3,.02,2,16,{5:"Hairpin",9:"Turn 9"}),
]
N = 400
out = []
for (cid, gp, date, laps, base, cmp, abr, stress, pit, sc, rain, ovd, nt, names) in R:
    f = F[cid]; c = f['geometry']['coordinates']
    if f['geometry']['type'] == 'MultiLineString': c = c[0]
    lat0 = sum(p[1] for p in c) / len(c)
    pts = [(p[0] * math.cos(math.radians(lat0)), -p[1]) for p in c]
    if pts[0] != pts[-1]: pts.append(pts[0])
    seg = [math.dist(a, b) for a, b in zip(pts, pts[1:])]
    L = sum(seg); cum = [0]
    for s in seg: cum.append(cum[-1] + s)
    res = []; j = 0
    for k in range(N):
        t = L * k / N
        while cum[j + 1] < t: j += 1
        u = (t - cum[j]) / (seg[j] or 1)
        res.append((pts[j][0] + (pts[j + 1][0] - pts[j][0]) * u, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u))
    xs = [p[0] for p in res]; ys = [p[1] for p in res]
    w = max(xs) - min(xs); h = max(ys) - min(ys); sc_ = 900 / max(w, h)
    ox = (1000 - w * sc_) / 2; oy = (1000 - h * sc_) / 2
    P = [[round((x - min(xs)) * sc_ + ox), round((y - min(ys)) * sc_ + oy)] for x, y in res]
    length_m = f['properties'].get('length') or 5000
    ds = length_m / N
    # curvature
    hd = [math.atan2(P[(i + 1) % N][1] - P[i][1], P[(i + 1) % N][0] - P[i][0]) for i in range(N)]
    def dang(a, b):
        x = b - a
        while x > math.pi: x -= 2 * math.pi
        while x < -math.pi: x += 2 * math.pi
        return x
    W = 2
    kap = [abs(dang(hd[(i - W) % N], hd[(i + W) % N])) / (2 * W * ds) for i in range(N)]
    kap = [(kap[(i - 1) % N] + kap[i] + kap[(i + 1) % N]) / 3 for i in range(N)]
    g = 9.81; alat = 4.2 * g; vmax = 340 / 3.6
    vc = [min(vmax, math.sqrt(alat / k) if k > 1e-6 else vmax) for k in kap]
    v = vc[:]
    for _ in range(3):
        for i in range(N):  # accel
            p = v[(i - 1) % N]; a = g * max(0.25, 1.2 - p / vmax)
            v[i] = min(v[i], math.sqrt(p * p + 2 * a * ds))
        for i in range(N - 1, -1, -1):  # brake
            n_ = v[(i + 1) % N]; v[i] = min(v[i], math.sqrt(n_ * n_ + 2 * 4.5 * g * ds))
    lap_sim = sum(ds / x for x in v)
    kmh = [round(x * 3.6) for x in v]
    # corners: local minima of speed
    mins = [i for i in range(N) if kmh[i] < 315 and kmh[i] <= kmh[(i - 1) % N] and kmh[i] < kmh[(i + 1) % N]]
    merged = []
    for i in mins:
        if merged and (i - merged[-1]) * ds < 60:
            if kmh[i] < kmh[merged[-1]]: merged[-1] = i
        else: merged.append(i)
    if len(merged) > 1 and (merged[0] + N - merged[-1]) * ds < 60:
        merged.pop()
    if len(merged) > nt:
        keep = sorted(sorted(merged, key=lambda i: kmh[i])[:nt]); merged = keep
    M = len(merged)
    tnum = [round(k * (nt - 1) / max(1, M - 1)) + 1 for k in range(M)]
    nm = {}
    for tn, name in names.items():
        nm[round((tn - 1) / max(1, nt - 1) * (M - 1))] = name
    corners = [{"i": i, "t": tnum[k], "n": nm.get(k, "")} for k, i in enumerate(merged)]
    # straights: runs of high speed
    runs = []; i = 0; fast = [x > 265 for x in kmh]
    start = next((k for k in range(N) if not fast[k]), 0)
    k = 0; cur = None
    for s in range(N):
        idx = (start + s) % N
        if fast[idx]:
            if cur is None: cur = [idx, idx]
            else: cur[1] = idx
        elif cur: runs.append(cur); cur = None
    if cur: runs.append(cur)
    runs = sorted(runs, key=lambda r: -((r[1] - r[0]) % N))
    nz = 3 if length_m > 5800 else 2
    zones = [r for r in runs[:nz] if ((r[1] - r[0]) % N) * ds > 300]
    if not zones:
        fast2 = [x > 200 for x in kmh]; cur = None; r2 = []
        for idx in range(N):
            if fast2[idx]:
                cur = [idx, idx] if cur is None else [cur[0], idx]
            elif cur: r2.append(cur); cur = None
        if cur: r2.append(cur)
        zones = sorted(r2, key=lambda r: -(r[1] - r[0]))[:1]
    out.append({"id": cid, "gp": gp, "date": date, "name": f['properties']['Name'], "loc": f['properties'].get('Location'),
                "km": round(length_m / 1000, 3), "laps": laps, "base": base, "cmp": cmp, "abr": abr, "stress": stress,
                "pit": pit, "sc": sc, "rain": rain, "ovd": ovd, "turns": nt, "p": P, "v": kmh, "lapsim": round(lap_sim, 2),
                "corners": corners, "zones": zones, "sec": [N // 3, 2 * N // 3]})
    print(cid, len(corners), "/", nt, "corners", "zones", [round(((r[1]-r[0]) % N) * ds) for r in zones], "lapsim", round(lap_sim, 1), "min", min(kmh), "max", max(kmh))
open(dst, "w").write("window.TRACKS=" + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ";")
