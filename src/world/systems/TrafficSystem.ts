import type { Container, Texture } from 'pixi.js';
import type { NetworkStatus } from '../../domain/status';
import { VehicleEntity } from '../entities/VehicleEntity';
import type { SceneTheme } from '../sceneTheme';
import {
  getThroughput,
  getUtilization,
  getVehicleKinds,
  isSaturated,
  resolveVehicleCount,
} from '../scenes/networkTraffic';
import {
  phase5cExternalRoadRoutes,
  type Phase5CExternalRoadRoute,
} from '../scenes/phase5cMovement';
import { RoadPath } from '../scenes/roadPerspective';
import { congestionWave, getGap, stepLane } from '../scenes/trafficFlow';
import { vehicleModels, type VehicleKind, type VehicleModel } from '../scenes/vehicleModels';

type TrafficLane = {
  route: Phase5CExternalRoadRoute;
  path: RoadPath;
  targetCount: number;
  speed: number;
  saturated: boolean;
  kinds: readonly VehicleKind[];
  /** Road units the last vehicle must have covered before the next one enters. */
  nextGap: number;
  /** Ordered from the leader to the last vehicle. */
  vehicles: VehicleEntity[];
};

// How often a kind is picked, and how fast it likes to drive.
const kindTraits: Record<VehicleKind, { weight: number; pace: number }> = {
  car: { weight: 5, pace: 1.06 },
  van: { weight: 2, pace: 0.98 },
  truck: { weight: 2, pace: 0.84 },
  bus: { weight: 0.7, pace: 0.82 },
};

export class TrafficSystem {
  private readonly lanes: TrafficLane[] = phase5cExternalRoadRoutes.map((route) => ({
    route,
    path: new RoadPath(route),
    targetCount: 0,
    speed: 0,
    saturated: false,
    kinds: ['car'],
    nextGap: 0,
    vehicles: [],
  }));
  private trafficKey = '';
  private theme: SceneTheme = 'day';
  private clock = 0;

  constructor(
    private readonly layer: Container,
    private readonly atlas: Texture,
    private readonly random: () => number = Math.random,
  ) {}

  setTheme(theme: SceneTheme): void {
    this.theme = theme;
    for (const { vehicles } of this.lanes) {
      for (const vehicle of vehicles) vehicle.setTheme(theme);
    }
  }

  setNetwork(network: NetworkStatus): void {
    const nextKey = JSON.stringify([
      network.trafficLevel, network.status, network.downloadMbps, network.uploadMbps,
      network.downloadCapacityMbps, network.uploadCapacityMbps,
    ]);
    if (nextKey === this.trafficKey) {
      return;
    }

    const isFirstUpdate = this.trafficKey === '';
    this.trafficKey = nextKey;
    const offline = network.status === 'offline';
    if (offline) {
      this.clearVehicles();
    }

    const statusSpeed = network.status === 'warning' ? 0.9 : network.status === 'unknown' ? 0.75 : 1;
    for (const lane of this.lanes) {
      const throughput = getThroughput(network, lane.route.flow);
      lane.kinds = getVehicleKinds(throughput);
      lane.targetCount = offline
        ? 0
        : resolveVehicleCount(throughput, getUtilization(network, lane.route.flow));
      lane.saturated = isSaturated(network, lane.route.flow);
      lane.speed = lane.route.speedByTraffic[network.trafficLevel] * statusSpeed;

      if (isFirstUpdate) {
        const spacing = lane.path.length / Math.max(1, lane.targetCount);
        for (let index = 0; index < lane.targetCount; index += 1) {
          const jitter = 0.5 + (this.random() - 0.5) * 0.4;
          this.addVehicle(lane, lane.path.length - (index + jitter) * spacing);
        }
      }
    }
  }

  // Vehicles on the road are never moved or recreated when throughput changes:
  // new ones enter at the offscreen start, and each one leaves at the far end.
  update(deltaSeconds: number): void {
    this.clock += deltaSeconds;
    for (const lane of this.lanes) {
      stepLane(lane.vehicles, deltaSeconds, (position) =>
        lane.saturated ? lane.speed * congestionWave(this.clock, position) : lane.speed,
      );

      while (lane.vehicles.length > 0 && lane.vehicles[0].position >= lane.path.length) {
        lane.vehicles.shift()?.destroy();
      }

      const last = lane.vehicles.at(-1);
      if (lane.vehicles.length < lane.targetCount && (!last || last.position >= lane.nextGap)) {
        this.addVehicle(lane, 0);
      }
      for (const vehicle of lane.vehicles) vehicle.refresh(this.clock, deltaSeconds);
    }
  }

  destroy(): void {
    this.clearVehicles();
  }

  getAudit() {
    const count = (flow: Phase5CExternalRoadRoute['flow']): number =>
      this.lanes
        .filter(({ route }) => route.flow === flow)
        .reduce((total, lane) => total + lane.vehicles.length, 0);
    return {
      downloadVehicles: count('download'),
      uploadVehicles: count('upload'),
      collisions: this.lanes.reduce(
        (total, { vehicles }) =>
          total +
          vehicles.filter((vehicle, index) => index > 0 && getGap(vehicles[index - 1], vehicle) < 0).length,
        0,
      ),
    };
  }

  private addVehicle(lane: TrafficLane, position: number): void {
    const model = this.pickModel(lane);
    const pace = kindTraits[model.kind].pace * (0.93 + this.random() * 0.16);
    const vehicle = new VehicleEntity(
      lane.path, model, lane.route.visualDirection, this.atlas, position, pace, this.random(),
    );
    const leader = lane.vehicles.at(-1);
    vehicle.speed = Math.min(lane.speed * pace, leader ? Math.max(leader.speed, 6) : Infinity);
    vehicle.setTheme(this.theme);
    lane.vehicles.push(vehicle);
    this.layer.addChild(vehicle.view);
    // Uneven headways look like traffic; long vehicles always get enough room.
    const spacing = lane.path.length / Math.max(1, lane.targetCount);
    const roomy = Math.max(64, spacing * (0.55 + this.random() * 0.7));
    // When traffic picks up, the missing vehicles arrive as a group.
    const missing = lane.targetCount - lane.vehicles.length;
    lane.nextGap = missing > 1 ? Math.min(roomy, 64 + this.random() * 26) : roomy;
  }

  private pickModel(lane: TrafficLane): VehicleModel {
    const previous = lane.vehicles.at(-1)?.model;
    const choices = vehicleModels.filter(
      (model) => lane.kinds.includes(model.kind) && model.id !== previous?.id,
    );
    const weightOf = ({ kind }: VehicleModel): number =>
      kindTraits[kind].weight / vehicleModels.filter((model) => model.kind === kind).length;
    let ticket = this.random() * choices.reduce((total, model) => total + weightOf(model), 0);
    return choices.find((model) => (ticket -= weightOf(model)) <= 0) ?? choices[choices.length - 1];
  }

  private clearVehicles(): void {
    for (const lane of this.lanes) {
      for (const vehicle of lane.vehicles) vehicle.destroy();
      lane.vehicles = [];
    }
  }
}
