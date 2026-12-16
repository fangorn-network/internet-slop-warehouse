"""Bake USGS 3DEP elevation, NAIP imagery, OpenStreetMap and 3DEP lidar into ./data for the Hoover Dam walk.

    python prepare.py <raw dir> <out dir>      (needs numpy, pillow, laspy[lazrs])

Local frame: meters, x east, z south, y elevation (NAVD88), origin at UTM 11N (703713, 3987920).
The raw dir holds what README.md lists.
"""
import glob, gzip, json, math, sys
from pathlib import Path
import xml.etree.ElementTree as ET
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RAW, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(exist_ok=True)
E0, N0 = 703713, 3987920
RINGS = {"core": (1024, 1), "mid": (3072, 4), "far": (12288, 24)}   # size in m, cell in m
LAKE, RIVER = 329.55, 196.6


def utm(lat, lon, lon0=-117.0):
    a, f = 6378137.0, 1 / 298.257222101
    n = f / (2 - f)
    A = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64)
    al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240]
    p, l, e = np.radians(lat), np.radians(np.asarray(lon) - lon0), 2 * math.sqrt(n) / (1 + n)
    t = np.sinh(np.arctanh(np.sin(p)) - e * np.arctanh(e * np.sin(p)))
    x, y = np.arctan2(t, np.cos(l)), np.arctanh(np.sin(l) / np.sqrt(1 + t * t))
    nn = x + sum(al[j - 1] * np.sin(2 * j * x) * np.cosh(2 * j * y) for j in (1, 2, 3))
    ee = y + sum(al[j - 1] * np.cos(2 * j * x) * np.sinh(2 * j * y) for j in (1, 2, 3))
    return 500000 + .9996 * A * ee - E0, N0 - .9996 * A * nn


# ---------- elevation and water ----------
dem, wet = {}, {}
for k, (size, cell) in RINGS.items():
    z = np.array(Image.open(RAW / f"d_{k}.tif")).astype("f8")
    gy, gx = np.gradient(z)
    flat = np.hypot(gx, gy) < .05 * cell
    lake, river = (abs(z - LAKE) < .3) & flat, z < 197.3
    dem[k] = z.copy()
    wet[k] = (lake, river)
    z[lake] = LAKE - 7
    z[river] = np.minimum(z[river], RIVER - 5)
    q = np.rint(z * 50).astype("i8")
    d = np.diff(q, axis=1, prepend=0).astype("u2")
    b = np.concatenate([(d & 255).astype("u1").ravel(), (d >> 8).astype("u1").ravel()])
    (OUT / f"{k}.bin.gz").write_bytes(gzip.compress(b.tobytes(), 9, mtime=0))


def grow(m, n):
    for _ in range(n):
        o = m.copy(); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]; m = o
    return m


def runs(m, size, cell):
    out = []
    for r in range(m.shape[0]):
        e = np.flatnonzero(np.diff(np.r_[0, m[r].astype(int), 0]))
        out += [[round(s * cell - size / 2 - cell / 2), round(r * cell - size / 2 - cell / 2), int((t - s) * cell), cell] for s, t in zip(e[::2], e[1::2])]
    return out


water = {}
for i, name in enumerate(("lake", "river")):
    far = grow(wet["far"][i], 1)
    c = np.arange(far.shape[0]) * 24 - 6144
    X, Z = np.meshgrid(c, c)
    far &= ~((abs(X) < 1536 - 12) & (abs(Z) < 1536 - 12))
    water[name] = runs(grow(wet["mid"][i], 2), 3072, 4) + runs(far, 12288, 24)


def H(x, z):
    """Bilinear ground height."""
    for k, (size, cell) in RINGS.items():
        if max(abs(x), abs(z)) <= size / 2:
            u, v = (x + size / 2) / cell, (z + size / 2) / cell
            i, j = min(int(v), dem[k].shape[0] - 2), min(int(u), dem[k].shape[1] - 2)
            a, b = v - i, u - j; d = dem[k]
            return (1 - a) * ((1 - b) * d[i, j] + b * d[i, j + 1]) + a * ((1 - b) * d[i + 1, j] + b * d[i + 1, j + 1])


# ---------- OpenStreetMap ----------
root = ET.parse(RAW / "h.osm").getroot()
nodes = {}
for n in root.iter("node"):
    x, z = utm(float(n.get("lat")), float(n.get("lon")))
    nodes[n.get("id")] = (round(float(x), 2), round(float(z), 2), {t.get("k"): t.get("v") for t in n.findall("tag")})
ways = [({t.get("k"): t.get("v") for t in w.findall("tag")}, [nodes[r.get("ref")][:2] for r in w.findall("nd")], [r.get("ref") for r in w.findall("nd")]) for w in root.iter("way")]

bridge = next(p for t, p, _ in ways if t.get("man_made") == "bridge" and "Tillman" in t.get("name", ""))

# ---------- imagery: NAIP, Nevada matched to Arizona, shadows lifted ----------
def imagery(k, px, quality):
    size = RINGS[k][0]
    im = np.asarray(Image.open(RAW / f"n_{k}.jpg").convert("RGB")).astype("f4") / 255
    n = im.shape[0]
    az = np.array(Image.open(RAW / f"az_{k}.png").convert("RGBA"))
    print(k, "az corners", az[0, 0], az[-1, -1])
    az = (az[..., 3] > 128) & (az[..., :3].sum(2) > 12) & (az[..., :3].sum(2) < 760)
    az = np.array(Image.fromarray((az * 255).astype("u1")).resize((n, n))) > 127
    z = wet[k][0] | wet[k][1]
    land = ~(np.array(Image.fromarray((grow(z, 3) * 255).astype("u1")).resize((n, n))) > 127)
    lg = np.log(im + .03)
    for c in range(3):                                  # match the two states' exposure and color cast
        s, t = lg[..., c][land & ~az], lg[..., c][land & az]
        lg[..., c] = np.where(az, lg[..., c], (lg[..., c] - s.mean()) * (.4 + .6 * t.std() / s.std()) + t.mean() + .08)
    im = np.clip(np.exp(lg) - .03, 0, 1)
    L = im @ np.array([.3, .59, .11], "f4")
    B = np.asarray(Image.fromarray((L * 255).clip(0, 255).astype("u1")).filter(ImageFilter.GaussianBlur(n / size * 5))).astype("f4") / 255
    if k == "core":                                     # take the bridge off the canyon floor: fill from 36 m downstream
        bm = Image.new("L", (n, n)); f = n / size
        ImageDraw.Draw(bm).polygon([((x + 512) * f, (z + 512) * f) for x, z in bridge], fill=255)
        bm = np.asarray(bm.filter(ImageFilter.MaxFilter(21)).filter(ImageFilter.GaussianBlur(6))).astype("f4")[..., None] / 255
        shift = np.roll(im, (round(-33 * f), round(18 * f)), (0, 1))
        im = im * (1 - bm) + shift * bm
        L = im @ np.array([.3, .59, .11], "f4")
        B = np.asarray(Image.fromarray((L * 255).clip(0, 255).astype("u1")).filter(ImageFilter.GaussianBlur(n / size * 5))).astype("f4") / 255
    gain = np.where(B < .36, (.36 / np.maximum(B, .07)) ** .62, 1)
    im = im * gain[..., None]
    warm = np.clip((.36 - B) / .3, 0, 1)[..., None]      # shadows are sky blue; pull them back to rock
    L = im @ np.array([.3, .59, .11], "f4")
    im = im * (1 - .8 * warm) + L[..., None] * np.array([1.2, .97, .76], "f4") * .8 * warm
    Image.fromarray((np.clip(im, 0, 1) * 255).astype("u1")).resize((px, px), Image.LANCZOS).save(OUT / f"{k}.jpg", quality=quality)


imagery("core", 3072, 84)
imagery("mid", 2048, 82)
Image.open(RAW / "i_far.jpg").convert("RGB").save(OUT / "far.jpg", quality=80)

# ---------- surface classes at 0.5 m: R asphalt, G concrete, B sidewalk ----------
M = 2048
sc = M / 1024
mask = [Image.new("L", (M, M)) for _ in range(3)]
dr = [ImageDraw.Draw(m) for m in mask]
px = lambda pts: [((x + 512) * sc, (z + 512) * sc) for x, z in pts]


def stroke(d, pts, w):
    d.line(px(pts), fill=255, width=max(1, round(w * sc)), joint="curve")
    for x, y in px(pts):
        d.ellipse((x - w * sc / 2, y - w * sc / 2, x + w * sc / 2, y + w * sc / 2), fill=255)


dam = next(p for t, p, _ in ways if t.get("waterway") == "dam")
dr[1].polygon(px(dam), fill=255)
for t, p, _ in ways:
    if t.get("building:part") == "industrial" or t.get("name") == "Hoover Dam Powerhouse":
        dr[1].polygon(px(p), fill=255)
for t, p, _ in ways:
    h = t.get("highway")
    if not h or t.get("bridge") == "viaduct" or "tunnel" in t or len(p) < 2:
        continue
    if h in ("footway", "pedestrian", "steps", "cycleway"):
        stroke(dr[2], p, 2.2)
        if h == "pedestrian" and p[0] == p[-1]: dr[2].polygon(px(p), fill=255)
for t, p, _ in ways:
    h = t.get("highway")
    if h and t.get("bridge") != "viaduct" and "tunnel" not in t:
        w = {"motorway": 11, "unclassified": 8, "service": 5.5}.get(h)
        if w: stroke(dr[0], p, w)
    if t.get("amenity") == "parking" and p[0] == p[-1]: dr[0].polygon(px(p), fill=255)
Image.merge("RGB", [m.filter(ImageFilter.GaussianBlur(.8)) for m in mask]).save(OUT / "mask.png", optimize=True)

# ---------- lidar: heights of buildings ----------
pts = []
try:
    import laspy
    for f in glob.glob(str(RAW / "ept" / "*.laz")):
        with laspy.open(f) as r:
            for c in r.chunk_iterator(2_000_000):
                x, y, zz, cl = np.asarray(c.x), np.asarray(c.y), np.asarray(c.z), np.asarray(c.classification)
                lon = np.degrees(x / 6378137); lat = np.degrees(2 * np.arctan(np.exp(y / 6378137)) - np.pi / 2); lx, lz = utm(lat, lon)
                k = (abs(lx) < 620) & (abs(lz) < 620) & (cl != 7) & (cl != 18)
                pts.append(np.stack([lx[k], lz[k], zz[k], cl[k]], 1))
except Exception as e:
    print("lidar:", e)
pts = np.concatenate(pts) if pts else np.zeros((0, 4))
print("lidar points", len(pts))
if len(pts): np.save(RAW / "lidar.npy", pts.astype("f4"))


def inside(px_, pz, poly):
    r = np.zeros(len(px_), bool); n = len(poly)
    for i in range(n):
        (x1, z1), (x2, z2) = poly[i], poly[i - 1]
        if z1 != z2: r ^= ((z1 > pz) != (z2 > pz)) & (px_ < (x2 - x1) * (pz - z1) / (z2 - z1) + x1)
    return r


def roof(poly):
    if not len(pts): return None
    a = np.array(poly); k = (pts[:, 0] > a[:, 0].min()) & (pts[:, 0] < a[:, 0].max()) & (pts[:, 1] > a[:, 1].min()) & (pts[:, 1] < a[:, 1].max())
    p = pts[k]; p = p[inside(p[:, 0], p[:, 1], poly)]
    return round(float(np.percentile(p[:, 2], 85)), 2) if len(p) > 25 else None


buildings, intakes = [], []
for t, p, _ in ways:
    if "building" not in t or t.get("name") == "Hoover Dam Powerhouse" or p[0] != p[-1]: continue
    p = p[:-1]; g = [H(*q) for q in p]
    if None in g or max(abs(v) for q in p for v in q) > 1500: continue
    top = roof(p)
    if t.get("name") == "Intake Tower":
        a = np.array(p); c = a.mean(0)
        intakes.append({"x": round(float(c[0]), 2), "z": round(float(c[1]), 2), "r": round(float(np.hypot(*(a - c).T).mean()), 2), "top": top})
        continue
    base = min(g); ok = top is not None and top - base > 2
    levels = float(t.get("building:levels", 0)) * 3.4
    buildings.append({"p": p, "base": round(base - 1, 2), "top": top if ok else round(max(g) + (levels or 4), 2), "lidar": bool(ok), "name": t.get("name")})

# ---------- decks you can walk on ----------
def deck(p, w, y=None, kind="road"):
    y0, y1 = (y, y) if y else (H(*p[0]), H(*p[-1]))
    s = np.r_[0, np.cumsum([math.dist(a, b) for a, b in zip(p, p[1:])])]
    ys = [round(float(y0 + (y1 - y0) * v / s[-1]), 2) for v in s]
    gap = max(yy - H(*q) for q, yy in zip(p, ys)) if len(p) > 2 else max(H(*p[0]) * .5 + H(*p[-1]) * .5 - H(p[0][0] * (1 - f) + p[-1][0] * f, p[0][1] * (1 - f) + p[-1][1] * f) for f in (.25, .5, .75))
    return {"p": p, "y": ys, "w": w, "kind": kind}, gap


decks = []
for t, p, _ in ways:
    if t.get("bridge") != "yes" or max(abs(v) for q in p for v in q) > 505: continue
    if t.get("highway") == "unclassified":
        d, gap = deck(p, 9)
        if gap > 1.5: decks.append(d)
    if t.get("highway") == "footway" and any(min(math.dist(q, (i["x"], i["z"])) for i in intakes) < 12 for q in (p[0], p[-1])):
        ends = [H(*p[0]), H(*p[-1])]
        d, _ = deck(p, 3, max(ends) if max(ends) > 340 else 373.8, "foot"); decks.append(d)

for t, p, _ in ways:                                     # the powerhouses: the bare-earth model smooths them into ramps
    if t.get("building:part") == "industrial":
        p = p[:-1]; a = np.array(p); k = (abs(pts[:, 0] - a[:, 0].mean()) < 120) & (abs(pts[:, 1] - a[:, 1].mean()) < 120)
        c = pts[k]; c = c[inside(c[:, 0], c[:, 1], p)]
        print(t["name"], "roof percentiles", np.percentile(c[:, 2], [5, 25, 50, 75, 95]).round(1))
        buildings.append({"p": p, "base": 196, "top": round(float(np.percentile(c[:, 2], 50)), 2), "lidar": True, "name": t["name"]})

rail = [p for t, p, _ in ways if t.get("highway") == "footway" and t.get("bridge") == "yes" and len(p) >= 10 and all(60 < x < 250 and -250 < z < -110 for x, z in p)]
towers = [[n[0], n[1], round(H(n[0], n[1]), 1)] for n in nodes.values() if n[2].get("power") == "tower" and max(abs(n[0]), abs(n[1])) < 1500]
tset = {i for i, n in nodes.items() if n[2].get("power") in ("tower", "pole")}
lines = []
for t, p, refs in ways:
    if t.get("power") in ("line", "minor_line"):
        q = [nodes[r][:2] for r in refs if r in tset and max(abs(nodes[r][0]), abs(nodes[r][1])) < 1500]
        if len(q) > 1: lines.append(q)
wings = {t["name"][:2]: p for t, p, _ in ways if t.get("building:part") == "industrial"}
json.dump({"lake": LAKE, "river": RIVER, "water": water, "buildings": buildings, "intakes": intakes, "decks": decks, "rail": rail,
           "towers": towers, "lines": lines, "wings": wings, "bridge": bridge, "dam": dam}, open(OUT / "world.json", "w"), separators=(",", ":"))
print("buildings", len(buildings), sum(b["lidar"] for b in buildings), "lidar heights; intakes", intakes, "\ndecks", [(d["kind"], d["p"][0], d["p"][-1], d["y"][0], d["y"][-1]) for d in decks], "\nrail", [(len(r), r[0], r[-1]) for r in rail], "towers", len(towers), "lines", len(lines))
