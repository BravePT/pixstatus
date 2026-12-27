import './styles.css';
import { loadConfig } from './config/loadConfig';
import { resolveInitialConfig, resolveRefreshedConfig } from './config/resolveConfigState';
import type { LoadedConfig } from './domain/config';
import { PixStatusWorld } from './world/PixStatusWorld';
import { resolveTimeOfDay } from './world/systems/TimeOfDaySystem';
import { createTooltip } from './ui/tooltip';
import { renderTopOverlay } from './ui/topOverlay';
import { renderBottomOverlay } from './ui/bottomOverlay';
import { resolveSceneTheme } from './world/sceneTheme';

const worldRoot = getElement('world-root');
const topOverlay = getElement('top-overlay');
const bottomOverlay = getElement('bottom-overlay');
const tooltipElement = getElement('tooltip');

const tooltip = createTooltip(tooltipElement);
const world = new PixStatusWorld(worldRoot, tooltip);

let currentConfig: LoadedConfig | undefined;
let refreshTimer: number | undefined;
const sceneRetrySeconds = 60;

start().catch((error: unknown) => {
  console.error('[PixStatus] Failed to start PixStatus.', error);
});

async function start(): Promise<void> {
  const loaded = resolveInitialConfig(await loadConfig());
  currentConfig = loaded;
  const timeOfDay = resolveTimeOfDay(loaded.config.theme.mode, loaded.config.app.timezone);

  renderUi(loaded, resolveSceneTheme(timeOfDay));
  try {
    await world.init(loaded, timeOfDay);
  } catch (error) {
    // The HUD still works without the scene; an unattended wall retries alone.
    console.error('[PixStatus] The harbor scene could not start.', error);
    showSceneNotice();
    window.setTimeout(() => window.location.reload(), sceneRetrySeconds * 1000);
  }
  scheduleRefresh(loaded.config.app.refreshIntervalSeconds);
}

async function refreshConfig(): Promise<void> {
  const loaded = await loadConfig();
  const effectiveConfig = currentConfig
    ? resolveRefreshedConfig(currentConfig, loaded)
    : resolveInitialConfig(loaded);
  currentConfig = effectiveConfig;

  const timeOfDay = resolveTimeOfDay(
    effectiveConfig.config.theme.mode,
    effectiveConfig.config.app.timezone,
  );

  world.update(effectiveConfig.config, timeOfDay);
  renderUi(effectiveConfig, resolveSceneTheme(timeOfDay));
  scheduleRefresh(effectiveConfig.config.app.refreshIntervalSeconds);
}

function renderUi(loaded: LoadedConfig, sceneTheme: ReturnType<typeof resolveSceneTheme>): void {
  renderTopOverlay(topOverlay, loaded, sceneTheme);
  renderBottomOverlay(bottomOverlay, loaded);
  tooltip.setContext(loaded.lastSuccessAt, loaded.config.app.timezone);
}

function showSceneNotice(): void {
  const notice = document.createElement('p');
  notice.className = 'scene-notice';
  notice.setAttribute('role', 'alert');
  notice.textContent = `The harbor scene could not load. Retrying in ${sceneRetrySeconds} seconds.`;
  worldRoot.replaceChildren(notice);
}

function scheduleRefresh(seconds: number): void {
  if (typeof refreshTimer === 'number') {
    window.clearTimeout(refreshTimer);
  }

  refreshTimer = window.setTimeout(() => {
    refreshConfig().catch((error: unknown) => {
      console.error('[PixStatus] Failed to refresh config.', error);
      scheduleRefresh(seconds);
    });
  }, seconds * 1000);
}

function getElement(id: string): HTMLElement {
  const element = document.getElementById(id);

  if (!element) {
    throw new Error(`Missing #${id} element.`);
  }

  return element;
}
