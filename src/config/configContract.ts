export const supportedConfigVersion = 1 as const;

export const supportedGroups = [
  'homelab',
  'media',
  'nas',
  'storage',
  'edge',
  'external',
] as const;

export type SupportedGroup = (typeof supportedGroups)[number];

export const canonicalSlotsByGroup = {
  homelab: [
    'homelab-1-1',
    'homelab-1-2',
    'homelab-1-3',
    'homelab-2-1',
    'homelab-2-2',
    'homelab-2-3',
    'homelab-3-1',
    'homelab-3-2',
  ],
  media: ['media-1-1', 'media-1-2'],
  nas: ['nas-1-1', 'nas-1-2', 'nas-2-1', 'nas-2-2'],
  storage: ['storage-1-1', 'storage-1-2'],
  edge: ['edge-1-1', 'edge-1-2', 'edge-1-3', 'edge-2-1', 'edge-2-2', 'edge-2-3'],
  external: ['external-1-1', 'external-2-1'],
} as const satisfies Record<SupportedGroup, readonly string[]>;

export const canonicalSlotIds = supportedGroups.flatMap((group) => [
  ...canonicalSlotsByGroup[group],
]);

export type CanonicalSlotId = (typeof canonicalSlotIds)[number];

export const groupCapacities = Object.fromEntries(
  supportedGroups.map((group) => [group, canonicalSlotsByGroup[group].length]),
) as Record<SupportedGroup, number>;

export const totalServiceCapacity = canonicalSlotIds.length;

export const slotGroupById = new Map<CanonicalSlotId, SupportedGroup>(
  supportedGroups.flatMap((group) =>
    canonicalSlotsByGroup[group].map((slot) => [slot, group] as const),
  ),
);

export function isSupportedGroup(value: string): value is SupportedGroup {
  return supportedGroups.includes(value as SupportedGroup);
}

export function isCanonicalSlotId(value: string): value is CanonicalSlotId {
  return slotGroupById.has(value as CanonicalSlotId);
}
