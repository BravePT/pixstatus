import type { CanonicalSlotId, SupportedGroup } from '../../config/configContract';
import type { Point } from '../worldTypes';

export type Phase5BServiceHalf = {
  slotId: CanonicalSlotId;
  side: 'left' | 'right';
  indicator: Point;
  hitPolygon: Point[];
};

export type Phase5BServiceModule = {
  id: string;
  group: SupportedGroup;
  services: readonly [Phase5BServiceHalf, Phase5BServiceHalf];
};

type ModuleDefinition = {
  id: string;
  group: SupportedGroup;
  bounds: readonly [number, number, number, number];
  slots: readonly [CanonicalSlotId, CanonicalSlotId];
};

const moduleDefinitions: ModuleDefinition[] = [
  { id: 'homelab-a', group: 'homelab', bounds: [498, 293, 576, 342], slots: ['homelab-1-1', 'homelab-1-2'] },
  { id: 'homelab-b', group: 'homelab', bounds: [407, 316, 506, 365], slots: ['homelab-1-3', 'homelab-2-1'] },
  { id: 'homelab-c', group: 'homelab', bounds: [591, 309, 657, 357], slots: ['homelab-2-2', 'homelab-2-3'] },
  { id: 'media-a', group: 'media', bounds: [360, 362, 446, 417], slots: ['media-1-1', 'media-1-2'] },
  { id: 'homelab-d', group: 'homelab', bounds: [513, 351, 584, 400], slots: ['homelab-3-1', 'homelab-3-2'] },
  { id: 'nas-a', group: 'nas', bounds: [682, 341, 750, 390], slots: ['nas-1-1', 'nas-1-2'] },
  { id: 'edge-a', group: 'edge', bounds: [448, 391, 524, 442], slots: ['edge-1-1', 'edge-1-2'] },
  { id: 'edge-b', group: 'edge', bounds: [603, 385, 674, 434], slots: ['edge-1-3', 'edge-2-1'] },
  { id: 'nas-b', group: 'nas', bounds: [773, 377, 847, 426], slots: ['nas-2-1', 'nas-2-2'] },
  { id: 'edge-c', group: 'edge', bounds: [530, 424, 608, 476], slots: ['edge-2-2', 'edge-2-3'] },
  { id: 'storage-a', group: 'storage', bounds: [690, 415, 770, 468], slots: ['storage-1-1', 'storage-1-2'] },
  { id: 'external-a', group: 'external', bounds: [621, 454, 698, 505], slots: ['external-1-1', 'external-2-1'] },
];

export const phase5bServiceModules: Phase5BServiceModule[] = moduleDefinitions.map(
  ({ id, group, bounds: [left, top, right, bottom], slots }) => {
    const middle = Math.round((left + right) / 2);
    const indicatorY = Math.round(top + (bottom - top) * 0.68);

    return {
      id,
      group,
      services: [
        {
          slotId: slots[0],
          side: 'left',
          indicator: { x: Math.round((left + middle) / 2), y: indicatorY },
          hitPolygon: rectangle(left, top, middle, bottom),
        },
        {
          slotId: slots[1],
          side: 'right',
          indicator: { x: Math.round((middle + right) / 2), y: indicatorY },
          hitPolygon: rectangle(middle, top, right, bottom),
        },
      ],
    } satisfies Phase5BServiceModule;
  },
);

export const phase5bServiceAnchors = phase5bServiceModules.flatMap((module) =>
  module.services.map((service) => ({
    ...service,
    moduleId: module.id,
    group: module.group,
  })),
);

function rectangle(left: number, top: number, right: number, bottom: number): Point[] {
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
}
