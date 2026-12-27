import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveInitialConfig, resolveRefreshedConfig } from '../../src/config/resolveConfigState';
import { getHealthMessage } from '../../src/domain/derivedStatus';
import type { ConfigLoadResult } from '../../src/config/loadConfig';
import { fallbackConfig } from '../../src/config/defaultConfig';

test('repeated failed refreshes preserve complete last-valid runtime data', () => {
  const loadedAt = new Date('2026-08-06T10:00:00Z');
  const initial = resolveInitialConfig(success(loadedAt, fallbackConfig));
  const firstFailure = resolveRefreshedConfig(
    initial,
    unavailable(new Date('2026-08-06T10:00:30Z')),
  );
  const secondFailure = resolveRefreshedConfig(
    firstFailure,
    unavailable(new Date('2026-08-06T10:01:00Z')),
  );

  assert.equal(firstFailure.source, 'runtime');
  assert.equal(firstFailure.state, 'stale');
  assert.strictEqual(firstFailure.config, initial.config);
  assert.equal(firstFailure.lastSuccessAt, loadedAt);
  assert.equal(secondFailure.source, 'runtime');
  assert.equal(secondFailure.state, 'stale');
  assert.strictEqual(secondFailure.config, initial.config);
  assert.equal(secondFailure.lastSuccessAt, loadedAt);
});

test('invalid refresh is stale, retains runtime origin, and reports the candidate error', () => {
  const initial = resolveInitialConfig(success(new Date('2026-08-06T10:00:00Z'), fallbackConfig));
  const next = resolveRefreshedConfig(initial, invalid(new Date('2026-08-06T10:00:30Z')));

  assert.equal(next.source, 'runtime');
  assert.equal(next.state, 'stale');
  assert.strictEqual(next.config, initial.config);
  assert.equal(next.failure?.kind, 'invalid');
});

test('successful refresh immediately recovers to live runtime data', () => {
  const initial = resolveInitialConfig(success(new Date('2026-08-06T10:00:00Z'), fallbackConfig));
  const stale = resolveRefreshedConfig(
    initial,
    unavailable(new Date('2026-08-06T10:00:30Z')),
  );
  const recoveredAt = new Date('2026-08-06T10:01:00Z');
  const recoveredConfig = {
    ...fallbackConfig,
    app: { ...fallbackConfig.app, statusText: 'Recovered runtime data' },
  };
  const recovered = resolveRefreshedConfig(stale, success(recoveredAt, recoveredConfig));

  assert.equal(recovered.source, 'runtime');
  assert.equal(recovered.state, 'live');
  assert.strictEqual(recovered.config, recoveredConfig);
  assert.equal(recovered.lastSuccessAt, recoveredAt);
  assert.equal(recovered.failure, undefined);
});

test('an empty wall, not made-up services, is shown before the first load', () => {
  const initial = resolveInitialConfig(unavailable(new Date('2026-08-06T10:00:00Z')));
  assert.equal(initial.source, 'none');
  assert.equal(initial.state, 'unavailable');
  assert.strictEqual(initial.config, fallbackConfig);
  assert.deepEqual(initial.config.services, []);
  assert.equal(getHealthMessage(initial.config), 'Status Unknown');
  assert.equal(initial.lastSuccessAt, undefined);
});

function success(
  at: Date,
  config: typeof fallbackConfig,
): Extract<ConfigLoadResult, { ok: true }> {
  return {
    ok: true,
    config,
    warnings: [],
    loadedAt: at,
    attemptedAt: at,
  };
}

function unavailable(at: Date): Extract<ConfigLoadResult, { ok: false }> {
  return {
    ok: false,
    kind: 'unavailable',
    message: 'Runtime configuration endpoint is unavailable.',
    issues: [{ path: '/config/pixstatus.config.json', message: 'request failed.' }],
    attemptedAt: at,
  };
}

function invalid(at: Date): Extract<ConfigLoadResult, { ok: false }> {
  return {
    ok: false,
    kind: 'invalid',
    message: '/services/0/status must be equal to one of the allowed values.',
    issues: [{ path: '/services/0/status', message: 'is invalid.' }],
    attemptedAt: at,
  };
}
