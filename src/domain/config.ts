import type {
  Billboard,
  ExternalActivity,
  NetworkStatus,
  ParkedContainer,
  ServiceStatus,
  TimeOfDay,
} from './status';

export type ThemeMode = 'auto' | TimeOfDay;

export type PixStatusConfig = {
  configVersion: 1;
  app: {
    name: string;
    statusText: string;
    timezone: string;
    refreshIntervalSeconds: number;
    /** Everything in this configuration is made up. */
    demo?: boolean;
  };
  theme: {
    mode: ThemeMode;
    scene: 'harbor';
  };
  labels: {
    mainBuilding: string;
    secondaryBuilding: string;
    portName: string;
    networkRoad: string;
    gateway: string;
  };
  network: NetworkStatus;
  externalActivity: ExternalActivity[];
  services: ServiceStatus[];
  parked?: ParkedContainer[];
  billboard?: Billboard;
};

export type ConfigSource = 'runtime' | 'none';
export type ConfigState = 'live' | 'stale' | 'invalid' | 'unavailable';

export type ConfigIssue = {
  path: string;
  message: string;
};

export type ConfigFailureKind = 'invalid' | 'unavailable';

export type ConfigFailure = {
  kind: ConfigFailureKind;
  message: string;
  issues: ConfigIssue[];
};

export type LoadedConfig = {
  config: PixStatusConfig;
  source: ConfigSource;
  state: ConfigState;
  warnings: string[];
  failure?: ConfigFailure;
  lastSuccessAt?: Date;
  lastAttemptAt: Date;
};
