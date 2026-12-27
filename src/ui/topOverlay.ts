import type { LoadedConfig } from '../domain/config';
import { getGlobalStatus, getHealthMessage, getWebsiteProblem } from '../domain/derivedStatus';
import type { SceneTheme } from '../world/sceneTheme';
import { renderHtml } from './renderHtml';

const globalLabels = {
  operational: 'Operational',
  degraded: 'Degraded',
  incident: 'Incident',
  unknown: 'Unknown',
};

export function renderTopOverlay(
  element: HTMLElement,
  loaded: LoadedConfig,
  sceneTheme: SceneTheme,
): void {
  // Old data keeps its last message, but never the colour of a live state.
  const stale = loaded.state === 'stale';
  const globalStatus = stale ? 'unknown' : getGlobalStatus(loaded.config);
  const lastMessage = getHealthMessage(loaded.config);
  const healthMessage = stale ? 'Data Is Out Of Date' : lastMessage;
  const websiteProblem = stale ? undefined : getWebsiteProblem(loaded.config);
  const detail = stale ? `Last known: ${lastMessage}` : (websiteProblem ?? globalLabels[globalStatus]);
  const presentation = getConfigPresentation(loaded);
  const lastSuccess = loaded.lastSuccessAt
    ? `Updated ${formatTime(loaded.lastSuccessAt, loaded.config.app.timezone)}`
    : 'No runtime update';

  element.dataset.theme = sceneTheme;
  renderHtml(element, `
    <div class="top-left-cluster">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true"></span>
        <div class="brand-copy">
          <strong>${escapeHtml(loaded.config.app.name)}</strong>
          <span>${escapeHtml(loaded.config.app.statusText)}</span>
        </div>
      </div>
      <div class="health-message ${globalStatus}" aria-live="polite">
        <span class="health-dot" aria-hidden="true"></span>
        <div>
          <strong>${escapeHtml(healthMessage)}</strong>
          <span class="${websiteProblem ? 'website-problem' : ''}">${escapeHtml(detail)}</span>
        </div>
      </div>
    </div>
    <div class="top-meta">
      <span class="config-notice ${presentation.className}" title="${escapeHtml(presentation.detail)}">
        ${escapeHtml(presentation.label)}
      </span>
      <div class="time-pill">
        <span>${escapeHtml(sceneTheme)}</span>
        <strong>${escapeHtml(lastSuccess)}</strong>
      </div>
    </div>
  `);
}

function getConfigPresentation(loaded: LoadedConfig): {
  className: string;
  label: string;
  detail: string;
} {
  const failureDetail = loaded.failure?.message ?? 'No configuration error is active.';

  if (loaded.state === 'live' && loaded.config.app.demo) {
    return { className: 'demo', label: 'Demo', detail: 'Everything shown is made up. No homelab is connected.' };
  }

  if (loaded.source === 'none') {
    return loaded.state === 'invalid'
      ? {
          className: 'invalid',
          label: 'No data · invalid config',
          detail: failureDetail,
        }
      : {
          className: 'unavailable',
          label: 'No data · collector unavailable',
          detail: failureDetail,
        };
  }

  if (loaded.state === 'stale') {
    if (loaded.failure?.kind === 'invalid') {
      return {
        className: 'invalid',
        label: 'Invalid update · last valid',
        detail: `${failureDetail} The candidate was rejected atomically.`,
      };
    }

    return {
      className: 'stale',
      label: 'Stale · endpoint unavailable',
      detail: `${failureDetail} The last valid runtime data is retained.`,
    };
  }

  if (loaded.warnings.length > 0) {
    return {
      className: 'warning',
      label: 'Live · config warning',
      detail: loaded.warnings.join(' '),
    };
  }

  return {
    className: 'live',
    label: 'Live',
    detail: 'The runtime configuration loaded successfully.',
  };
}

function formatTime(value: Date, timeZone: string): string {
  return value.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
