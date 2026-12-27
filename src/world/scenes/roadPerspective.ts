import { measureRoute, sampleRoute, type RouteSample } from '../pathing';
import type { WaypointRoute } from '../worldTypes';

const nearX = 740;
const farX = 1280;
const farScale = 0.62;

/** Vehicle size along the highway: 1 at the bottom of the scene, smaller far away. */
export function getRoadScale(x: number): number {
  const nearness = Math.min(1, Math.max(0, (farX - x) / (farX - nearX)));
  return farScale + (1 - farScale) * nearness ** 0.8;
}

/** Converts road units into points of the drawn road, compressing the distance. */
export class RoadPath {
  readonly length: number;
  private readonly metrics;
  private readonly roadUnits: number[] = [0];
  private readonly steps = 240;

  constructor(private readonly route: WaypointRoute) {
    this.metrics = measureRoute(route);
    const step = this.metrics.length / this.steps;
    for (let index = 1; index <= this.steps; index += 1) {
      const { point } = sampleRoute(route, (index - 0.5) / this.steps, this.metrics);
      this.roadUnits.push(this.roadUnits[index - 1] + step / getRoadScale(point.x));
    }
    this.length = this.roadUnits[this.steps];
  }

  sample(position: number): RouteSample {
    const target = Math.min(this.length, Math.max(0, position));
    let low = 0;
    let high = this.steps;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (this.roadUnits[middle] <= target) low = middle;
      else high = middle;
    }
    const fraction = (target - this.roadUnits[low]) / (this.roadUnits[high] - this.roadUnits[low]);
    // Progress 1 would wrap to the start of the route.
    const progress = Math.min(0.99999, (low + fraction) / this.steps);
    return sampleRoute(this.route, progress, this.metrics);
  }
}
