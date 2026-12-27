import type { Texture } from 'pixi.js';
import type { NetworkStatus, StatusState } from '../domain/status';

export type Point = {
  x: number;
  y: number;
};

export type WorldSize = {
  width: number;
  height: number;
};

export type WaypointRoute = {
  id: string;
  points: Point[];
};

export type TrafficRoute = WaypointRoute & {
  direction: 'inbound' | 'outbound';
  speedByTraffic: Record<NetworkStatus['trafficLevel'], number>;
};

export type HoverSubject = {
  id: string;
  name: string;
  status: StatusState;
  /** Replaces the usual word for the status. */
  statusLabel?: string;
  impact: string;
  reason: string;
  group?: string;
  cpu?: number;
  memory?: number;
  url?: string;
};

export type HoverPayload = {
  subject: HoverSubject;
  global: Point;
};

export type AssetTextures = {
  phase5BackgroundDay: Texture;
  phase5GroundDay: Texture;
  phase5StructuresDay: Texture;
  phase5StaticEntitiesDay: Texture;
  phase5StaticCleanupDay: Texture;
  phase5ServiceShellsNeutralDay: Texture;
  phase5ClosedHarborDay: Texture;
  phase5CabinetLeftOnlineDay: Texture;
  phase5CabinetLeftWarningDay: Texture;
  phase5CabinetLeftOfflineDay: Texture;
  phase5CabinetLeftUnknownDay: Texture;
  phase5CabinetRightOnlineDay: Texture;
  phase5CabinetRightWarningDay: Texture;
  phase5CabinetRightOfflineDay: Texture;
  phase5CabinetRightUnknownDay: Texture;
  phase5ForegroundDay: Texture;
  phase5BackgroundNight: Texture;
  phase5GroundNight: Texture;
  phase5StructuresNight: Texture;
  phase5StaticEntitiesNight: Texture;
  phase5StaticCleanupNight: Texture;
  phase5ServiceShellsNeutralNight: Texture;
  phase5ClosedHarborNight: Texture;
  phase5CabinetLeftOnlineNight: Texture;
  phase5CabinetLeftWarningNight: Texture;
  phase5CabinetLeftOfflineNight: Texture;
  phase5CabinetLeftUnknownNight: Texture;
  phase5CabinetRightOnlineNight: Texture;
  phase5CabinetRightWarningNight: Texture;
  phase5CabinetRightOfflineNight: Texture;
  phase5CabinetRightUnknownNight: Texture;
  phase5ForegroundNight: Texture;
  phase5VehicleAtlas: Texture;
  phase5LifeCloudShadows: Texture;
  phase5LifeGlowNight: Texture;
  phase5LifeWindowsNight: Texture;
  phase5LifeBehindDay: Texture;
  phase5LifeBehindNight: Texture;
  phase5LifeCargoDay: Texture;
  phase5LifeCargoNight: Texture;
  phase5LifeParkedDay: Texture;
  phase5LifeParkedNight: Texture;
  phase5LifeTugDay: Texture;
  phase5LifeTugNight: Texture;
  phase5LifeLoadDay: Texture;
  phase5LifeLoadNight: Texture;
  phase5LifeForkliftDay: Texture;
  phase5LifeForkliftNight: Texture;
  phase5LifeSkyDay: Texture;
  phase5LifeSkyNight: Texture;
  phase5LifeCloudsDay: Texture;
  phase5LifeCloudsNight: Texture;
  phase5LifeSkyMaskDay: Texture;
  phase5LifeSkyMaskNight: Texture;
};

export const statusColors: Record<StatusState, number> = {
  online: 0x28d979,
  warning: 0xffd24f,
  offline: 0xff5151,
  unknown: 0x7a8490,
};
