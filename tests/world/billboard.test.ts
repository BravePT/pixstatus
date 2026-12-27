import assert from 'node:assert/strict';
import test from 'node:test';
import type { NetworkStatus, StatusState } from '../../src/domain/status';
import { formatMbps } from '../../src/domain/formatMbps';
import { getBillboardPages } from '../../src/world/scenes/billboardPages';

const network = (status: StatusState): NetworkStatus => ({
  status, downloadMbps: 1, uploadMbps: 1, trafficLevel: 'calm', impact: '', reason: '',
});
const sites = (status: StatusState) => ({ title: 'Uptime', monitors: [{ name: 'A', status }] });

test('the billboard alternates, and stays on the page that has a problem', () => {
  assert.deepEqual(getBillboardPages(network('online'), undefined), ['network']);
  assert.deepEqual(getBillboardPages(network('online'), sites('online')), ['network', 'monitors']);
  assert.deepEqual(getBillboardPages(network('online'), sites('offline')), ['monitors']);
  assert.deepEqual(getBillboardPages(network('offline'), sites('online')), ['network']);
  assert.deepEqual(getBillboardPages(network('offline'), sites('offline')), ['network', 'monitors']);
});

test('speeds stay short', () => {
  assert.equal(formatMbps(0), '0 Mbps');
  assert.equal(formatMbps(0.02), '0.1 Mbps');
  assert.equal(formatMbps(9.96), '10 Mbps');
  assert.equal(formatMbps(9_400), '9400 Mbps');
  assert.equal(formatMbps(98_700), '99 Gbps');
  assert.equal(formatMbps(429.7), '430 Mbps');
});
