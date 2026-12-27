import type { SupportedGroup } from '../../config/configContract';
import type { Point } from '../worldTypes';
import { parkedSlots } from './parkedDeck';
import { cargoOrigin } from './sceneLifeParts';

export type SceneHotspotSource =
  | { kind: 'group'; group: SupportedGroup; labelKey: 'mainBuilding' | 'secondaryBuilding' }
  | { kind: 'network' }
  | { kind: 'billboard' }
  | { kind: 'parked'; index: number }
  | { kind: 'external'; vessel: 'cargo' | 'tug' };

export type SceneHotspot = {
  id: string;
  source: SceneHotspotSource;
  hitPolygon: Point[];
  statusAnchor?: Point;
  /** Stacking order; by default the lowest point of the area. */
  zIndex?: number;
};

// Interactive areas of the closed harbor: buildings are service groups, the
// highway is the network, and the vessels are external activity.
export const phase5cSceneHotspots: readonly SceneHotspot[] = [
  {
    id: 'homelab',
    source: { kind: 'group', group: 'homelab', labelKey: 'mainBuilding' },
    hitPolygon: points([[605, 165], [835, 122], [963, 195], [935, 327], [650, 355], [590, 290]]),
    statusAnchor: { x: 729, y: 299 },
  },
  {
    id: 'nas',
    source: { kind: 'group', group: 'nas', labelKey: 'secondaryBuilding' },
    hitPolygon: points([[875, 262], [1018, 246], [1070, 302], [1045, 401], [893, 404], [852, 342]]),
    statusAnchor: { x: 892, y: 318 },
  },
  {
    id: 'highway',
    source: { kind: 'network' },
    hitPolygon: points([
      [748, 720], [830, 668], [1030, 528], [1130, 463],
      [1205, 418], [1280, 390], [1280, 442], [1200, 478], [1090, 548], [980, 628], [890, 720],
    ]),
  },
  {
    id: 'cargo-ship',
    source: { kind: 'external', vessel: 'cargo' },
    hitPolygon: points([[6, 345], [30, 300], [120, 285], [140, 240], [175, 240], [195, 285], [232, 296], [205, 335], [20, 395]]),
    statusAnchor: { x: 159, y: 240 },
  },
  {
    id: 'tug',
    source: { kind: 'external', vessel: 'tug' },
    hitPolygon: points([[80, 505], [108, 482], [130, 446], [146, 446], [170, 490], [206, 535], [200, 570], [160, 572], [90, 540]]),
    statusAnchor: { x: 138, y: 451 },
  },
  {
    id: 'billboard',
    source: { kind: 'billboard' },
    hitPolygon: points([[1128, 548], [1262, 548], [1262, 612], [1128, 612]]),
  },
  // Red deck containers; after the ship so they win the hover.
  ...parkedSlots.map((slot, index): SceneHotspot => ({
    id: `parked-${index}`,
    source: { kind: 'parked', index },
    hitPolygon: slot.map(([x, y]) => ({ x: x + cargoOrigin.x, y: y + cargoOrigin.y })),
    zIndex: 1000,
  })),
];

function points(values: ReadonlyArray<readonly [number, number]>): Point[] {
  return values.map(([x, y]) => ({ x, y }));
}
