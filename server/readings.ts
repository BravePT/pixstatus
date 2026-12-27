import { connect } from 'node:net';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { defaultHost, type Homelab, type Metrics, type Readings, type State } from './buildConfig.ts';

const timeoutMs = 6000;

/** Any answer below 500 counts: a login page still proves the service is up. */
function answers(address: string): Promise<boolean> {
  return new Promise((resolve) => {
    const url = new URL(address);
    const options = { method: 'GET', signal: AbortSignal.timeout(timeoutMs), agent: false as const };
    const onResponse = (response: { statusCode?: number; destroy(): void }) => {
      resolve((response.statusCode ?? 500) < 500);
      response.destroy();
    };
    // Home services use self-signed certificates; only the status is read.
    const request = url.protocol === 'https:'
      ? httpsRequest(url, { ...options, rejectUnauthorized: false }, onResponse)
      : httpRequest(url, options, onResponse);
    request.on('error', () => resolve(false));
    request.end();
  });
}

function connects(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port, timeout: timeoutMs });
    const finish = (result: boolean) => { socket.destroy(); resolve(result); };
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

async function readJson(url: string): Promise<any> {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function readMetrics(homelab: Homelab, host: string): Promise<Metrics | undefined> {
  const containers = homelab.services.filter((service) => (service.host ?? defaultHost(homelab)) === host && service.container);
  const names = containers.map(({ container }) => container);
  for (const parked of homelab.parked ?? []) {
    if ((parked.host ?? defaultHost(homelab)) === host) names.push(parked.container);
  }
  const boats = containers.filter(({ id }) => id === homelab.boats?.cargo || id === homelab.boats?.tug);
  const filter = [
    'system.cpu', 'system.ram',
    ...((homelab.network.host ?? defaultHost(homelab)) === host ? [`net.${homelab.network.interface}`] : []),
    ...boats.map(({ container }) => `cgroup_${container}.io`),
    ...names.flatMap((name) => [`cgroup_${name}.cpu`, `cgroup_${name}.mem_usage`]),
  ].join(' ');
  try {
    return await readJson(`${homelab.netdata[host]}/api/v1/allmetrics?format=json&filter=${encodeURIComponent(filter)}`);
  } catch {
    return undefined;
  }
}

const coreCounts: Record<string, number> = {};
async function readCores(homelab: Homelab, host: string): Promise<number> {
  if (!coreCounts[host]) {
    const info = await readJson(`${homelab.netdata[host]}/api/v1/info`).catch(() => undefined);
    const cores = Number(info?.cores_total);
    if (!(cores > 0)) return 1;
    coreCounts[host] = cores;
  }
  return coreCounts[host] ?? 1;
}

const kumaStates: Record<number, State> = { 0: 'offline', 1: 'online', 2: 'warning', 3: 'unknown' };
async function readMonitors({ uptimeKuma }: Homelab): Promise<Readings['monitors']> {
  if (!uptimeKuma) return undefined;
  try {
    const base = `${uptimeKuma.url}/api/status-page`;
    const [page, beats] = await Promise.all([
      readJson(`${base}/${uptimeKuma.statusPage}`),
      readJson(`${base}/heartbeat/${uptimeKuma.statusPage}`),
    ]);
    return page.publicGroupList.flatMap((group: any) => group.monitorList).map((monitor: any) => {
      const last = beats.heartbeatList?.[monitor.id]?.at(-1);
      return {
        name: String(monitor.name).trim().slice(0, 60) || 'Site',
        status: kumaStates[last?.status] ?? 'unknown',
        ...(typeof last?.ping === 'number' && last.ping >= 0 ? { pingMs: last.ping } : {}),
      };
    });
  } catch {
    return undefined;
  }
}

export async function readEverything(homelab: Homelab): Promise<Readings> {
  const tested = homelab.services.filter(({ url }) => url);
  const { host, port } = homelab.network.internetCheck;
  const hosts = Object.keys(homelab.netdata);
  const [metrics, cores, monitors, internet, results] = await Promise.all([
    Promise.all(hosts.map((name) => readMetrics(homelab, name))),
    Promise.all(hosts.map((name) => readCores(homelab, name))),
    readMonitors(homelab),
    connects(host, port),
    Promise.all(tested.map(({ url, check }) => answers(check ? new URL(check, url).toString() : (url ?? '')))),
  ]);
  return {
    now: Math.floor(Date.now() / 1000),
    metrics: Object.fromEntries(hosts.map((name, index) => [name, metrics[index]])),
    cores: Object.fromEntries(hosts.map((name, index) => [name, cores[index]])),
    answers: Object.fromEntries(tested.map(({ id }, index) => [id, results[index]])),
    internet,
    monitors,
  };
}
