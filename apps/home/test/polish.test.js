import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReading } from '../public/js/polish.js';

test('parseReading splits a vitals reading into number, decimals and unit', () => {
  assert.deepEqual(parseReading('132 ms'), { to: 132, places: 0, unit: ' ms' });
  assert.deepEqual(parseReading('2.35 s'), { to: 2.35, places: 2, unit: ' s' });
  assert.deepEqual(parseReading('0.042'), { to: 0.042, places: 3, unit: '' });
  assert.deepEqual(parseReading('0'), { to: 0, places: 0, unit: '' });
});

test('parseReading leaves non-numbers alone', () => {
  assert.equal(parseReading('–'), null);
  assert.equal(parseReading('Click something'), null);
  assert.equal(parseReading(''), null);
});
