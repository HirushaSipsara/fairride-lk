import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fareRs, haversineM, evaluatePoint } from '../src/fare.js';

const western = { firstKmRs: 110, perKmRs: 90 };

test('short ride pays the first-km fare', () => {
  assert.equal(fareRs(0, western), 110);
  assert.equal(fareRs(800, western), 110);
  assert.equal(fareRs(1000, western), 110);
});

test('4.3 km ride = 110 + 3.3 x 90 = 407', () => {
  assert.equal(fareRs(4300, western), 407);
});

test('haversine: 0.01 deg latitude is about 1.11 km', () => {
  const d = haversineM({ lat: 6.9, lng: 79.85 }, { lat: 6.91, lng: 79.85 });
  assert.ok(Math.abs(d - 1112) < 5, `got ${d}`);
});

test('GPS filter drops inaccurate, impossible and jitter points', () => {
  const last = { lat: 6.9, lng: 79.85, ts: 0 };
  assert.equal(evaluatePoint(last, { lat: 6.9005, lng: 79.85, acc: 100, ts: 5000 }).reason, 'low-accuracy');
  assert.equal(evaluatePoint(last, { lat: 6.91, lng: 79.85, acc: 5, ts: 5000 }).reason, 'too-fast');
  assert.equal(evaluatePoint(last, { lat: 6.90001, lng: 79.85, acc: 5, ts: 5000 }).reason, 'jitter');
  const ok = evaluatePoint(last, { lat: 6.9005, lng: 79.85, acc: 5, ts: 5000 });
  assert.equal(ok.accept, true);
  assert.ok(ok.addM > 50 && ok.addM < 60);
});
