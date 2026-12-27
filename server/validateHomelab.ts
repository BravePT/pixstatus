/** The fixed places in the yard; the same list as src/config/configContract.ts. */
export const slots: readonly string[] = [
  ...['1-1', '1-2', '1-3', '2-1', '2-2', '2-3', '3-1', '3-2'].map((place) => `homelab-${place}`),
  'media-1-1', 'media-1-2',
  'nas-1-1', 'nas-1-2', 'nas-2-1', 'nas-2-2',
  'storage-1-1', 'storage-1-2',
  ...['1-1', '1-2', '1-3', '2-1', '2-2', '2-3'].map((place) => `edge-${place}`),
  'external-1-1', 'external-2-1',
];

const known = {
  file: ['refreshSeconds', 'statusText', 'timezone', 'labels', 'netdata', 'network', 'uptimeKuma', 'parked', 'boats', 'services'],
  service: ['id', 'slot', 'name', 'kind', 'host', 'container', 'machine', 'url', 'check'],
};
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(value);
const isContainer = (value: unknown): boolean => typeof value === 'string' && /^[\w.-]+$/.test(value);
const isPositive = (value: unknown): boolean => typeof value === 'number' && Number.isFinite(value) && value > 0;

function isWebAddress(value: unknown): boolean {
  try {
    return typeof value === 'string' && ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function isTimeZone(value: unknown): boolean {
  try {
    return isText(value) && Boolean(new Intl.DateTimeFormat('en-US', { timeZone: value }));
  } catch {
    return false;
  }
}

/** Every problem in plain words, so a mistake is found before the wall starts. */
export function validateHomelab(file: unknown): string[] {
  if (!isRecord(file)) return ['The file must contain one JSON object.'];
  const problems: string[] = [];
  const need = (ok: boolean, message: string): void => { if (!ok) problems.push(message); };

  for (const key of Object.keys(file)) need(known.file.includes(key), `"${key}" is not a known setting.`);
  const seconds = file.refreshSeconds;
  need(typeof seconds === 'number' && seconds >= 5 && seconds <= 60, 'refreshSeconds must be a number from 5 to 60.');
  need(file.timezone === undefined || isTimeZone(file.timezone), 'timezone must be a name such as "Europe/London".');
  need(file.statusText === undefined || isText(file.statusText), 'statusText must be text.');
  need(file.labels === undefined || (isRecord(file.labels) && Object.values(file.labels).every(isText)), 'labels must hold text.');

  const netdata = isRecord(file.netdata) ? file.netdata : {};
  const hosts = Object.keys(netdata);
  need(hosts.length > 0, 'netdata needs at least one machine.');
  for (const host of hosts) need(isWebAddress(netdata[host]), `netdata.${host} must be an http or https address.`);
  const isHost = (value: unknown): boolean => value === undefined || (typeof value === 'string' && hosts.includes(value));

  const network = isRecord(file.network) ? file.network : {};
  need(isRecord(file.network), 'network is missing.');
  need(isContainer(network.interface), 'network.interface must be an interface name, such as "eth0".');
  need(isText(network.note), 'network.note must be text.');
  need(isHost(network.host), 'network.host must be one of the machines in netdata.');
  need(isPositive(network.downloadCapacityMbps), 'network.downloadCapacityMbps must be above 0.');
  need(isPositive(network.uploadCapacityMbps), 'network.uploadCapacityMbps must be above 0.');
  const check = isRecord(network.internetCheck) ? network.internetCheck : {};
  const port = check.port;
  need(isText(check.host) && Number.isInteger(port) && Number(port) > 0 && Number(port) < 65536,
    'network.internetCheck needs a host and a port.');

  if (file.uptimeKuma !== undefined) {
    const kuma = isRecord(file.uptimeKuma) ? file.uptimeKuma : {};
    need(isWebAddress(kuma.url), 'uptimeKuma.url must be an http or https address.');
    need(typeof kuma.statusPage === 'string' && /^[\w-]+$/.test(kuma.statusPage),
      'uptimeKuma.statusPage must be the last part of the status page address.');
    need(isText(kuma.title), 'uptimeKuma.title must be text.');
  }

  const services: unknown[] = Array.isArray(file.services) ? file.services : [];
  need(services.length > 0, 'services needs at least one service.');
  need(services.length <= slots.length, `services holds ${services.length} services; the yard has ${slots.length} places.`);
  const ids = new Set<string>();
  const taken = new Set<string>();
  services.forEach((service, index) => {
    if (!isRecord(service)) return void problems.push(`Service ${index + 1} must be an object.`);
    const name = isText(service.id) ? `Service "${service.id}"` : `Service ${index + 1}`;
    for (const key of Object.keys(service)) need(known.service.includes(key), `${name}: "${key}" is not a known setting.`);
    need(isId(service.id), `${name}: id must use lowercase letters, numbers and hyphens.`);
    if (typeof service.id === 'string') {
      need(!ids.has(service.id), `${name}: this id is used twice.`);
      ids.add(service.id);
    }
    need(typeof service.slot === 'string' && slots.includes(service.slot), `${name}: slot "${String(service.slot)}" does not exist.`);
    if (typeof service.slot === 'string') {
      need(!taken.has(service.slot), `${name}: slot "${service.slot}" is already taken.`);
      taken.add(service.slot);
    }
    need(isText(service.name), `${name}: name must be text.`);
    need(service.kind === undefined || ['service', 'container', 'machine'].includes(String(service.kind)),
      `${name}: kind must be service, container or machine.`);
    need(isHost(service.host), `${name}: host must be one of the machines in netdata.`);
    need(service.container === undefined || isContainer(service.container), `${name}: container is not a valid container name.`);
    need(service.machine === undefined || typeof service.machine === 'boolean', `${name}: machine must be true or false.`);
    need(service.url === undefined || isWebAddress(service.url), `${name}: url must be an http or https address.`);
    need(service.check === undefined || (typeof service.check === 'string' && /^\/(?!\/)/.test(service.check) && service.url !== undefined),
      `${name}: check must be a path that starts with one "/", and it needs a url.`);
    need(service.container !== undefined || service.url !== undefined || service.machine === true,
      `${name}: it needs a container, a url or "machine": true, or its state can never be known.`);
  });

  const parked: unknown[] = Array.isArray(file.parked) ? file.parked : [];
  need(file.parked === undefined || Array.isArray(file.parked), 'parked must be a list.');
  need(parked.length <= 5, 'parked holds at most 5 containers.');
  parked.forEach((entry, index) => need(
    isRecord(entry) && isId(entry.id) && isText(entry.name) && isContainer(entry.container) && isHost(entry.host),
    `parked ${index + 1} needs an id, a name and a container.`,
  ));

  const boats = isRecord(file.boats) ? file.boats : {};
  need(file.boats === undefined || isRecord(file.boats), 'boats must be an object.');
  for (const boat of ['cargo', 'tug']) {
    need(boats[boat] === undefined || ids.has(String(boats[boat])), `boats.${boat} must be the id of a service.`);
  }
  need(boats.tug === undefined || boats.cargo !== undefined, 'boats.tug needs boats.cargo.');
  return problems;
}
