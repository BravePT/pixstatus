// Made-up data, so PixStatus can be tried without a homelab.

const scenes = ['calm', 'busy', 'warning', 'incident', 'site-down'] as const;
type Scene = (typeof scenes)[number];
const sceneSeconds = 60;

const services: [slot: string, name: string, cpu: number, memory: number][] = [
  ['homelab-1-1', 'Hypervisor', 14, 58], ['homelab-1-2', 'Container Manager', 2, 6], ['homelab-1-3', 'Dashboards', 5, 11],
  ['homelab-2-1', 'Uptime Checks', 3, 4], ['homelab-2-2', 'Automation', 7, 12], ['homelab-2-3', 'Notes', 1, 5],
  ['homelab-3-1', 'Wiki', 2, 7], ['homelab-3-2', 'Calendar', 1, 3], ['media-1-1', 'Media Server', 22, 19],
  ['media-1-2', 'Music', 3, 6], ['nas-1-1', 'File Share', 9, 21], ['nas-1-2', 'Photo Backup', 6, 14],
  ['nas-2-1', 'Snapshots', 4, 8], ['nas-2-2', 'Sync', 5, 9], ['storage-1-1', 'Database', 8, 24],
  ['storage-1-2', 'Archive', 1, 4], ['edge-1-1', 'Reverse Proxy', 4, 5], ['edge-1-2', 'DNS Filter', 2, 3],
  ['edge-1-3', 'VPN', 3, 2], ['edge-2-1', 'Certificates', 1, 2], ['edge-2-2', 'Firewall', 6, 10],
  ['edge-2-3', 'Notifications', 1, 2], ['external-1-1', 'Webhooks', 2, 3], ['external-2-1', 'Status Page', 1, 2],
];

/** Without a fixed scene, a new one plays every minute. */
export function buildDemoConfig(seconds: number, fixed?: string): Record<string, unknown> {
  const scene: Scene = scenes.find((name) => name === fixed) ?? scenes[Math.floor(seconds / sceneSeconds) % scenes.length];
  const wave = (period: number) => (Math.sin((seconds / period) * Math.PI * 2) + 1) / 2;
  const busy = scene === 'busy';
  const down = busy ? 620 + wave(90) * 160 : 18 + wave(90) * 40;
  const up = busy ? 85 + wave(70) * 40 : 3 + wave(70) * 9;
  const troubled: Partial<Record<string, 'warning' | 'offline'>> =
    scene === 'warning' ? { 'Media Server': 'warning', Snapshots: 'warning' }
      : scene === 'incident' ? { Database: 'offline', Wiki: 'warning' } : {};

  return {
    configVersion: 1,
    app: { name: 'PixStatus', statusText: 'Homelab awareness wall', timezone: 'UTC', refreshIntervalSeconds: 10, demo: true },
    theme: { mode: 'auto', scene: 'harbor' },
    labels: { mainBuilding: 'Homelab', secondaryBuilding: 'NAS', portName: 'Homelab Port', networkRoad: 'Network road', gateway: 'Network' },
    network: {
      status: 'online', downloadMbps: Math.round(down), uploadMbps: Math.round(up),
      downloadCapacityMbps: 1000, uploadCapacityMbps: 200, trafficLevel: busy ? 'busy' : 'normal',
      impact: 'The internet is reachable.', reason: busy ? 'A large backup is running.' : 'Traffic is light.',
    },
    externalActivity: [
      {
        id: 'cargo-ship', label: 'Cloud Backup', status: 'online', activityLevel: busy ? 'active' : 'calm',
        impact: busy ? 'A backup is being sent.' : 'The last backup finished.', reason: 'The backup job is answering.',
      },
      { id: 'tug', label: 'Mail Relay', status: 'online', activityLevel: 'calm', impact: 'Mail is moving.', reason: 'The relay is answering.' },
    ],
    services: services.map(([slot, name, cpu, memory], index) => {
      const status = troubled[name] ?? 'online';
      const off = status === 'offline';
      return {
        id: name.toLowerCase().replaceAll(' ', '-'), slot, name, kind: 'container', group: slot.split('-')[0], status,
        impact: { online: `${name} is working.`, warning: `${name} may be restarting.`, offline: `${name} is not available.` }[status],
        reason: status === 'online' ? 'The service is answering.' : 'The service is not answering.',
        cpu: off ? 0 : Math.round(cpu + wave(40 + index * 3) * 6), memory: off ? 0 : memory,
      };
    }),
    parked: ['Test Server', 'Old Wiki', 'Game Server'].map((name) => ({
      id: name.toLowerCase().replaceAll(' ', '-'), name, reason: 'Switched off on purpose.',
    })),
    billboard: {
      title: 'Watched sites',
      monitors: [
        scene === 'site-down' ? { name: 'My Blog', status: 'offline' } : { name: 'My Blog', status: 'online', pingMs: Math.round(60 + wave(30) * 30) },
        { name: 'Online Shop', status: 'online', pingMs: Math.round(110 + wave(45) * 40) },
        { name: 'Public API', status: 'online', pingMs: Math.round(35 + wave(25) * 15) },
      ],
    },
  };
}
