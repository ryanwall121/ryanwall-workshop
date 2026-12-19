import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rate, clsFromShifts, inpFromEvents, tbtFromTasks, format, position, bytes } from '../public/js/vitals.js';

test('rate uses inclusive "good" and "needs improvement" boundaries', () => {
  assert.equal(rate('LCP', 2500), 'good');
  assert.equal(rate('LCP', 2501), 'needs-improvement');
  assert.equal(rate('LCP', 4000), 'needs-improvement');
  assert.equal(rate('LCP', 4001), 'poor');
  assert.equal(rate('CLS', 0.1), 'good');
  assert.equal(rate('CLS', 0.26), 'poor');
  assert.equal(rate('INP', 200), 'good');
  assert.equal(rate('INP', null), null);
  assert.throws(() => rate('FID', 10), /Unknown metric/);
});

test('CLS takes the worst session window, not the lifetime total', () => {
  const shifts = [
    { value: 0.05, startTime: 100 },
    { value: 0.05, startTime: 600 },    // same window: 0.10
    { value: 0.08, startTime: 3000 },   // >1 s gap: new window
  ];
  assert.equal(clsFromShifts(shifts).toFixed(2), '0.10');
});

test('CLS starts a new window once a window spans 5 seconds', () => {
  // A shift every 900 ms never has a 1 s gap, but the window still has to close at 5 s.
  const shifts = Array.from({ length: 10 }, (_, i) => ({ value: 0.01, startTime: i * 900 }));
  // Window 1: 0, 900 ... 4500 (6 shifts, span 4.5 s). 5400 would make it 5.4 s, so a new one starts.
  assert.equal(clsFromShifts(shifts).toFixed(2), '0.06');
});

test('CLS ignores shifts right after user input', () => {
  assert.equal(clsFromShifts([{ value: 0.4, startTime: 10, hadRecentInput: true }]), 0);
  assert.equal(clsFromShifts([]), 0);
});

test('TBT counts only the part of a long task past 50 ms', () => {
  assert.equal(tbtFromTasks([]), 0);
  assert.equal(tbtFromTasks([{ duration: 50 }, { duration: 80 }, { duration: 200 }]), 180);
  assert.equal(rate('TBT', 200), 'good');
  assert.equal(rate('TBT', 201), 'needs-improvement');
  assert.equal(rate('TBT', 601), 'poor');
});

test('INP counts each interaction once, at its slowest event', () => {
  const entries = [
    { interactionId: 1, duration: 40 },  // pointerdown
    { interactionId: 1, duration: 120 }, // click, same interaction
    { interactionId: 2, duration: 80 },
    { interactionId: 0, duration: 900 }, // not an interaction (e.g. mousemove), ignored
  ];
  assert.equal(inpFromEvents(entries), 120);
});

test('INP is null before any interaction', () => {
  assert.equal(inpFromEvents([]), null);
  assert.equal(inpFromEvents([{ interactionId: 0, duration: 300 }]), null);
});

test('INP skips one outlier per 50 interactions', () => {
  const entries = Array.from({ length: 100 }, (_, i) => ({ interactionId: i + 1, duration: i + 1 }));
  // 100 interactions -> ignore the 2 worst (100, 99) -> 98.
  assert.equal(inpFromEvents(entries), 98);
  const few = Array.from({ length: 49 }, (_, i) => ({ interactionId: i + 1, duration: i + 1 }));
  assert.equal(inpFromEvents(few), 49);
});

test('format picks sensible units', () => {
  assert.equal(format('LCP', 812.4), '812 ms');
  assert.equal(format('LCP', 2345), '2.35 s');
  assert.equal(format('CLS', 0.0423), '0.042');
  assert.equal(format('CLS', 0), '0');
  assert.equal(format('INP', null), '–');
});

test('position maps each band to a third of the track and clamps the poor end', () => {
  assert.equal(position('LCP', 0), 0);
  assert.equal(position('LCP', 2500), 1 / 3);
  assert.equal(position('LCP', 4000), 2 / 3);
  assert.equal(position('LCP', 1e9), 1);
  assert.ok(Math.abs(position('CLS', 0.05) - 1 / 6) < 1e-9);
  assert.equal(position('INP', null), 0);
});

test('bytes', () => {
  assert.equal(bytes(512), '512 B');
  assert.equal(bytes(2048), '2.0 KB');
  assert.equal(bytes(3 * 1024 * 1024), '3.00 MB');
});
