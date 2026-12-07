import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levels, dither, luminance, portraitBox, targetsFrom, step, burst, unrest, PHYSICS } from '../public/js/portrait-math.js';

const share = (bits) => bits.reduce((a, b) => a + b, 0) / bits.length;

test('dither keeps the overall brightness of each flat grey', () => {
  for (const v of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
    const bits = dither(new Float32Array(40 * 40).fill(v), 40, 40);
    assert.ok(Math.abs(share(bits) - v) < 0.02, `grey ${v} gave ${share(bits)}`);
  }
});

test('dither follows a gradient: more dots where there is more ink', () => {
  const w = 60, h = 20, lum = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) lum[y * w + x] = x / (w - 1);
  const bits = dither(lum, w, h);
  const third = (from, to) => { let n = 0, s = 0; for (let y = 0; y < h; y++) for (let x = from; x < to; x++) { s += bits[y * w + x]; n++; } return s / n; };
  const [a, b, c] = [third(0, 20), third(20, 40), third(40, 60)];
  assert.ok(a < b && b < c, `${a} < ${b} < ${c}`);
});

test('dither does not modify its input and handles 1x1', () => {
  const lum = Float32Array.from([0.4, 0.6]);
  dither(lum, 2, 1);
  assert.deepEqual([...lum], [...Float32Array.from([0.4, 0.6])]);
  assert.deepEqual([...dither(Float32Array.from([0.7]), 1, 1)], [1]);
});

test('levels stretches a dull image to full range and copes with a flat one', () => {
  const lum = Float32Array.from({ length: 101 }, (_, i) => 0.4 + 0.2 * (i / 100));
  levels(lum);
  assert.ok(Math.min(...lum) === 0 && Math.max(...lum) === 1);
  assert.deepEqual([...levels(new Float32Array(4).fill(0.7))], [1, 1, 1, 1]);
  assert.equal(levels(new Float32Array(0)).length, 0);
});

test('luminance: dark is ink on light backgrounds, light is ink when inverted, transparent is never ink', () => {
  const px = Uint8Array.from([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0]);
  assert.deepEqual([...luminance(px)].map((v) => +v.toFixed(2)), [1, 0, 0]);
  assert.deepEqual([...luminance(px, true)].map((v) => +v.toFixed(2)), [0, 1, 0]);
});

test('portrait box sits right of the text, inside the canvas, and skips phones', () => {
  assert.equal(portraitBox(390, 500), null);
  const b = portraitBox(1280, 520, 0.8);
  assert.ok(b.x > 1280 * 0.5 && b.x + b.w <= 1280 && b.y >= 0 && b.y + b.h <= 520);
  assert.ok(Math.abs(b.w / b.h - 0.8) < 1e-9);
});

test('targets land in the middle of their cells', () => {
  const t = targetsFrom(Uint8Array.from([1, 0, 0, 1]), 2, 2, { x: 100, y: 10, w: 20, h: 20 });
  assert.deepEqual([...t], [105, 15, 115, 25]);
});

const particle = (x, y, tx, ty) => Float32Array.from([x, y, 0, 0, tx, ty]);

test('springs settle particles on their targets', () => {
  const p = particle(0, 0, 300, -120);
  for (let i = 0; i < 240; i++) step(p, 1 / 60);
  assert.ok(unrest(p) < 0.5, `still ${unrest(p)} px away after 4 s`);
});

test('a long frame is split up and stays stable', () => {
  const p = particle(0, 0, 300, 0);
  step(p, 2); // a 2-second hitch (tab was in the background); capped at 0.1 s and sub-stepped
  assert.ok(p.every(Number.isFinite));
  assert.ok(Math.abs(p[0]) < 400, 'no overshoot to infinity');
});

test('stepping is close to frame-rate independent', () => {
  const a = particle(0, 0, 100, 0), b = particle(0, 0, 100, 0);
  for (let i = 0; i < 60; i++) step(a, 1 / 60);
  for (let i = 0; i < 144; i++) step(b, 1 / 144);
  assert.ok(Math.abs(a[0] - b[0]) < 1, `${a[0]} vs ${b[0]}`);
});

test('the pointer pushes particles off their targets', () => {
  const p = particle(100, 100, 100, 100);
  for (let i = 0; i < 10; i++) step(p, 1 / 60, { x: 90, y: 100, strength: 1 });
  assert.ok(p[0] > 102, `moved to ${p[0]}`);
  const calm = particle(100, 100, 100, 100);
  step(calm, 1 / 60, { x: 90, y: 100, strength: 0 });
  assert.equal(calm[0], 100);
});

test('burst throws particles away from the click, then they come home', () => {
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const p = new Float32Array([110, 100, 0, 0, 110, 100, 90, 100, 0, 0, 90, 100]);
  burst(p, 100, 100, 1400, rand);
  assert.ok(p[2] > 0 && p[8] < 0, 'right one flies right, left one flies left');
  step(p, 0.2);
  assert.ok(unrest(p) > 50, 'they really went somewhere');
  for (let i = 0; i < 240; i++) step(p, 1 / 60);
  assert.ok(unrest(p) < 0.5, 'and came back within 4 s');
});

test('physics defaults are underdamped (a little bounce), not wobbling forever', () => {
  const zeta = PHYSICS.damping / (2 * Math.sqrt(PHYSICS.k));
  assert.ok(zeta > 0.4 && zeta < 1, `damping ratio ${zeta}`);
});
