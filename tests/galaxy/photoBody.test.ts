import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodyOf } from '../../src/galaxy/objects/photoBody.ts';

test('every structure model has a body with room for its depth', () => {
  const bowl = bodyOf({ model: 'bowl', cx: 0, cy: 0, deep: 0.25, curvature: 0.8 }, false, 0.27, 1)!;
  assert.equal(bowl.model, 0);
  assert.ok(bowl.half[2] > 0.27);
  assert.equal(bodyOf({ model: 'ellipsoid', radius: 0.4, depth: 0.5, extent: 0.45 }, true, 0.1, 1)!.model, 3);
  assert.equal(bodyOf({ model: 'edge', majorDeg: 0, length: 0.4, bulge: 0.1 }, true, 0.1, 2)!.model, 2);
});

test('a steeply tilted disc needs more room along the line of sight', () => {
  const a = bodyOf({ model: 'disc', incDeg: 20, majorDeg: 0, bulge: 0.03, thick: 0.006, extent: 0.4 }, true, 0.02, 1)!;
  const b = bodyOf({ model: 'disc', incDeg: 77, majorDeg: 0, bulge: 0.03, thick: 0.006, extent: 0.4 }, true, 0.02, 1)!;
  assert.ok(b.half[2] > a.half[2] * 3);
});
