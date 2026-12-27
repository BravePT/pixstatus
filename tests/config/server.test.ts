import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildConfig, type Homelab, type Memory, type Metrics, type Readings } from '../../server/buildConfig.ts';
import { buildDemoConfig } from '../../server/demo.ts';
import { validateHomelab } from '../../server/validateHomelab.ts';
import { validateConfig } from '../../src/config/validateConfig';

const homelab = JSON.parse(readFileSync('config/homelab.example.json', 'utf8')) as Homelab;
const now = 1_000_000;

function metrics(host: 'server' | 'nas', at = now): Metrics {
  const chart = (dimensions: Record<string, number>) => ({
    last_updated: at,
    dimensions: Object.fromEntries(Object.entries(dimensions).map(([key, value]) => [key, { value }])),
  });
  const result: Metrics = {
    'system.cpu': chart({ user: 4, system: 1, iowait: 1, idle: 94 }),
    'system.ram': chart({ free: 500, used: 250, cached: 250 }),
    'net.eth0': chart({ received: 5000, sent: -1000 }),
  };
  for (const service of homelab.services) {
    if (!service.container || (service.host ?? 'server') !== host) continue;
    result[`cgroup_${service.container}.cpu`] = chart({ user: 20 });
    result[`cgroup_${service.container}.mem_usage`] = chart({ ram: 100, swap: 0 });
  }
  return result;
}

function readings(changes: Partial<Readings> = {}): Readings {
  return {
    now,
    metrics: { server: metrics('server', changes.now), nas: metrics('nas', changes.now) },
    cores: { server: 10, nas: 4 },
    answers: Object.fromEntries(homelab.services.filter(({ url }) => url).map(({ id }) => [id, true])),
    internet: true,
    monitors: [{ name: 'A', status: 'online', pingMs: 80 }],
    ...changes,
  };
}

function build(input: Readings, memory: Memory = new Map()) {
  const result = validateConfig(JSON.parse(JSON.stringify(buildConfig(homelab, input, memory))));
  assert.ok(result.ok, JSON.stringify(result));
  return result.config;
}
const find = (config: ReturnType<typeof build>, id: string) => config.services.find((service) => service.id === id);

test('a healthy homelab is a valid configuration', () => {
  const config = build(readings());
  assert.equal(config.services.length, homelab.services.length);
  assert.deepEqual(config.externalActivity.map(({ label }) => label), ['Backup', 'Reverse Proxy']);
  assert.ok(config.services.every(({ status }) => status === 'online'));
  assert.equal(find(config, 'media')?.cpu, 2);
  assert.equal(find(config, 'media')?.memory, 10);
  assert.equal(find(config, 'nas')?.cpu, 5);
  assert.equal(config.network.downloadMbps, 5);
  assert.equal(config.network.uploadMbps, 1);
  assert.deepEqual(config.parked?.map(({ id }) => id), ['test-server']);
});

test('a restart is one quiet round, then a warning, and offline only after three minutes', () => {
  const memory: Memory = new Map();
  const at = (seconds: number, up: boolean) => {
    const time = now + seconds;
    const base = readings({ now: time });
    return find(build({ ...base, answers: { ...base.answers, media: up } }, memory), 'media')?.status;
  };
  assert.deepEqual([at(0, true), at(15, false), at(30, false), at(180, false), at(210, false), at(225, true)],
    ['online', 'online', 'warning', 'warning', 'offline', 'online']);
});

test('a container that is already missing at the start is offline', () => {
  const input = readings();
  delete input.metrics.server?.['cgroup_postgres.cpu'];
  assert.equal(find(build(input), 'database')?.status, 'offline');
});

test('without Netdata, services that answer stay online and the rest are unknown', () => {
  const config = build(readings({ metrics: { server: undefined, nas: undefined } }));
  assert.equal(find(config, 'media')?.status, 'online');
  assert.equal(find(config, 'database')?.status, 'unknown');
  assert.equal(config.network.status, 'unknown');
});

test('old Netdata values count as missing', () => {
  const config = build(readings({ metrics: { server: metrics('server', now - 600), nas: metrics('nas') } }));
  assert.equal(find(config, 'database')?.status, 'unknown');
});

test('a parked container that starts again leaves the ship', () => {
  const input = readings();
  input.metrics.server!['cgroup_test-server.cpu'] = { last_updated: now, dimensions: { user: { value: 1 } } };
  assert.deepEqual(build(input).parked?.map(({ id }) => id), []);
});

test('the billboard never shows more than three sites', () => {
  const monitors = ['A', 'B', 'C', 'D'].map((name) => ({ name, status: 'online' as const }));
  assert.equal(build(readings({ monitors })).billboard?.monitors.length, 3);
  assert.equal(build(readings({ monitors: undefined })).billboard?.monitors[0].status, 'unknown');
});

test('every demo scene is a valid configuration with 24 services', () => {
  for (const scene of ['calm', 'busy', 'warning', 'incident', 'site-down', undefined]) {
    const result = validateConfig(buildDemoConfig(now, scene));
    assert.ok(result.ok, JSON.stringify(result));
    assert.equal(result.config.app.demo, true);
    assert.equal(result.config.services.length, 24);
  }
});

test('one lost internet check keeps the road alive; a lasting one closes it', () => {
  const memory: Memory = new Map();
  const at = (seconds: number, internet: boolean) =>
    build(readings({ now: now + seconds, internet }), memory).network.status;
  assert.deepEqual([at(0, true), at(15, false), at(30, false), at(210, false), at(225, true)],
    ['online', 'online', 'warning', 'offline', 'online']);
});

test('unreadable numbers count as no reading, never as healthy', () => {
  const input = readings();
  input.metrics.server!['net.eth0'] = { last_updated: now, dimensions: { received: { value: null } } } as never;
  input.metrics.server!['cgroup_postgres.cpu'] = { last_updated: 'soon' } as never;
  const config = build({
    ...input, metrics: { ...input.metrics, nas: '<html>' as never }, answers: { ...input.answers, nas: undefined },
  });
  assert.equal(find(config, 'nas')?.status, 'unknown');
  assert.equal(find(config, 'database')?.status, 'offline');
  assert.equal(find(config, 'backup')?.status, 'unknown');
});

test('the example file is valid', () => {
  assert.deepEqual(validateHomelab(homelab), []);
});

test('mistakes in the homelab file are named', () => {
  const [first, ...rest] = homelab.services;
  const broken = (changes: object) => validateHomelab({ ...homelab, ...changes }).join('\n');
  assert.match(broken({ services: [] }), /at least one service/);
  assert.match(broken({ services: Array.from({ length: 25 }, (_, index) => ({ ...first, id: `s${index}` })) }), /25 services; the yard has 24/);
  assert.match(broken({ services: [first, { ...first, id: 'other' }] }), /already taken/);
  assert.match(broken({ services: [{ ...first, slot: 'homelab-9-9' }, ...rest] }), /does not exist/);
  assert.match(broken({ services: [{ ...first, url: 'javascript:alert(1)' }, ...rest] }), /http or https/);
  assert.match(broken({ services: [{ ...first, check: '//elsewhere.example' }, ...rest] }), /check must be a path/);
  assert.match(broken({ services: [{ id: 'x', slot: 'nas-2-2', name: 'X' }, ...rest] }), /can never be known/);
  assert.match(broken({ services: [{ ...first, host: 'moon' }, ...rest] }), /host must be one of/);
  assert.match(broken({ timezone: 'Mars/Base' }), /timezone/);
  assert.match(broken({ netdata: {} }), /at least one machine/);
  assert.match(broken({ pasword: 'x' }), /not a known setting/);
  assert.deepEqual(validateHomelab([]), ['The file must contain one JSON object.']);
});
