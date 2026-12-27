import type { LoadedConfig } from '../domain/config';
import { getStatusSummary } from '../domain/derivedStatus';
import { statusLabels } from '../domain/status';
import { formatMbps } from '../domain/formatMbps';
import { renderHtml } from './renderHtml';

export function renderBottomOverlay(element: HTMLElement, loaded: LoadedConfig): void {
  const { config } = loaded;
  const summary = getStatusSummary(config.services);
  // Missing readings must not look like an idle line.
  const hasTraffic = config.network.status !== 'unknown';

  element.dataset.stale = String(loaded.state === 'stale');
  renderHtml(element, `
    ${renderMetric('total', 'Total services', config.services.length, 'cube')}
    ${renderMetric('online', 'Healthy', summary.online, 'check')}
    ${renderMetric('warning', 'Warnings', summary.warning, 'warning')}
    ${renderMetric('offline', 'Offline', summary.offline, 'offline')}
    ${renderMetric('unknown', 'Unknown', summary.unknown, 'unknown')}
    <div class="hud-metric network status-${config.network.status}">
      <span class="metric-icon network" aria-hidden="true"></span>
      <span class="metric-copy">
        <small>Network</small>
        <strong>${statusLabels[config.network.status]}</strong>
      </span>
    </div>
    <div class="hud-metric traffic">
      <span class="metric-icon traffic" aria-hidden="true">↕</span>
      <span class="metric-copy">
        <small>Traffic</small>
        <strong>${hasTraffic ? `<span class="download">↓ ${formatMbps(config.network.downloadMbps)}</span><span class="upload">↑ ${formatMbps(config.network.uploadMbps)}</span>` : 'No data'}</strong>
      </span>
    </div>
  `);
}

function renderMetric(
  className: string,
  label: string,
  value: number,
  icon: string,
): string {
  return `
    <div class="hud-metric ${className}">
      <span class="metric-icon ${icon}" aria-hidden="true"></span>
      <span class="metric-copy">
        <small>${label}</small>
        <strong>${value}</strong>
      </span>
    </div>
  `;
}
