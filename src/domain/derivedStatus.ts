import type { PixStatusConfig } from './config';
import type {
  ExternalActivity,
  GlobalStatus,
  NetworkStatus,
  ServiceStatus,
  StatusState,
  StatusSummary,
  TimeOfDay,
} from './status';

export type PrimaryIncident =
  | {
      type: 'service';
      id: string;
      name: string;
      group: string;
      status: Exclude<StatusState, 'online'>;
      impact: string;
      reason: string;
      url?: string;
    }
  | {
      type: 'network';
      id: 'network';
      name: 'Network';
      group: 'network';
      status: Exclude<StatusState, 'online'>;
      impact: string;
      reason: string;
      url?: string;
    }
  | {
      type: 'external';
      id: string;
      name: string;
      group: 'external';
      status: Exclude<StatusState, 'online'>;
      impact: string;
      reason: string;
      url?: string;
    };

export function getStatusSummary(services: ServiceStatus[]): StatusSummary {
  return services.reduce<StatusSummary>(
    (summary, service) => {
      summary[service.status] += 1;
      return summary;
    },
    { online: 0, warning: 0, offline: 0, unknown: 0 },
  );
}

export function getGlobalStatus(
  config: Pick<PixStatusConfig, 'services' | 'network' | 'externalActivity'>,
): GlobalStatus {
  const statuses: StatusState[] = [
    ...config.services.map((service) => service.status),
    config.network.status,
    ...config.externalActivity.map((activity) => activity.status),
  ];

  if (statuses.includes('offline')) {
    return 'incident';
  }

  if (statuses.includes('warning')) {
    return 'degraded';
  }

  if (statuses.length === 0 || statuses.includes('unknown')) {
    return 'unknown';
  }

  return 'operational';
}

export function getGroupStatus(services: ServiceStatus[]): StatusState {
  if (services.some((service) => service.status === 'offline')) {
    return 'offline';
  }

  if (services.some((service) => service.status === 'warning')) {
    return 'warning';
  }

  if (services.length === 0 || services.some((service) => service.status === 'unknown')) {
    return 'unknown';
  }

  return 'online';
}

export function getPrimaryIncident(
  config: Pick<PixStatusConfig, 'services' | 'network' | 'externalActivity'>,
): PrimaryIncident | undefined {
  const serviceCandidates = config.services
    .filter(hasActionableStatus)
    .map(toServiceIncident);
  const systemCandidates = [
    ...(hasActionableStatus(config.network) ? [toNetworkIncident(config.network)] : []),
    ...config.externalActivity.filter(hasActionableStatus).map(toExternalIncident),
  ];

  return [...serviceCandidates, ...systemCandidates].sort(compareIncidents)[0];
}

export function getHealthMessage(
  config: Pick<PixStatusConfig, 'services' | 'network' | 'externalActivity'>,
): string {
  const incident = getPrimaryIncident(config);

  if (!incident) {
    return 'All Services Operational';
  }

  if (incident.status === 'offline') {
    if (incident.type === 'network') {
      return 'Network Unavailable';
    }

    return `${incident.name} Offline`;
  }

  if (incident.status === 'warning') {
    if (incident.type === 'service') {
      const warningCount = config.services.filter((service) => service.status === 'warning').length;
      return warningCount === 1
        ? `${incident.name} Needs Attention`
        : `${warningCount} Services Need Attention`;
    }

    return incident.type === 'network'
      ? 'Network Needs Attention'
      : `${incident.name} Needs Attention`;
  }

  return 'Status Unknown';
}

/** Watched websites are reported on their own; they never change the services headline. */
export function getWebsiteProblem(config: Pick<PixStatusConfig, 'billboard'>): string | undefined {
  const down = (config.billboard?.monitors ?? []).filter(({ status }) => status === 'offline');
  if (down.length === 0) return undefined;
  return down.length === 1 ? `Website down: ${down[0].name}` : `${down.length} websites down`;
}

export function getTimeOfDay(date = new Date(), timeZone?: string): TimeOfDay {
  let hour = date.getHours();

  if (timeZone) {
    try {
      const formattedHour = new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        hour12: false,
        timeZone,
      }).format(date);
      hour = Number.parseInt(formattedHour, 10);
    } catch {
      hour = date.getHours();
    }
  }

  if (hour >= 5 && hour < 9) {
    return 'dawn';
  }

  if (hour >= 9 && hour < 18) {
    return 'day';
  }

  if (hour >= 18 && hour < 21) {
    return 'sunset';
  }

  return 'night';
}

function hasActionableStatus<T extends { status: StatusState }>(
  subject: T,
): subject is T & { status: Exclude<StatusState, 'online'> } {
  return subject.status !== 'online';
}

function toServiceIncident(
  service: ServiceStatus & { status: Exclude<StatusState, 'online'> },
): PrimaryIncident {
  return {
    type: 'service',
    id: service.id,
    name: service.name,
    group: service.group,
    status: service.status,
    impact: service.impact,
    reason: service.reason,
    url: service.grafanaUrl,
  };
}

function toNetworkIncident(
  network: NetworkStatus & { status: Exclude<StatusState, 'online'> },
): PrimaryIncident {
  return {
    type: 'network',
    id: 'network',
    name: 'Network',
    group: 'network',
    status: network.status,
    impact: network.impact,
    reason: network.reason,
    url: network.grafanaUrl,
  };
}

function toExternalIncident(
  activity: ExternalActivity & { status: Exclude<StatusState, 'online'> },
): PrimaryIncident {
  return {
    type: 'external',
    id: activity.id,
    name: activity.label,
    group: 'external',
    status: activity.status,
    impact: activity.impact,
    reason: activity.reason,
    url: activity.grafanaUrl,
  };
}

function compareIncidents(a: PrimaryIncident, b: PrimaryIncident): number {
  const priorityDifference = getIncidentPriority(a) - getIncidentPriority(b);
  if (priorityDifference !== 0) {
    return priorityDifference;
  }

  const groupDifference = stableCompare(a.group, b.group);
  return groupDifference !== 0 ? groupDifference : stableCompare(a.id, b.id);
}

function getIncidentPriority(incident: PrimaryIncident): number {
  if (incident.status === 'offline') {
    return incident.type === 'service' ? 0 : 1;
  }

  if (incident.status === 'warning') {
    return incident.type === 'service' ? 2 : 3;
  }

  return 4;
}

function stableCompare(a: string, b: string): number {
  return a.localeCompare(b, 'en', { sensitivity: 'base' });
}
