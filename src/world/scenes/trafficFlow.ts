/**
 * Car-following simulation for one lane, in road units (screen pixels at the
 * near end of the road). Each driver wants an own speed but keeps a safe gap to
 * the vehicle ahead (Intelligent Driver Model), so queues form by themselves.
 */
export type LaneVehicle = {
  /** Centre of the vehicle along the road. */
  position: number;
  speed: number;
  /** Multiplied by the speed the lane allows at this position. */
  pace: number;
  length: number;
  braking: boolean;
};

const acceleration = 13;
const comfortableBraking = 20;
const standstillGap = 8;
const headwaySeconds = 0.9;

/** Advances a lane; `vehicles` must be ordered from the leader to the last one. */
export function stepLane(
  vehicles: readonly LaneVehicle[],
  deltaSeconds: number,
  laneSpeedAt: (position: number) => number,
): void {
  vehicles.forEach((vehicle, index) => {
    const leader = vehicles[index - 1];
    const desired = Math.max(1, vehicle.pace * laneSpeedAt(vehicle.position));
    let change = 1 - (vehicle.speed / desired) ** 4;

    if (leader) {
      const gap = Math.max(0.5, getGap(leader, vehicle));
      const closing = vehicle.speed - leader.speed;
      const wantedGap =
        standstillGap +
        Math.max(
          0,
          vehicle.speed * headwaySeconds +
            (vehicle.speed * closing) / (2 * Math.sqrt(acceleration * comfortableBraking)),
        );
      change -= (wantedGap / gap) ** 2;
    }

    const rate = Math.max(-60, Math.min(acceleration, acceleration * change));
    vehicle.speed = Math.max(0, vehicle.speed + rate * deltaSeconds);
    // Two thresholds keep the brake lights from flickering.
    vehicle.braking = vehicle.braking ? rate < -0.6 || vehicle.speed < 2 : rate < -2.5;
    let next = vehicle.position + vehicle.speed * deltaSeconds;
    if (leader) {
      next = Math.min(next, Math.max(vehicle.position, leader.position - bumperDistance(leader, vehicle) - 2));
    }
    vehicle.position = next;
  });
}

export function getGap(leader: LaneVehicle, follower: LaneVehicle): number {
  return leader.position - follower.position - bumperDistance(leader, follower);
}

/** Stop-and-go waves that roll backwards through a saturated lane. */
export function congestionWave(clock: number, position: number): number {
  return 0.52 + 0.46 * Math.sin(clock * 0.42 + position * 0.013);
}

function bumperDistance(first: LaneVehicle, second: LaneVehicle): number {
  return (first.length + second.length) / 2;
}
