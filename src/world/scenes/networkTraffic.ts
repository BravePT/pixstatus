import type { NetworkStatus } from '../../domain/status';
import type { VehicleKind } from './vehicleModels';

export const maxVehiclesPerDirection = 8;
/** Used when the configuration does not state the line speed. */
export const defaultCapacityMbps = 1000;
const saturatedAt = 0.9;

export type TrafficFlow = 'download' | 'upload';

export function getThroughput(network: NetworkStatus, flow: TrafficFlow): number {
  return flow === 'download' ? network.downloadMbps : network.uploadMbps;
}

/** Share of the line in use, 0 to 1. */
export function getUtilization(network: NetworkStatus, flow: TrafficFlow): number {
  const capacity =
    (flow === 'download' ? network.downloadCapacityMbps : network.uploadCapacityMbps) ??
    defaultCapacityMbps;
  return Math.min(1, getThroughput(network, flow) / capacity);
}

export function isSaturated(network: NetworkStatus, flow: TrafficFlow): boolean {
  return getUtilization(network, flow) >= saturatedAt;
}

/**
 * Calm by design: one vehicle per tenfold step in throughput, plus a few more
 * as the line fills up. 5 Mbps is one car; a full gigabit line is seven.
 */
export function resolveVehicleCount(mbps: number, utilization: number): number {
  if (mbps <= 0) return 0;
  const magnitude = mbps < 10 ? 1 : mbps < 100 ? 2 : mbps < 1000 ? 3 : 4;
  const load = utilization >= saturatedAt ? 4 : utilization >= 0.75 ? 2 : utilization >= 0.5 ? 1 : 0;
  return Math.min(maxVehiclesPerDirection, magnitude + load);
}

/** Heavier traffic brings heavier vehicles: cars, then vans, then trucks and buses. */
export function getVehicleKinds(mbps: number): readonly VehicleKind[] {
  if (mbps < 10) return ['car'];
  if (mbps < 100) return ['car', 'van'];
  return ['car', 'van', 'truck', 'bus'];
}

/** Lit segments of the roadside billboard; any traffic lights at least one. */
export function getSignSegments(mbps: number, utilization: number, segments: number): number {
  return mbps <= 0 ? 0 : Math.max(1, Math.round(utilization * segments));
}
