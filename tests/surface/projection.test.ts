import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { projectNdc, projScale, projUniforms, pxPerRadCentre, unprojectNdc, type Projection } from '../../src/surface/projection.ts';

function camera(fov: number, p: Projection): PerspectiveCamera {
  const c = new PerspectiveCamera(Math.min(fov, 150), 16 / 9, 0.05, 200);
  c.lookAt(0.3, 0.5, -1);
  c.updateMatrixWorld();
  projUniforms.uProjK.value = projScale(p, fov);
  return c;
}

for (const p of ['perspective', 'stereographic', 'fisheye'] as const) {
  test(`${p}: NDC → direction → NDC round trip`, () => {
    const c = camera(p === 'perspective' ? 70 : 180, p);
    // A fisheye at 180° leaves the screen's corners outside its circle of sky.
    const pts = p === 'fisheye' ? [[0, 0], [0.3, -0.3], [-0.4, 0.5], [0, 0.99]] : [[0, 0], [0.5, -0.3], [-0.9, 0.8], [0.99, 0.99]];
    for (const [x, y] of pts) {
      const d = unprojectNdc(p, c, x, y, new Vector3());
      assert.ok(Math.abs(d.length() - 1) < 1e-9, 'unit direction');
      const back = projectNdc(p, c, d, new Vector3());
      assert.ok(back, 'projectable');
      assert.ok(Math.abs(back!.x - x) < 1e-6 && Math.abs(back!.y - y) < 1e-6, `${x},${y} → ${back!.x},${back!.y}`);
    }
  });
}

test('half the vertical field of view reaches the screen edge', () => {
  for (const p of ['stereographic', 'fisheye'] as const) {
    const fov = 160;
    const c = camera(fov, p);
    const top = unprojectNdc(p, c, 0, 1, new Vector3());
    const centre = unprojectNdc(p, c, 0, 0, new Vector3());
    const ang = (Math.acos(top.dot(centre)) * 180) / Math.PI;
    assert.ok(Math.abs(ang - fov / 2) < 1e-6, `${p}: ${ang}`);
  }
});

test('a fisheye shows the whole hemisphere at 180°: the zenith-opposite horizon is on screen', () => {
  const c = camera(180, 'fisheye');
  const side = new Vector3().copy(unprojectNdc('fisheye', c, 0, 0, new Vector3())).cross(new Vector3(0, 1, 0)).normalize();
  assert.ok(projectNdc('fisheye', c, side, new Vector3()), 'a direction 90° off-centre projects');
});

test('scale at the centre matches the projection', () => {
  // Stereographic and fisheye are both 1 rad per rad at the centre; perspective keeps the old linear rule.
  assert.ok(Math.abs(pxPerRadCentre('stereographic', 90, 1000) - 1000 / (4 * Math.tan(Math.PI / 8))) < 1e-9);
  assert.ok(Math.abs(pxPerRadCentre('fisheye', 90, 1000) - 1000 / (Math.PI / 2)) < 1e-9);
});
