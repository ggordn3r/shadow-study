import assert from 'node:assert/strict';

export function near(actual, expected, tol = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tol,
    `expected ${actual} to be within ${tol} of ${expected}`);
}

export function nearPt(a, b, tol = 1e-9) {
  assert.equal(a.length, b.length, `point length ${a.length} !== ${b.length}`);
  a.forEach((v, i) => near(v, b[i], tol));
}

export const strip = (html) => html.replace(/<[^>]*>/g, '');
