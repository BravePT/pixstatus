import type { ConfigFailure, LoadedConfig } from '../domain/config';
import { fallbackConfig } from './defaultConfig';
import type { ConfigLoadResult } from './loadConfig';

export function resolveInitialConfig(result: ConfigLoadResult): LoadedConfig {
  if (result.ok) {
    return liveRuntimeConfig(result);
  }

  return {
    config: fallbackConfig,
    source: 'none',
    state: result.kind,
    warnings: [],
    failure: toFailure(result),
    lastAttemptAt: result.attemptedAt,
  };
}

export function resolveRefreshedConfig(
  current: LoadedConfig,
  result: ConfigLoadResult,
): LoadedConfig {
  if (result.ok) {
    return liveRuntimeConfig(result);
  }

  if (current.source === 'runtime') {
    return {
      config: current.config,
      source: 'runtime',
      state: 'stale',
      warnings: current.warnings,
      failure: toFailure(result),
      lastSuccessAt: current.lastSuccessAt,
      lastAttemptAt: result.attemptedAt,
    };
  }

  return {
    config: fallbackConfig,
    source: 'none',
    state: result.kind,
    warnings: [],
    failure: toFailure(result),
    lastAttemptAt: result.attemptedAt,
  };
}

function liveRuntimeConfig(result: Extract<ConfigLoadResult, { ok: true }>): LoadedConfig {
  return {
    config: result.config,
    source: 'runtime',
    state: 'live',
    warnings: result.warnings,
    lastSuccessAt: result.loadedAt,
    lastAttemptAt: result.attemptedAt,
  };
}

function toFailure(result: Extract<ConfigLoadResult, { ok: false }>): ConfigFailure {
  return {
    kind: result.kind,
    message: result.message,
    issues: result.issues,
  };
}
