import assert from 'node:assert/strict';
import test from 'node:test';
import {
  boundsInsidePolygon,
  phase5cExternalRoadMask,
  phase5cExternalRoadRoutes,
  phase5cRightHandLaneByDirection,
  validatePhase5CMovement,
} from '../../src/world/scenes/phase5cMovement';
import { sampleRoute } from '../../src/world/pathing';
import { worldSize } from '../../src/world/viewport';

test('Phase 5C external road routes stay inside their lane and the accepted road', () => {
  assert.deepEqual(validatePhase5CMovement(), []);

  for (const route of phase5cExternalRoadRoutes) {
    for (let index = 1; index < 120; index += 1) {
      const point = sampleRoute(route, index / 120).point;
      if (isOffscreen(point)) continue;
      assert.ok(
        boundsInsidePolygon(point, route.bounds, route.safeArea),
        `${route.id} bounds escaped ${route.lane}`,
      );
      assert.ok(
        boundsInsidePolygon(point, route.bounds, phase5cExternalRoadMask),
        `${route.id} bounds escaped the accepted external road`,
      );
    }
  }
});

test('download and upload obey right-hand traffic on opposite physical lanes', () => {
  assert.equal(phase5cExternalRoadRoutes.length, 2);
  const download = phase5cExternalRoadRoutes.find((route) => route.flow === 'download');
  const upload = phase5cExternalRoadRoutes.find((route) => route.flow === 'upload');
  assert.ok(download);
  assert.ok(upload);
  assert.equal(download.direction, 'inbound');
  assert.equal(download.lane, 'outer');
  assert.equal(download.visualDirection, 'northeast');
  assert.equal(upload.direction, 'outbound');
  assert.equal(upload.lane, 'harbor-side');
  assert.equal(upload.visualDirection, 'southwest');
  assert.equal(download.lane, phase5cRightHandLaneByDirection[download.visualDirection]);
  assert.equal(upload.lane, phase5cRightHandLaneByDirection[upload.visualDirection]);
  assert.notEqual(download.safeArea, upload.safeArea);

  assertDirection(download, 1, -1);
  assertDirection(upload, -1, 1);
});

test('both routes spawn and despawn with full vehicle bounds offscreen', () => {
  for (const route of phase5cExternalRoadRoutes) {
    assert.ok(isOffscreenWithBounds(route.points[0], route.bounds), `${route.id} must begin fully offscreen`);
    assert.ok(isOffscreenWithBounds(route.points.at(-1)!, route.bounds), `${route.id} must end fully offscreen`);
  }
});

function assertDirection(
  route: (typeof phase5cExternalRoadRoutes)[number],
  horizontal: 1 | -1,
  vertical: 1 | -1,
): void {
  for (let index = 1; index < route.points.length; index += 1) {
    const previous = route.points[index - 1];
    const current = route.points[index];
    assert.equal(Math.sign(current.x - previous.x), horizontal, `${route.id} reversed horizontally`);
    assert.equal(Math.sign(current.y - previous.y), vertical, `${route.id} reversed vertically`);
  }
}

function isOffscreen(point: { x: number; y: number }): boolean {
  return point.x < 0 || point.x > worldSize.width || point.y < 0 || point.y > worldSize.height;
}

function isOffscreenWithBounds(
  point: { x: number; y: number },
  bounds: { halfWidth: number; halfHeight: number },
): boolean {
  return point.x + bounds.halfWidth < 0 || point.x - bounds.halfWidth > worldSize.width ||
    point.y + bounds.halfHeight < 0 || point.y - bounds.halfHeight > worldSize.height;
}
