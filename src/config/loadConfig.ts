import type { ConfigFailureKind, ConfigIssue, PixStatusConfig } from '../domain/config';
import { assetUrl } from '../assetUrl';
import { parseAndValidateConfig } from './validateConfig';

export const configUrl = assetUrl('/config/pixstatus.config.json');
const requestTimeoutMs = 10_000;

export type ConfigLoadResult =
  | {
      ok: true;
      config: PixStatusConfig;
      warnings: string[];
      loadedAt: Date;
      attemptedAt: Date;
    }
  | {
      ok: false;
      kind: ConfigFailureKind;
      message: string;
      issues: ConfigIssue[];
      attemptedAt: Date;
    };

export async function loadConfig(): Promise<ConfigLoadResult> {
  const attemptedAt = new Date();

  try {
    let text: string;
    if (import.meta.env?.MODE === 'demo') {
      // The hosted demo has no server, so the page makes up its own data.
      const { buildDemoConfig } = await import('../../server/demo.ts');
      const scene = new URLSearchParams(window.location.search).get('scene') ?? undefined;
      text = JSON.stringify(buildDemoConfig(Date.now() / 1000, scene));
    } else {
      const response = await fetch(configUrl, {
        cache: 'no-store',
        // Without a limit, one hung request would stop every later refresh.
        signal: AbortSignal.timeout(requestTimeoutMs),
      });

      if (!response.ok) {
        return unavailableResult(`Runtime configuration returned HTTP ${response.status}.`, attemptedAt);
      }
      text = await response.text();
    }

    const result = parseAndValidateConfig(text);
    if (!result.ok) {
      const message = summarizeIssues(result.issues);
      console.warn(`[PixStatus] Runtime configuration rejected. ${message}`);
      return {
        ok: false,
        kind: 'invalid',
        message,
        issues: result.issues,
        attemptedAt,
      };
    }

    for (const warning of result.warnings) {
      console.warn(`[PixStatus] ${warning}`);
    }

    if (result.config.app.demo) {
      result.config.app.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    }

    const loadedAt = new Date();
    return {
      ok: true,
      config: result.config,
      warnings: result.warnings,
      loadedAt,
      attemptedAt,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown network error.';
    return unavailableResult(`Runtime configuration could not be loaded. ${detail}`, attemptedAt);
  }
}

function unavailableResult(message: string, attemptedAt: Date): ConfigLoadResult {
  console.warn(`[PixStatus] ${message}`);
  return {
    ok: false,
    kind: 'unavailable',
    message,
    issues: [{ path: configUrl, message }],
    attemptedAt,
  };
}

function summarizeIssues(issues: ConfigIssue[]): string {
  const first = issues[0];
  if (!first) {
    return 'The configuration is invalid.';
  }

  const suffix = issues.length > 1 ? ` (+${issues.length - 1} more)` : '';
  return `${first.path} ${first.message}${suffix}`;
}
