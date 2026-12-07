import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAMP, rampIndex, makeGrid, deposit, clearGrid } from '../public/js/ascii.js';

test('ramp starts with a space and gets heavier', () => {
  assert.equal(RAMP[0], ' ');
  assert.equal(rampIndex(0), 0);
  assert.equal(rampIndex(NaN), 0);
  assert.equal(rampIndex(0.001), 1, 'any ink shows at least the lightest mark');
  assert.equal(rampIndex(1), RAMP.length - 1);
  assert.equal(rampIndex(50), RAMP.length - 1, 'clamped');
  assert.ok(rampIndex(0.3) < rampIndex(0.7));
});

test('grid covers the canvas, rounding partial cells up', () => {
  const g = makeGrid(100, 30, 8, 14);
  assert.equal(g.cols, 13);
  assert.equal(g.rows, 3);
});

test('deposit adds ink to the right cell, keeps the hottest heat, drops outsiders', () => {
  const g = makeGrid(32, 28, 8, 14);
  deposit(g, 9, 15, 0.25, 0.2);
  deposit(g, 15, 27, 0.25, 0.9);
  deposit(g, -1, 5, 1);
  deposit(g, 32, 5, 1);
  const k = 1 * g.cols + 1;
  assert.equal(g.ink[k], 0.5);
  assert.ok(Math.abs(g.heat[k] - 0.9) < 1e-6);
  assert.equal(g.ink.reduce((a, b) => a + b, 0), 0.5);
  clearGrid(g);
  assert.equal(g.ink[k], 0);
});
