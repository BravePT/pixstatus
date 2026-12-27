import type { PixStatusConfig } from '../domain/config';
import { supportedConfigVersion } from './configContract';

export const minimumRefreshIntervalSeconds = 10;

export const configDefaults: Omit<PixStatusConfig, 'services' | 'externalActivity'> = {
  configVersion: supportedConfigVersion,
  app: {
    name: 'PixStatus',
    statusText: 'Infrastructure awareness wall',
    timezone: 'UTC',
    refreshIntervalSeconds: 30,
  },
  theme: {
    mode: 'auto',
    scene: 'harbor',
  },
  labels: {
    mainBuilding: 'Homelab',
    secondaryBuilding: 'NAS',
    portName: 'Homelab Port',
    networkRoad: 'Network',
    gateway: 'Gateway',
  },
  network: {
    status: 'online',
    downloadMbps: 0,
    uploadMbps: 0,
    trafficLevel: 'normal',
    impact: 'Network status is configured.',
    reason: 'No network issue has been reported.',
  },
};

/** Shown until the first successful load: an empty yard, not invented services. */
export const fallbackConfig: PixStatusConfig = {
  ...configDefaults,
  app: {
    ...configDefaults.app,
    statusText: 'Waiting for data',
    refreshIntervalSeconds: minimumRefreshIntervalSeconds,
  },
  network: {
    ...configDefaults.network,
    status: 'unknown',
    impact: 'Nothing has been read yet.',
    reason: 'The collector has not answered.',
  },
  externalActivity: [],
  services: [],
};
