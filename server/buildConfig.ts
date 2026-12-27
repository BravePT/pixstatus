// Turns one round of readings into the JSON the wall reads. No I/O here.
// Only erasable TypeScript: Node runs these files directly in the container.

export type State = 'online' | 'warning' | 'offline' | 'unknown';

export type HomelabService = {
  id: string; slot: string; name: string; kind?: 'service' | 'container' | 'machine';
  host?: string; container?: string; machine?: boolean; url?: string; check?: string;
};

export type Homelab = {
  refreshSeconds: number;
  statusText?: string;
  timezone?: string;
  labels?: { mainBuilding?: string; secondaryBuilding?: string };
  /** One Netdata address per machine. The first machine is the default host. */
  netdata: Record<string, string>;
  network: {
    host?: string; interface: string; note: string; downloadCapacityMbps: number; uploadCapacityMbps: number;
    internetCheck: { host: string; port: number };
  };
  uptimeKuma?: { url: string; statusPage: string; title: string };
  parked?: { id: string; name: string; container: string; host?: string }[];
  /** Service ids shown by the cargo ship and by the tug. */
  boats?: { cargo?: string; tug?: string };
  services: HomelabService[];
};

type Chart = { last_updated: number; dimensions: Record<string, { value: number | null }> };
export type Metrics = Record<string, Chart>;

export type Readings = {
  /** Seconds since 1970. */
  now: number;
  metrics: Record<string, Metrics | undefined>;
  cores: Record<string, number>;
  /** By service id; missing when the service has no address to test. */
  answers: Record<string, boolean | undefined>;
  internet: boolean;
  monitors: { name: string; status: State; pingMs?: number }[] | undefined;
};

/** First failed round of each service, kept between rounds. */
export type Memory = Map<string, { since: number; rounds: number } | 'healthy'>;

const staleAfterSeconds = 45;
// Watchtower restarts containers every morning; that is not an outage.
const graceSeconds = 180;
export const maxMonitors = 3;

export const defaultHost = (homelab: Homelab): string => Object.keys(homelab.netdata)[0] ?? '';

function chart(metrics: Metrics | undefined, name: string, now: number): Record<string, number> | undefined {
  const found = metrics?.[name];
  // Not a number, missing or old: all of them count as no reading at all.
  if (!found?.dimensions || !(now - found.last_updated <= staleAfterSeconds)) return undefined;
  const values = Object.entries(found.dimensions).map(([key, reading]) => [key, Math.abs(Number(reading?.value))] as const);
  const readable = values.filter(([, value]) => Number.isFinite(value));
  return readable.length > 0 ? Object.fromEntries(readable) : undefined;
}

const sum = (values: Record<string, number>): number => Object.values(values).reduce((total, value) => total + value, 0);
const percent = (value: number): number => Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;

/** Netdata also reports the time a processor spent doing nothing. */
const busy = ({ idle, iowait, ...work }: Record<string, number>): number => sum(work);

function machineLoad(metrics: Metrics | undefined, now: number): { cpu?: number; memory?: number } {
  const cpu = chart(metrics, 'system.cpu', now);
  const ram = chart(metrics, 'system.ram', now);
  return {
    cpu: cpu && percent(busy(cpu)),
    memory: ram && percent(((ram.used ?? 0) / Math.max(1, sum(ram))) * 100),
  };
}

function observe(service: HomelabService, host: string, readings: Readings): { bad: boolean | undefined; reason: string; cpu?: number; memory?: number } {
  const { now, metrics, cores, answers } = readings;
  const answer = answers[service.id];
  if (service.machine) {
    const load = machineLoad(metrics[host], now);
    const alive = answer === true || load.cpu !== undefined;
    if (alive) return { bad: false, reason: 'The machine is answering.', ...load };
    // Silence from Netdata alone does not prove that the machine is off.
    return answer === false
      ? { bad: true, reason: 'The machine is not answering.' }
      : { bad: undefined, reason: 'Netdata is not reporting.' };
  }
  if (service.container) {
    const source = metrics[host];
    const cpu = chart(source, `cgroup_${service.container}.cpu`, now);
    const used = chart(source, `cgroup_${service.container}.mem_usage`, now);
    const ram = chart(source, 'system.ram', now);
    const load = {
      cpu: cpu && percent(sum(cpu) / (cores[host] || 1)),
      memory: used && ram && percent(((used.ram ?? 0) / Math.max(1, sum(ram))) * 100),
    };
    if (answer === false) {
      return { bad: true, reason: cpu ? 'The container is running but not answering.' : 'The service is not answering.', ...load };
    }
    if (answer) return { bad: false, reason: 'The service is answering.', ...load };
    // Without metrics from its machine, a missing container proves nothing.
    if (!source || !ram) return { bad: undefined, reason: 'Netdata is not reporting.' };
    return cpu
      ? { bad: false, reason: 'The container is running.', ...load }
      : { bad: true, reason: 'The container is not running.' };
  }
  if (answer !== undefined) return { bad: !answer, reason: answer ? 'It is answering.' : 'It is not answering.' };
  return { bad: undefined, reason: 'There is no address to test.' };
}

/** One missed round is ignored, then a warning, and offline after the grace period. */
function tolerate(key: string, bad: boolean, now: number, memory: Memory): 'online' | 'warning' | 'offline' {
  if (!bad) {
    memory.set(key, 'healthy');
    return 'online';
  }
  const before = memory.get(key);
  // Never seen healthy since the start: it is simply down.
  if (before === undefined) return 'offline';
  const failure = before === 'healthy' ? { since: now, rounds: 1 } : { ...before, rounds: before.rounds + 1 };
  memory.set(key, failure);
  if (failure.rounds === 1) return 'online';
  return now - failure.since < graceSeconds ? 'warning' : 'offline';
}

function judge(service: HomelabService, host: string, readings: Readings, memory: Memory): Record<string, unknown> {
  const { bad, reason, cpu, memory: ram } = observe(service, host, readings);
  const status: State = bad === undefined ? 'unknown' : tolerate(service.id, bad, readings.now, memory);
  const impact = {
    online: `${service.name} is working.`,
    warning: `${service.name} may be restarting.`,
    offline: `${service.name} is not available.`,
    unknown: `The state of ${service.name} is not known.`,
  }[status];
  return {
    id: service.id,
    slot: service.slot,
    name: service.name,
    kind: service.kind ?? 'container',
    group: service.slot.split('-')[0],
    status,
    impact,
    reason: status === 'online' && bad ? 'Checking again after one missed answer.' : reason,
    cpu,
    memory: ram,
    grafanaUrl: service.url ?? '',
  };
}

function buildNetwork(homelab: Homelab, readings: Readings, memory: Memory): Record<string, unknown> {
  const { network } = homelab;
  const traffic = chart(readings.metrics[network.host ?? defaultHost(homelab)], `net.${network.interface}`, readings.now);
  const downloadMbps = Math.round(((traffic?.received ?? 0) / 1000) * 100) / 100;
  const uploadMbps = Math.round(((traffic?.sent ?? 0) / 1000) * 100) / 100;
  const peak = Math.max(downloadMbps, uploadMbps);
  // The interface may also carry local copies, so heavy traffic is never an alert.
  const connection = tolerate('internet:', !readings.internet, readings.now, memory);
  const status: State = connection !== 'online' ? connection : traffic ? 'online' : 'unknown';
  return {
    status,
    downloadMbps,
    uploadMbps,
    downloadCapacityMbps: network.downloadCapacityMbps,
    uploadCapacityMbps: network.uploadCapacityMbps,
    trafficLevel: peak < 10 ? 'calm' : peak < 200 ? 'normal' : peak < 900 ? 'busy' : 'congested',
    impact: { online: 'The internet is reachable.', offline: 'The internet is not reachable.', warning: 'The internet connection may be unstable.', unknown: 'Traffic cannot be read.' }[status],
    reason: network.note,
    grafanaUrl: '',
  };
}

function buildBoats(homelab: Homelab, readings: Readings, services: Record<string, unknown>[]): Record<string, unknown>[] {
  return [homelab.boats?.cargo, homelab.boats?.tug].flatMap((id) => {
    const service = services.find((candidate) => candidate.id === id);
    if (!service) return [];
    const source = homelab.services.find((candidate) => candidate.id === id);
    const disk = chart(readings.metrics[source?.host ?? defaultHost(homelab)], `cgroup_${source?.container}.io`, readings.now);
    const writing = (disk?.write ?? 0) / 1024;
    const online = service.status === 'online';
    return [{
      id: `boat-${id}`,
      label: service.name,
      status: service.status,
      activityLevel: !online ? 'delayed' : writing > 0.1 ? 'active' : 'calm',
      impact: service.impact,
      reason: online && writing > 0.1 ? `Writing ${writing.toFixed(1)} MB/s to disk.` : service.reason,
      grafanaUrl: service.grafanaUrl,
    }];
  });
}

export function buildConfig(homelab: Homelab, readings: Readings, memory: Memory): Record<string, unknown> {
  const services = homelab.services.map((service) => judge(service, service.host ?? defaultHost(homelab), readings, memory));
  return {
    configVersion: 1,
    app: { name: 'PixStatus', statusText: homelab.statusText ?? 'Homelab awareness wall', timezone: homelab.timezone ?? 'UTC', refreshIntervalSeconds: 30 },
    theme: { mode: 'auto', scene: 'harbor' },
    labels: { mainBuilding: homelab.labels?.mainBuilding ?? 'Homelab', secondaryBuilding: homelab.labels?.secondaryBuilding ?? 'NAS', portName: 'Homelab Port', networkRoad: 'Network road', gateway: 'Network' },
    network: buildNetwork(homelab, readings, memory),
    externalActivity: buildBoats(homelab, readings, services),
    services,
    // A parked container that is started again leaves the ship by itself.
    parked: (homelab.parked ?? [])
      .filter(({ container, host }) => !chart(readings.metrics[host ?? defaultHost(homelab)], `cgroup_${container}.cpu`, readings.now))
      .map(({ id, name, host }) => ({ id, name, reason: readings.metrics[host ?? defaultHost(homelab)] ? 'Switched off on purpose.' : 'Expected to be off. Netdata is not reporting.' })),
    billboard: homelab.uptimeKuma && {
      title: homelab.uptimeKuma.title,
      url: `${homelab.uptimeKuma.url}/status/${homelab.uptimeKuma.statusPage}`,
      monitors: (readings.monitors ?? [{ name: 'Uptime Kuma', status: 'unknown' as const }]).slice(0, maxMonitors),
    },
  };
}
