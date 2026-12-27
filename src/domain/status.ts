export type StatusState = 'online' | 'warning' | 'offline' | 'unknown';

/** The only words used for a state, everywhere on the page. */
export const statusLabels: Record<StatusState, string> = {
  online: 'Healthy',
  warning: 'Warning',
  offline: 'Offline',
  unknown: 'Unknown',
};

export type GlobalStatus = 'operational' | 'degraded' | 'incident' | 'unknown';

export type TimeOfDay = 'dawn' | 'day' | 'sunset' | 'night';

export type ServiceKind = 'service' | 'container' | 'machine';

export type ServiceStatus = {
  id: string;
  name: string;
  kind: ServiceKind;
  group: string;
  slot: string;
  status: StatusState;
  impact: string;
  reason: string;
  cpu?: number;
  memory?: number;
  grafanaUrl?: string;
};

export type TrafficLevel = 'calm' | 'normal' | 'busy' | 'congested';

export type NetworkStatus = {
  status: StatusState;
  downloadMbps: number;
  uploadMbps: number;
  /** Line speed; without it the scene assumes 1000 Mbps. */
  downloadCapacityMbps?: number;
  uploadCapacityMbps?: number;
  trafficLevel: TrafficLevel;
  impact: string;
  reason: string;
  grafanaUrl?: string;
};

export type ExternalActivity = {
  id: string;
  label: string;
  status: StatusState;
  activityLevel: 'calm' | 'active' | 'delayed';
  impact: string;
  reason: string;
  grafanaUrl?: string;
};

/** A container that is switched off on purpose; it rides on the cargo ship. */
export type ParkedContainer = {
  id: string;
  name: string;
  reason: string;
};

export type BillboardMonitor = {
  name: string;
  status: StatusState;
  pingMs?: number;
};

export type Billboard = {
  title: string;
  /** At most three, so the layout never breaks. */
  monitors: BillboardMonitor[];
  url?: string;
};

export type StatusSummary = Record<StatusState, number>;
