import assert from 'node:assert/strict';
import test from 'node:test';
import { cabinetFaces, cabinetLayerOrigin } from '../../src/world/scenes/cabinetFaces';
import { phase5bServiceModules } from '../../src/world/scenes/phase5bLayout';
import { pointInPolygon } from '../../src/world/scenes/phase5cMovement';

const layerSize = { width: 496, height: 231 };

test('every cabinet has a traced face for both of its services', () => {
  assert.deepEqual(
    Object.keys(cabinetFaces).sort(),
    phase5bServiceModules.map(({ id }) => id).sort(),
  );
  for (const [id, sides] of Object.entries(cabinetFaces)) {
    for (const side of ['left', 'right'] as const) {
      const [left, top, right, bottom] = sides[side].paint;
      assert.ok(left >= cabinetLayerOrigin.x && top >= cabinetLayerOrigin.y, `${id} ${side}`);
      assert.ok(right <= cabinetLayerOrigin.x + layerSize.width, `${id} ${side}`);
      assert.ok(bottom <= cabinetLayerOrigin.y + layerSize.height, `${id} ${side}`);
    }
  }
});

test('each point of the yard belongs to at most one service', () => {
  const faces = Object.values(cabinetFaces).flatMap(({ left, right }) =>
    [left, right].map(({ hit }) => hit.map(([x, y]) => ({ x, y }))),
  );
  for (let x = 350; x < 860; x += 3.7) {
    for (let y = 285; y < 520; y += 3.7) {
      const owners = faces.filter((face) => pointInPolygon({ x, y }, face)).length;
      assert.ok(owners <= 1, `${owners} services at ${x.toFixed(0)}, ${y.toFixed(0)}`);
    }
  }
});
