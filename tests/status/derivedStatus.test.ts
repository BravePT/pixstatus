import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PixStatusConfig } from '../../src/domain/config';
import {
  getGlobalStatus,
  getGroupStatus,
  getHealthMessage,
  getPrimaryIncident,
  getStatusSummary,
  getWebsiteProblem,
} from '../../src/domain/derivedStatus';
import type { ServiceStatus, StatusState } from '../../src/domain/status';

test('global precedence remains offline, warning, unknown, then operational', () => {
  const config = makeConfig([
    makeService('online-service', 'online'),
    makeService('unknown-service', 'unknown'),
    makeService('warning-service', 'warning'),
    makeService('offline-service', 'offline'),
  ]);

  assert.equal(getGlobalStatus(config), 'incident');
  assert.equal(getGlobalStatus({ ...config, services: config.services.slice(0, 3) }), 'degraded');
  assert.equal(getGlobalStatus({ ...config, services: config.services.slice(0, 2) }), 'unknown');
  assert.equal(getGlobalStatus({ ...config, services: config.services.slice(0, 1) }), 'operational');
});

test('group aggregation uses the accepted worst-state precedence', () => {
  assert.equal(getGroupStatus([]), 'unknown');
  assert.equal(getGroupStatus([makeService('healthy', 'online')]), 'online');
  assert.equal(
    getGroupStatus([makeService('healthy', 'online'), makeService('unknown', 'unknown')]),
    'unknown',
  );
  assert.equal(
    getGroupStatus([makeService('unknown', 'unknown'), makeService('warning', 'warning')]),
    'warning',
  );
  assert.equal(
    getGroupStatus([makeService('warning', 'warning'), makeService('offline', 'offline')]),
    'offline',
  );
});

test('primary incident follows deterministic category priority', () => {
  const config = makeConfig([
    makeService('warning-service', 'warning', 'media'),
    makeService('offline-service', 'offline', 'nas'),
  ]);
  config.network.status = 'offline';
  config.externalActivity = [
    {
      id: 'external-offline',
      label: 'External Offline',
      status: 'offline',
      activityLevel: 'delayed',
      impact: 'External impact.',
      reason: 'External reason.',
    },
  ];

  assert.deepEqual(getPrimaryIncident(config)?.id, 'offline-service');

  config.services = config.services.filter((service) => service.status !== 'offline');
  assert.equal(getPrimaryIncident(config)?.id, 'external-offline');

  config.network.status = 'online';
  config.externalActivity = [];
  assert.equal(getPrimaryIncident(config)?.id, 'warning-service');

  config.services[0].status = 'online';
  config.network.status = 'warning';
  assert.equal(getPrimaryIncident(config)?.id, 'network');

  config.network.status = 'online';
  config.services.push(makeService('unknown-service', 'unknown'));
  assert.equal(getPrimaryIncident(config)?.id, 'unknown-service');
});

test('same-priority services use stable group and service ID ordering', () => {
  const services = [
    makeService('z-service', 'offline', 'nas'),
    makeService('b-service', 'offline', 'homelab'),
    makeService('a-service', 'offline', 'homelab'),
  ];

  const first = getPrimaryIncident(makeConfig(services));
  const reordered = getPrimaryIncident(makeConfig([...services].reverse()));

  assert.equal(first?.id, 'a-service');
  assert.equal(reordered?.id, 'a-service');
});

test('status summaries count healthy, warning, offline and unknown services', () => {
  const summary = getStatusSummary([
    makeService('online-1', 'online'),
    makeService('online-2', 'online'),
    makeService('warning', 'warning'),
    makeService('offline', 'offline'),
    makeService('unknown', 'unknown'),
  ]);

  assert.deepEqual(summary, { online: 2, warning: 1, offline: 1, unknown: 1 });
});

test('health message communicates the selected incident in plain language', () => {
  const healthy = makeConfig([makeService('healthy', 'online')]);
  assert.equal(getHealthMessage(healthy), 'All Services Operational');

  const offline = makeConfig([makeService('photo-backup', 'offline', 'nas', 'Photo Backup')]);
  assert.equal(getHealthMessage(offline), 'Photo Backup Offline');

  const warnings = makeConfig([
    makeService('warning-1', 'warning'),
    makeService('warning-2', 'warning'),
    makeService('warning-3', 'warning'),
  ]);
  assert.equal(getHealthMessage(warnings), '3 Services Need Attention');

  const network = makeConfig([]);
  network.network.status = 'offline';
  assert.equal(getHealthMessage(network), 'Network Unavailable');

  const unknown = makeConfig([makeService('unknown', 'unknown')]);
  assert.equal(getHealthMessage(unknown), 'Status Unknown');
});

test('a website that is down is named, and leaves the services headline alone', () => {
  const sites = (...states: StatusState[]) => ({
    ...makeConfig([makeService('healthy', 'online')]),
    billboard: { title: 'Sites', monitors: states.map((status, index) => ({ name: `Site ${index + 1}`, status })) },
  });
  assert.equal(getWebsiteProblem(sites('online', 'unknown')), undefined);
  assert.equal(getWebsiteProblem(sites('online', 'offline')), 'Website down: Site 2');
  assert.equal(getWebsiteProblem(sites('offline', 'offline')), '2 websites down');
  assert.equal(getHealthMessage(sites('offline')), 'All Services Operational');
});

function makeConfig(services: ServiceStatus[]): PixStatusConfig {
  return {
    configVersion: 1,
    app: {
      name: 'PixStatus',
      statusText: 'Test wall',
      timezone: 'UTC',
      refreshIntervalSeconds: 30,
    },
    theme: { mode: 'day', scene: 'harbor' },
    labels: {
      mainBuilding: 'Homelab',
      secondaryBuilding: 'NAS',
      portName: 'Port',
      networkRoad: 'Network road',
      gateway: 'Gateway',
    },
    network: {
      status: 'online',
      downloadMbps: 100,
      uploadMbps: 20,
      trafficLevel: 'normal',
      impact: 'Network impact.',
      reason: 'Network reason.',
    },
    externalActivity: [],
    services,
  };
}

function makeService(
  id: string,
  status: StatusState,
  group = 'homelab',
  name = id,
): ServiceStatus {
  return {
    id,
    name,
    kind: 'service',
    group,
    slot: 'homelab-1-1',
    status,
    impact: `${name} impact.`,
    reason: `${name} reason.`,
  };
}
