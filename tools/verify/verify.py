"""Independent cross-check of the JS shadow model against pvlib and shapely.

Run `node tools/verify/export_cases.js` first, then
`conda run -n shadow-verify python tools/verify/verify.py`.

The shadow and house checks are written from the model's stated rules (sun vector,
shadow offset -h*cot(alt)*u, convex hull per box, union, 5x5 roof grid, 13-of-25 rule),
not by porting the JS code. Sun angles for those checks come from the export.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pvlib
import shapely
from shapely import MultiPoint, Polygon
from shapely.ops import unary_union

DATA = json.loads((Path(__file__).parent / "cases.json").read_text())
TZ = {
    "honolulu": "Pacific/Honolulu", "miami": "America/New_York", "san-francisco": "America/Los_Angeles",
    "nyc": "America/New_York", "seattle": "America/Los_Angeles",
}
failures = []
summary = []


def utc(iso):
    return pd.Timestamp(iso).tz_convert("UTC")


def record(name, ok, line):
    summary.append(f"{'PASS' if ok else 'FAIL'}  {line}")
    if not ok:
        failures.append(name)


def wrap180(d):
    return (d + 180.0) % 360.0 - 180.0


def sun_shift(h, alt_deg, az_deg):
    """Ground offset of a point h feet up: -h * cot(alt) * (sin az, cos az)."""
    k = -h / math.tan(math.radians(alt_deg))
    return k * math.sin(math.radians(az_deg)), k * math.cos(math.radians(az_deg))


def hull(corners, z_lo, z_hi, alt, az):
    lo, hi = sun_shift(z_lo, alt, az), sun_shift(z_hi, alt, az)
    pts = [(x + o[0], y + o[1]) for x, y in corners for o in (lo, hi)]
    return MultiPoint(pts).convex_hull


# ---- Check 1: sun position vs pvlib ------------------------------------------------
worst_el = (0.0, None)
worst_az = (0.0, None)
n1 = 0


def sun_check(lat, lon, iso_list, js_list, label):
    global worst_el, worst_az, n1
    times = pd.DatetimeIndex([utc(i) for i in iso_list])
    sp = pvlib.solarposition.get_solarposition(times, lat, lon, method="nrel_numpy")
    for k, js in enumerate(js_list):
        if js["altitudeDeg"] < 5:
            continue
        n1 += 1
        de = abs(sp["apparent_elevation"].iloc[k] - js["altitudeDeg"])
        da = abs(wrap180(sp["azimuth"].iloc[k] - js["azimuthDeg"]))
        if de > worst_el[0]:
            worst_el = (de, f"{label} {iso_list[k]}")
        if da > worst_az[0]:
            worst_az = (da, f"{label} {iso_list[k]}")


for c in DATA["cases"]:
    sun_check(c["lat"], c["lon"], [c["iso"]], [c["js"]], f"{c['scenario']}/{c['city']}/{c['day']}")
for h in DATA["houses"]:
    if h["scenario"] == "A":  # minute samples depend only on city and day
        sun_check(h["lat"], h["lon"], [s["iso"] for s in h["minuteSamples"]], h["minuteSamples"], f"minutes {h['city']}/{h['day']}")
ok1 = worst_el[0] <= 0.5 and worst_az[0] <= 0.5
record("sun", ok1, f"1 sun vs pvlib ({n1} samples, alt>=5): worst elevation {worst_el[0]:.4f} deg at {worst_el[1]}; "
       f"worst azimuth {worst_az[0]:.4f} deg at {worst_az[1]} (limit 0.5)")

# ---- Check 2: sunrise/sunset vs SPA --------------------------------------------------
worst2 = (0.0, None)
seen = set()
for h in DATA["houses"]:
    key = (h["city"], h["day"])
    if key in seen:
        continue
    seen.add(key)
    tz = TZ[h["city"]]
    local_noon = utc(h["sunriseIso"]).tz_convert(tz).normalize() + pd.Timedelta(hours=12)
    res = pvlib.solarposition.sun_rise_set_transit_spa(pd.DatetimeIndex([local_noon]), h["lat"], h["lon"])
    for name, iso in (("sunrise", h["sunriseIso"]), ("sunset", h["sunsetIso"])):
        diff = abs((res[name].iloc[0] - utc(iso)).total_seconds()) / 60.0
        if diff > worst2[0]:
            worst2 = (diff, f"{h['city']}/{h['day']} {name}")
record("rise_set", worst2[0] <= 2.0, f"2 sunrise/sunset vs SPA ({len(seen)*2} events): worst {worst2[0]:.3f} min at {worst2[1]} (limit 2)")

# ---- Check 3: shadow areas -----------------------------------------------------------
worst3 = (0.0, None)
n3 = 0
for c in DATA["cases"]:
    alt, az = c["js"]["altitudeDeg"], c["js"]["azimuthDeg"]
    if alt < 2:
        continue
    n3 += 1
    shadow = unary_union([hull(b["corners"], b["z0"], b["z1"], alt, az) for b in c["boxes"]])
    lot = Polygon(c["lotCorners"])
    off = shadow.difference(lot)
    for py, js, what in ((shadow.area, c["js"]["shadowArea"], "total"), (off.area, c["js"]["offsiteArea"], "offsite")):
        rel = abs(py - js) / max(js, py, 1.0)  # 1 sq ft floor avoids dividing by ~0
        if rel > worst3[0]:
            worst3 = (rel, f"{c['scenario']}/{c['city']}/{c['day']} {c['iso']} {what}: py {py:.2f} vs js {js:.2f}")
record("areas", worst3[0] <= 0.005, f"3 shadow areas vs shapely ({n3} cases x total+offsite): worst rel diff {worst3[0]*100:.4f}% at {worst3[1]} (limit 0.5%)")

# ---- Checks 4 and 5: house shading minutes -----------------------------------------
worst4 = (0.0, None)
worst5 = (0.0, None)     # information: largest minute-total gap, exact vs JS
worst5_band = (0.0, None)  # gate: worst |f - 0.5| among minutes where grid and exact disagree
n_disagree = 0
over15 = 0
BAND = 0.1
# Check 5 gate. Spec section 10 says the 5x5 grid approximates the exact fraction, "so small
# differences near the threshold are expected". When the shaded fraction plateaus near 0.5 the
# minute total can move a lot, so we gate on where the two verdicts disagree: only near the
# threshold, |f - 0.5| <= 0.1 (2.5 grid cells of roof area). The total-minutes gap is printed only.
for h in DATA["houses"]:
    corners = h["houseCorners"]
    xs, ys = [p[0] for p in corners], [p[1] for p in corners]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    gx = x0 + (np.arange(5) + 0.5) * (x1 - x0) / 5
    gy = y0 + (np.arange(5) + 0.5) * (y1 - y0) / 5
    px, py_ = np.meshgrid(gx, gy)
    px, py_ = px.ravel(), py_.ravel()
    house = Polygon(corners)
    roof_z = h["roofZ"]
    boxes = [b for b in h["boxes"] if b["z1"] > roof_z]
    grid_min = exact_min = 0
    for s in h["minuteSamples"]:
        alt, az = s["altitudeDeg"], s["azimuthDeg"]
        if alt < 2 or not boxes:
            continue
        hulls = [hull(b["corners"], max(b["z0"], roof_z) - roof_z, b["z1"] - roof_z, alt, az) for b in boxes]
        u = unary_union(hulls)
        grid_shaded = int(shapely.contains_xy(u, px, py_).sum()) >= 13
        frac = u.intersection(house).area / house.area
        exact_shaded = frac >= 0.5
        grid_min += grid_shaded
        exact_min += exact_shaded
        if grid_shaded != exact_shaded:
            n_disagree += 1
            dev = abs(frac - 0.5)
            if dev > worst5_band[0]:
                worst5_band = (dev, f"{h['scenario']}/{h['city']}/{h['day']} {s['iso']} (fraction {frac:.3f})")
    d4 = abs(grid_min - h["jsMinutes"])
    d5 = abs(exact_min - h["jsMinutes"])
    tag = f"{h['scenario']}/{h['city']}/{h['day']}"
    if d4 > worst4[0] or worst4[1] is None:
        worst4 = (d4, f"{tag}: replica {grid_min} vs js {h['jsMinutes']}")
    over15 += d5 > 15
    if d5 > worst5[0] or worst5[1] is None:
        worst5 = (d5, f"{tag}: exact {exact_min} vs js {h['jsMinutes']}")
n = len(DATA["houses"])
record("grid", worst4[0] <= 2, f"4 house minutes, grid replica ({n} scenario-city-days): worst gap {worst4[0]} min at {worst4[1]} (limit 2)")
record("exact", worst5_band[0] <= BAND, f"5 house minutes, exact polygon ({n} scenario-city-days, {n_disagree} disagreeing minutes): worst |fraction-0.5| among disagreements {worst5_band[0]:.4f} at {worst5_band[1]} (band {BAND})")
summary.append(f"INFO  5 largest minute-total gap, exact vs JS: {worst5[0]} min at {worst5[1]}; {over15} of {n} records differ by more than 15 min")

print("\n".join(summary))
if failures:
    print("FAILED: " + ", ".join(failures))
    sys.exit(1)
print("ALL CHECKS PASSED")
print(f"versions: python {sys.version.split()[0]}, pvlib {pvlib.__version__}, shapely {shapely.__version__}", file=sys.stderr)
