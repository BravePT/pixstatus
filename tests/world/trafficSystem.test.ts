import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Texture } from 'pixi.js';
import type { NetworkStatus } from '../../src/domain/status';
import { phase5cExternalRoadRoutes } from '../../src/world/scenes/phase5cMovement';
import { getRoadScale, RoadPath } from '../../src/world/scenes/roadPerspective';
import { getGap, stepLane, type LaneVehicle } from '../../src/world/scenes/trafficFlow';
import { vehicleModels } from '../../src/world/scenes/vehicleModels';
import { TrafficSystem } from '../../src/world/systems/TrafficSystem';

const frame = 1 / 30;
const network: NetworkStatus = {
  status: 'online',
  downloadMbps: 430,
  uploadMbps: 36,
  downloadCapacityMbps: 1000,
  uploadCapacityMbps: 200,
  trafficLevel: 'busy',
  impact: '',
  reason: '',
};

test('throughput changes never move, recreate or pop vehicles that are on the road', () => {
  const layer = new Container();
  const traffic = createTraffic(layer, 1);
  traffic.setNetwork(network);
  run(traffic, 5);

  for (const downloadMbps of [431, 5, 390, 950, 60]) {
    const before = layer.children.map((view) => ({ view, x: view.x, y: view.y }));
    traffic.setNetwork({ ...network, downloadMbps });
    assert.deepEqual(layer.children, before.map(({ view }) => view));
    before.forEach(({ view, x, y }) => assert.deepEqual([view.x, view.y], [x, y]));

    for (let index = 0; index < 60 * 30; index += 1) {
      const previous = new Map(
        layer.children.map((view) => [view, { visible: view.visible, x: view.x, y: view.y }]),
      );
      traffic.update(frame);
      for (const [view, { visible, x, y }] of previous) {
        if (!visible) continue;
        assert.ok(!view.destroyed, 'a visible vehicle was removed');
        assert.ok(Math.hypot(view.x - x, view.y - y) < 3, 'a visible vehicle jumped');
      }
      for (const view of layer.children) {
        if (!previous.has(view)) assert.equal(view.visible, false, 'a vehicle appeared on screen');
      }
    }
  }
  traffic.destroy();
});

test('vehicles never touch, whatever the load and the mix of drivers', () => {
  for (let seed = 1; seed <= 8; seed += 1) {
    const traffic = createTraffic(new Container(), seed);
    for (const [downloadMbps, uploadMbps] of [[980, 195], [430, 36], [1000, 200]]) {
      traffic.setNetwork({ ...network, downloadMbps, uploadMbps });
      for (let index = 0; index < 60 * 30; index += 1) {
        traffic.update(frame);
        assert.equal(traffic.getAudit().collisions, 0, `seed ${seed}, frame ${index}`);
      }
    }
    traffic.destroy();
  }
});

test('the number of vehicles on the road follows the throughput', () => {
  const traffic = createTraffic(new Container(), 3);
  traffic.setNetwork(network);
  assert.deepEqual([averageCount(traffic).download, averageCount(traffic).upload].map(Math.round), [3, 2]);
  traffic.setNetwork({ ...network, downloadMbps: 1000 });
  run(traffic, 90);
  const busy = averageCount(traffic).download;
  assert.ok(busy > 5 && busy <= 8, `expected a full lane, got ${busy}`);
  traffic.setNetwork({ ...network, downloadMbps: 5 });
  run(traffic, 120);
  assert.ok(averageCount(traffic).download <= 1);
  traffic.destroy();
});

test('an offline network empties the road and recovery refills it from offscreen', () => {
  const layer = new Container();
  const traffic = createTraffic(layer, 5);
  traffic.setNetwork(network);
  traffic.setNetwork({ ...network, status: 'offline' });
  assert.equal(layer.children.length, 0);
  traffic.setNetwork(network);
  traffic.update(frame);
  assert.ok(layer.children.every((view) => !view.visible));
  run(traffic, 90);
  assert.ok(traffic.getAudit().downloadVehicles >= 2);
  traffic.destroy();
});

test('a fast driver settles behind a slow one, braking on the way', () => {
  const slow: LaneVehicle = { position: 200, speed: 20, pace: 20, length: 40, braking: false };
  const fast: LaneVehicle = { position: 0, speed: 45, pace: 45, length: 26, braking: false };
  let braked = false;
  for (let index = 0; index < 60 * 30; index += 1) {
    stepLane([slow, fast], frame, () => 1);
    braked ||= fast.braking;
  }
  assert.ok(braked);
  assert.ok(Math.abs(fast.speed - slow.speed) < 0.5);
  const gap = getGap(slow, fast);
  assert.ok(gap > 15 && gap < 60, `gap ${gap}`);
});

test('the road shrinks towards the horizon and its length maps onto the drawing', () => {
  assert.ok(getRoadScale(740) > getRoadScale(1000) && getRoadScale(1000) > getRoadScale(1280));
  for (const route of phase5cExternalRoadRoutes) {
    const path = new RoadPath(route);
    const first = path.sample(0).point;
    const last = path.sample(path.length).point;
    assert.ok(Math.hypot(first.x - route.points[0].x, first.y - route.points[0].y) < 1);
    assert.ok(Math.hypot(last.x - route.points.at(-1)!.x, last.y - route.points.at(-1)!.y) < 1);
  }
});

test('every vehicle model is complete and every kind is available', () => {
  assert.deepEqual([...new Set(vehicleModels.map(({ kind }) => kind))].sort(), ['bus', 'car', 'truck', 'van']);
  assert.equal(new Set(vehicleModels.map(({ id }) => id)).size, vehicleModels.length);
  for (const { away, toward } of vehicleModels) {
    for (const { frame: [x, y, width, height] } of [away, toward]) {
      assert.ok(x >= 0 && y >= 0 && x + width <= 512 && y + height <= 256);
    }
  }
});

function createTraffic(layer: Container, seed: number): TrafficSystem {
  let state = seed * 7919;
  return new TrafficSystem(layer, Texture.EMPTY, () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  });
}

function averageCount(traffic: TrafficSystem): { download: number; upload: number } {
  let download = 0;
  let upload = 0;
  const samples = 120;
  for (let index = 0; index < samples; index += 1) {
    run(traffic, 1);
    download += traffic.getAudit().downloadVehicles;
    upload += traffic.getAudit().uploadVehicles;
  }
  return { download: download / samples, upload: upload / samples };
}

function run(traffic: TrafficSystem, seconds: number): void {
  for (let index = 0; index < seconds * 30; index += 1) traffic.update(frame);
}
