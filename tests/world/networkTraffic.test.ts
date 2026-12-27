import assert from 'node:assert/strict';
import test from 'node:test';
import type { NetworkStatus } from '../../src/domain/status';
import {
  getSignSegments,
  getUtilization,
  getVehicleKinds,
  isSaturated,
  maxVehiclesPerDirection,
  resolveVehicleCount,
} from '../../src/world/scenes/networkTraffic';

const network: NetworkStatus = {
  status: 'online',
  downloadMbps: 430,
  uploadMbps: 190,
  downloadCapacityMbps: 1000,
  uploadCapacityMbps: 200,
  trafficLevel: 'busy',
  impact: '',
  reason: '',
};

test('utilization is relative to the configured line speed of each direction', () => {
  assert.equal(getUtilization(network, 'download'), 0.43);
  assert.equal(getUtilization(network, 'upload'), 0.95);
  assert.equal(isSaturated(network, 'download'), false);
  assert.equal(isSaturated(network, 'upload'), true);
  assert.equal(getUtilization({ ...network, downloadMbps: 5000 }, 'download'), 1);
  assert.equal(getUtilization({ ...network, downloadCapacityMbps: undefined }, 'download'), 0.43);
});

test('vehicle count stays calm, never drops as throughput rises, and is capped', () => {
  assert.equal(resolveVehicleCount(0, 0), 0);
  assert.equal(resolveVehicleCount(5, 0.005), 1);
  assert.equal(resolveVehicleCount(36, 0.18), 2);
  assert.equal(resolveVehicleCount(430, 0.43), 3);
  assert.equal(resolveVehicleCount(100_000, 1), maxVehiclesPerDirection);

  let previous = 0;
  for (let mbps = 0; mbps <= 1000; mbps += 1) {
    const count = resolveVehicleCount(mbps, mbps / 1000);
    assert.ok(count >= previous && count <= maxVehiclesPerDirection);
    previous = count;
  }
});

test('heavier traffic introduces heavier vehicles', () => {
  assert.deepEqual(getVehicleKinds(5), ['car']);
  assert.ok(!getVehicleKinds(50).includes('truck'));
  assert.ok(getVehicleKinds(500).includes('truck'));
});

test('the sign lights a segment for any traffic and all of them at capacity', () => {
  assert.equal(getSignSegments(0, 0, 6), 0);
  assert.equal(getSignSegments(1, 0.001, 6), 1);
  assert.equal(getSignSegments(1000, 1, 6), 6);
});
