import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { buildConfig, maxMonitors, type Homelab, type Memory } from './buildConfig.ts';
import { buildDemoConfig } from './demo.ts';
import { readEverything } from './readings.ts';
import { validateHomelab } from './validateHomelab.ts';

const root = resolve(process.env.PIXSTATUS_ROOT ?? 'dist');
const listPath = resolve(process.env.PIXSTATUS_HOMELAB ?? 'my-homelab/homelab.json');
const port = Number(process.env.PORT ?? 8088);
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
};

// Without a homelab file the wall runs on made-up data.
const homelab = await readFile(listPath, 'utf8').then(
  (text) => JSON.parse(text) as Homelab,
).catch(
  (error: { code?: string }) => {
    if (error.code === 'ENOENT') return undefined;
    console.error(`${listPath} could not be read: ${(error as Error).message}`);
    process.exit(1);
  },
);
if (homelab) {
  const problems = validateHomelab(homelab);
  if (problems.length > 0) {
    console.error(`${listPath} needs changes:\n${problems.map((problem) => `- ${problem}`).join('\n')}`);
    process.exit(1);
  }
}

const memory: Memory = new Map();
let current: { body: string; at: number } | undefined;
let monitorWarningShown = false;

async function collect(): Promise<void> {
  if (!homelab) return;
  try {
    const readings = await readEverything(homelab);
    if ((readings.monitors?.length ?? 0) > maxMonitors && !monitorWarningShown) {
      monitorWarningShown = true;
      console.warn(`The billboard shows ${maxMonitors} sites; the others on the status page are left out.`);
    }
    current = { body: JSON.stringify(buildConfig(homelab, readings, memory)), at: Date.now() };
  } catch (error) {
    console.error('This round of readings failed.', error);
  }
  setTimeout(collect, homelab.refreshSeconds * 1000);
}

// Old data must not look live: the wall then shows its own "stale" badge.
const isFresh = () => current !== undefined && Date.now() - current.at < 120_000;

const server = createServer(async (request, response) => {
  const send = (status: number, text: string, type = 'text/plain') => {
    response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end(text);
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') return send(405, 'Only GET is supported.');
  let path: string;
  try {
    path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  } catch {
    return send(400, 'Bad address.');
  }
  if (!homelab) {
    if (path === '/healthz') return send(200, 'ok (demo)');
    if (path === '/config/pixstatus.config.json') {
      return send(200, JSON.stringify(buildDemoConfig(Date.now() / 1000, process.env.PIXSTATUS_DEMO_SCENE)), 'application/json');
    }
  }
  if (path === '/healthz') return isFresh() ? send(200, 'ok') : send(503, 'no fresh readings');
  if (path === '/config/pixstatus.config.json') {
    return isFresh() && current ? send(200, current.body, 'application/json') : send(503, 'No fresh readings yet.');
  }
  const file = join(root, normalize(path === '/' ? '/index.html' : path));
  if (!file.startsWith(root + sep)) return send(404, 'Not found.');
  try {
    const info = await stat(file);
    if (!info.isFile()) return send(404, 'Not found.');
    const tag = `"${info.size}-${Math.floor(info.mtimeMs)}"`;
    const headers = { 'x-content-type-options': 'nosniff', etag: tag, 'cache-control': path.startsWith('/app/') ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (request.headers['if-none-match'] === tag) return response.writeHead(304, headers).end();
    response.writeHead(200, { ...headers, 'content-type': types[extname(file)] ?? 'application/octet-stream', 'content-length': info.size });
    if (request.method === 'HEAD') return response.end();
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    send(404, 'Not found.');
  }
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => process.exit(0));
server.listen(port, () => console.log(`PixStatus is listening on port ${port}${homelab ? '' : ' with demo data'}.`));
void collect();
