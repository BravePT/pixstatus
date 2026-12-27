import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import schema from '../../config/pixstatus.config.schema.json';
import {
  canonicalSlotIds,
  groupCapacities,
  supportedConfigVersion,
  supportedGroups,
} from '../../src/config/configContract';
import { parseAndValidateConfig, validateConfig } from '../../src/config/validateConfig';
import { slots } from '../../server/validateHomelab.ts';

const minimalConfig = JSON.parse(
  readFileSync(new URL('../../config/pixstatus.config.minimal.json', import.meta.url), 'utf8'),
);
const exampleConfig = JSON.parse(
  readFileSync(new URL('../../config/pixstatus.config.example.json', import.meta.url), 'utf8'),
);

test('minimal configuration is valid', () => {
  const result = validateConfig(minimalConfig);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.config.services.length, 1);
    assert.equal(result.config.services[0].slot, 'homelab-1-1');
  }
});

test('full example configuration is valid', () => {
  const result = validateConfig(exampleConfig);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.config.services.length, 6);
  }
});

test('legacy configuration without configVersion is accepted with a warning', () => {
  const { configVersion: _omitted, ...legacy } = minimalConfig;
  const result = validateConfig(legacy);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.config.configVersion, 1);
    assert.match(result.warnings.join(' '), /legacy version 1/);
  }
});

test('unsupported configVersion is rejected', () => {
  const result = validateConfig({ ...minimalConfig, configVersion: 2 });
  assertInvalidAt(result, '/configVersion');
});

test('reordering services does not change automatic assignments', () => {
  const first = validateConfig({
    configVersion: 1,
    services: [service('beta', 'media'), service('alpha', 'media')],
  });
  const second = validateConfig({
    configVersion: 1,
    services: [service('alpha', 'media'), service('beta', 'media')],
  });

  assert.deepEqual(assignments(first), assignments(second));
});

test('automatic assignment is deterministic by stable service ID', () => {
  const result = validateConfig({
    configVersion: 1,
    services: [service('beta', 'media'), service('alpha', 'media')],
  });

  assert.deepEqual(assignments(result), {
    alpha: 'media-1-1',
    beta: 'media-1-2',
  });
});

test('duplicate service IDs are rejected', () => {
  const result = validateConfig({
    configVersion: 1,
    services: [service('same'), service('same')],
  });
  assertInvalidAt(result, '/services/1/id');
});

test('duplicate explicit slots are rejected', () => {
  const result = validateConfig({
    configVersion: 1,
    services: [
      service('first', 'media', { slot: 'media-1-1' }),
      service('second', 'media', { slot: 'media-1-1' }),
    ],
  });
  assertInvalidAt(result, '/services/1/slot');
});

test('unsupported groups are rejected', () => {
  const result = validateConfig({
    configVersion: 1,
    services: [service('wrong-group', 'unsupported')],
  });
  assertInvalidAt(result, '/services/0/group');
});

test('invalid group and slot combinations are rejected', () => {
  const result = validateConfig({
    configVersion: 1,
    services: [service('wrong-slot', 'media', { slot: 'homelab-1-1' })],
  });
  assertInvalidAt(result, '/services/0/slot');
});

test('invalid status is rejected rather than converted to unknown', () => {
  const result = validateConfig({
    configVersion: 1,
    services: [{ ...service('bad-status'), status: 'healthy' }],
  });
  assertInvalidAt(result, '/services/0/status');
});

test('missing required service fields reject the complete candidate', () => {
  const result = validateConfig({
    configVersion: 1,
    services: [{ id: 'missing-name', group: 'homelab', status: 'online' }],
  });
  assertInvalidAt(result, '/services/0/name');
});

test('per-group capacity overflow is rejected', () => {
  const result = validateConfig({
    configVersion: 1,
    services: [service('media-a', 'media'), service('media-b', 'media'), service('media-c', 'media')],
  });
  assertInvalidAt(result, '/services');
  assert.match(issueText(result), /media contains 3 services but supports 2/);
});

test('total capacity overflow is rejected', () => {
  const services = Array.from({ length: 25 }, (_, index) =>
    service(`service-${index + 1}`, supportedGroups[index % supportedGroups.length]),
  );
  const result = validateConfig({ configVersion: 1, services });
  assertInvalidAt(result, '/services');
});

test('malformed JSON is rejected', () => {
  const malformed = readFileSync(
    new URL('../fixtures/malformed-config.json', import.meta.url),
    'utf8',
  );
  const result = parseAndValidateConfig(malformed);
  assertInvalidAt(result, '/');
  assert.match(issueText(result), /malformed JSON/);
});

test('TypeScript contract, JSON Schema, and frozen harbor slots stay consistent', () => {
  const contract = schema['x-pixstatus-contract'];
  assert.equal(contract.supportedConfigVersion, supportedConfigVersion);
  assert.deepEqual(contract.supportedGroups, [...supportedGroups]);
  assert.deepEqual(contract.groupCapacities, groupCapacities);
  assert.deepEqual(contract.canonicalSlotIds, canonicalSlotIds);
  assert.deepEqual(schema.$defs.service.properties.group.enum, [...supportedGroups]);
  assert.deepEqual(schema.$defs.service.properties.slot.enum, canonicalSlotIds);
  assert.deepEqual(
    slots,
    canonicalSlotIds,
  );
});


function service(
  id: string,
  group = 'homelab',
  additions: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    name: id,
    group,
    status: 'online',
    ...additions,
  };
}

function assignments(result: ReturnType<typeof validateConfig>): Record<string, string> {
  assert.equal(result.ok, true, issueText(result));
  if (!result.ok) {
    return {};
  }

  return Object.fromEntries(
    result.config.services
      .map((configuredService) => [configuredService.id, configuredService.slot] as const)
      .sort(([left], [right]) => left.localeCompare(right)),
  );
}

function assertInvalidAt(result: ReturnType<typeof validateConfig>, path: string): void {
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.issues.some((issue) => issue.path === path), issueText(result));
  }
}

function issueText(result: ReturnType<typeof validateConfig>): string {
  return result.ok
    ? 'configuration unexpectedly passed'
    : result.issues.map((issue) => `${issue.path} ${issue.message}`).join(' | ');
}
