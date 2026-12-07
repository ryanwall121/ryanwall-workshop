import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridPoints, displace, approach, DEFAULTS } from '../public/js/field-math.js';

test('grid fills the box with equal margins', () => {
  const pts = gridPoints(100, 50, 20); // 6 columns (0..100), 3 rows (0..40) -> 18 points
  assert.equal(pts.length, 18 * 2);
  assert.equal(pts[0], 0);                 // 100 = 5 * 20, no spare room horizontally
  assert.equal(pts[1], 5);                 // 50 - 40 = 10 spare, 5 each side
  assert.equal(pts[pts.length - 2], 100);
  assert.equal(pts[pts.length - 1], 45);
});

test('without a pointer, points only drift a few pixels and stay cool', () => {
  const out = new Float32Array(3);
  for (let t = 0; t < 10000; t += 777) {
    displace(200, 120, t, null, out);
    assert.ok(Math.hypot(out[0] - 200, out[1] - 120) <= DEFAULTS.drift * 2.2);
    assert.equal(out[2], 0);
  }
});

test('pointer pushes nearby points away and heats them', () => {
  const calm = displace(110, 100, 0, null, new Float32Array(3));
  const pushed = displace(110, 100, 0, { x: 100, y: 100, strength: 1 }, new Float32Array(3));
  assert.ok(pushed[0] > calm[0] + 5, 'moved right, away from a pointer on its left');
  assert.ok(pushed[2] > 0.8);
});

test('points outside the radius, or under a faded pointer, are untouched', () => {
  const calm = displace(500, 100, 0, null, new Float32Array(3));
  const far = displace(500, 100, 0, { x: 100, y: 100, strength: 1 }, new Float32Array(3));
  assert.deepEqual([...far], [...calm]);
  const faded = displace(110, 100, 0, { x: 100, y: 100, strength: 0 }, new Float32Array(3));
  assert.deepEqual([...faded], [...displace(110, 100, 0, null, new Float32Array(3))]);
});

test('a point exactly under the pointer does not become NaN', () => {
  const out = displace(100, 100, 0, { x: 100, y: 100, strength: 1 }, new Float32Array(3));
  assert.ok(out.every(Number.isFinite));
});

test('approach is frame-rate independent', () => {
  // Ten 10 ms steps land in the same place as one 100 ms step.
  let a = 0;
  for (let i = 0; i < 10; i++) a = approach(a, 1, 10);
  const b = approach(0, 1, 100);
  assert.ok(Math.abs(a - b) < 1e-9);
  assert.ok(Math.abs(approach(0, 1, 90) - 0.5) < 1e-9); // half-life
});
