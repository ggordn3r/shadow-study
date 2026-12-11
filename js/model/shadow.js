import polygonClipping from '../../vendor/polygon-clipping/polygon-clipping.esm.js';
import { towardSun, MIN_ALTITUDE_DEG } from './sun.js';

const EPS = 1e-9;

// Ground displacement of a point h feet up: away from the sun.
export function shadowOffset(h, sun) {
  const cot = 1 / Math.tan(sun.altitudeDeg * Math.PI / 180);
  const [sx, sy] = towardSun(sun.azimuthDeg);
  return [-h * cot * sx, -h * cot * sy];
}

// Snap away float noise (~1e-15) so near-equal coordinates sort and dedupe as equal.
const snap = (v) => Math.round(v * 1e9) / 1e9;

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

// Monotone chain; counterclockwise, open, no collinear points or duplicates.
export function convexHull(points) {
  const pts = points.map(([x, y]) => [snap(x), snap(y)]).sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .filter((p, i, arr) => i === 0 || p[0] !== arr[i - 1][0] || p[1] !== arr[i - 1][1]);
  if (pts.length < 3) return pts;
  const build = (list) => {
    const out = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= EPS) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return build(pts).concat(build([...pts].reverse()));
}

// Shadow hull of the part of a box above planeZ, cast onto that plane.
export function boxShadowHull(box, sun, planeZ = 0) {
  if (box.z1 <= planeZ) return null;
  const lo = shadowOffset(Math.max(box.z0, planeZ) - planeZ, sun);
  const hi = shadowOffset(box.z1 - planeZ, sun);
  const pts = [];
  for (const [x, y] of box.corners) {
    pts.push([x + lo[0], y + lo[1]], [x + hi[0], y + hi[1]]);
  }
  return convexHull(pts);
}

export function groundShadow(boxes, sun) {
  if (sun.altitudeDeg < MIN_ALTITUDE_DEG) return null;
  const polys = [];
  for (const b of boxes) {
    const hull = boxShadowHull(b, sun, 0);
    if (hull && hull.length >= 3) polys.push([[...hull, hull[0]]]);
  }
  if (polys.length === 0) return [];
  return polygonClipping.union(...polys);
}

export function offsiteShadow(shadow, lotCorners) {
  if (!shadow || shadow.length === 0) return [];
  return polygonClipping.difference(shadow, [[[...lotCorners, lotCorners[0]]]]);
}

function ringArea(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

export function area(multiPoly) {
  let total = 0;
  for (const poly of multiPoly) {
    poly.forEach((ring, i) => { total += i === 0 ? ringArea(ring) : -ringArea(ring); });
  }
  return total;
}

// hull counterclockwise; boundary counts as inside.
export function pointInConvex(pt, hull) {
  for (let i = 0; i < hull.length; i++) {
    if (cross(hull[i], hull[(i + 1) % hull.length], pt) < -EPS) return false;
  }
  return true;
}
