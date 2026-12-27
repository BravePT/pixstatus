import Ajv2020, { type ErrorObject } from 'ajv/dist/2020.js';
import schema from '../../config/pixstatus.config.schema.json';
import type { ConfigIssue, PixStatusConfig } from '../domain/config';
import type {
  Billboard,
  ExternalActivity,
  NetworkStatus,
  ParkedContainer,
  ServiceKind,
  StatusState,
  TrafficLevel,
} from '../domain/status';
import { assignServiceSlots, type AssignableService } from './assignServiceSlots';
import { supportedConfigVersion } from './configContract';
import { configDefaults } from './defaultConfig';

const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateSchema = ajv.compile(schema);

export type ValidationResult =
  | { ok: true; config: PixStatusConfig; warnings: string[] }
  | { ok: false; issues: ConfigIssue[] };

export function parseAndValidateConfig(text: string): ValidationResult {
  let data: unknown;

  try {
    data = JSON.parse(text);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown JSON parse error.';
    return {
      ok: false,
      issues: [{ path: '/', message: `contains malformed JSON. ${detail}` }],
    };
  }

  return validateConfig(data);
}

export function validateConfig(data: unknown): ValidationResult {
  const warnings: string[] = [];
  const candidate = withLegacyVersion(data, warnings);

  if (!validateSchema(candidate)) {
    return {
      ok: false,
      issues: (validateSchema.errors ?? []).map(toConfigIssue),
    };
  }

  const root = candidate as Record<string, unknown>;
  const issues: ConfigIssue[] = [];
  const app = recordOrEmpty(root.app);
  const theme = recordOrEmpty(root.theme);
  const labels = recordOrEmpty(root.labels);
  const network = recordOrEmpty(root.network);
  const services = root.services as Record<string, unknown>[];
  const externalActivity = (root.externalActivity ?? []) as Record<string, unknown>[];
  const timezone = stringOr(app.timezone, configDefaults.app.timezone);

  validateTimeZone(timezone, issues);

  const normalizedServices: AssignableService[] = services.map((service, index) => ({
    id: service.id as string,
    name: service.name as string,
    kind: (service.kind ?? 'service') as ServiceKind,
    group: service.group as string,
    slot: service.slot as string | undefined,
    status: service.status as StatusState,
    impact: stringOr(service.impact, 'No user impact was provided.'),
    reason: stringOr(service.reason, 'No reason was provided.'),
    cpu: service.cpu as number | undefined,
    memory: service.memory as number | undefined,
    grafanaUrl: validateOptionalUrl(service.grafanaUrl, `/services/${index}/grafanaUrl`, issues),
  }));

  const assignment = assignServiceSlots(normalizedServices);
  if (!assignment.ok) {
    issues.push(...assignment.issues);
  }

  const normalizedExternalActivity: ExternalActivity[] = externalActivity.map((activity, index) => ({
    id: activity.id as string,
    label: activity.label as string,
    status: activity.status as StatusState,
    activityLevel: activity.activityLevel as ExternalActivity['activityLevel'],
    impact: stringOr(activity.impact, 'External activity is configured.'),
    reason: stringOr(activity.reason, 'No external activity reason was provided.'),
    grafanaUrl: validateOptionalUrl(
      activity.grafanaUrl,
      `/externalActivity/${index}/grafanaUrl`,
      issues,
    ),
  }));

  const normalizedNetwork: NetworkStatus = {
    status: (network.status ?? configDefaults.network.status) as StatusState,
    downloadMbps: numberOr(network.downloadMbps, configDefaults.network.downloadMbps),
    uploadMbps: numberOr(network.uploadMbps, configDefaults.network.uploadMbps),
    downloadCapacityMbps: network.downloadCapacityMbps as number | undefined,
    uploadCapacityMbps: network.uploadCapacityMbps as number | undefined,
    trafficLevel: (network.trafficLevel ?? configDefaults.network.trafficLevel) as TrafficLevel,
    impact: stringOr(network.impact, configDefaults.network.impact),
    reason: stringOr(network.reason, configDefaults.network.reason),
    grafanaUrl: validateOptionalUrl(network.grafanaUrl, '/network/grafanaUrl', issues),
  };

  const parked = ((root.parked ?? []) as Record<string, unknown>[]).map<ParkedContainer>((entry) => ({
    id: entry.id as string,
    name: entry.name as string,
    reason: stringOr(entry.reason, 'Switched off on purpose.'),
  }));

  const billboardInput = recordOrEmpty(root.billboard);
  const billboard: Billboard | undefined = root.billboard
    ? {
        title: stringOr(billboardInput.title, 'Uptime'),
        monitors: billboardInput.monitors as Billboard['monitors'],
        url: validateOptionalUrl(billboardInput.url, '/billboard/url', issues),
      }
    : undefined;

  if (issues.length > 0 || !assignment.ok) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    warnings,
    config: {
      configVersion: supportedConfigVersion,
      app: {
        name: stringOr(app.name, configDefaults.app.name),
        statusText: stringOr(app.statusText, configDefaults.app.statusText),
        timezone,
        refreshIntervalSeconds: numberOr(
          app.refreshIntervalSeconds,
          configDefaults.app.refreshIntervalSeconds,
        ),
        demo: app.demo === true,
      },
      theme: {
        mode: (theme.mode ?? configDefaults.theme.mode) as PixStatusConfig['theme']['mode'],
        scene: 'harbor',
      },
      labels: {
        mainBuilding: stringOr(labels.mainBuilding, configDefaults.labels.mainBuilding),
        secondaryBuilding: stringOr(
          labels.secondaryBuilding,
          configDefaults.labels.secondaryBuilding,
        ),
        portName: stringOr(labels.portName, configDefaults.labels.portName),
        networkRoad: stringOr(labels.networkRoad, configDefaults.labels.networkRoad),
        gateway: stringOr(labels.gateway, configDefaults.labels.gateway),
      },
      network: normalizedNetwork,
      externalActivity: normalizedExternalActivity,
      services: assignment.services,
      parked,
      billboard,
    },
  };
}

function withLegacyVersion(data: unknown, warnings: string[]): unknown {
  if (!isRecord(data) || data.configVersion !== undefined) {
    return data;
  }

  warnings.push('configVersion is missing; the configuration was treated as legacy version 1.');
  return { ...data, configVersion: supportedConfigVersion };
}

function toConfigIssue(error: ErrorObject): ConfigIssue {
  let path = error.instancePath || '/';

  if (error.keyword === 'required' && 'missingProperty' in error.params) {
    path = `${path === '/' ? '' : path}/${String(error.params.missingProperty)}`;
  }

  if (error.keyword === 'additionalProperties' && 'additionalProperty' in error.params) {
    path = `${path === '/' ? '' : path}/${String(error.params.additionalProperty)}`;
  }

  return {
    path: path || '/',
    message: error.message ?? 'is invalid.',
  };
}

function validateTimeZone(value: string, issues: ConfigIssue[]): void {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
  } catch {
    issues.push({ path: '/app/timezone', message: `${value} is not a valid IANA timezone.` });
  }
}

function validateOptionalUrl(
  value: unknown,
  path: string,
  issues: ConfigIssue[],
): string | undefined {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return undefined;
  }

  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url.toString();
    }
  } catch {
    // A concise field-level issue is added below.
  }

  issues.push({ path, message: 'must be an absolute HTTP or HTTPS URL.' });
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function recordOrEmpty(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' ? value : fallback;
}
