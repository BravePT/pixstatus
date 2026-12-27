import type { Point, WaypointRoute } from './worldTypes';

export type RouteSample = {
  point: Point;
  angle: number;
};

export type RouteMetrics = {
  length: number;
  segmentLengths: number[];
  points: Point[];
};

export function measureRoute(route: WaypointRoute): RouteMetrics {
  const points = smoothRoute(route.points);
  const segmentLengths = points.slice(1).map((point, index) =>
    distance(points[index], point),
  );

  return {
    length: segmentLengths.reduce((total, segmentLength) => total + segmentLength, 0),
    segmentLengths,
    points,
  };
}

export function getRouteLength(route: WaypointRoute): number {
  return measureRoute(route).length;
}

export function sampleRoute(
  route: WaypointRoute,
  progress: number,
  metrics = measureRoute(route),
): RouteSample {
  const points = metrics.points;

  if (points.length === 0) {
    return { point: { x: 0, y: 0 }, angle: 0 };
  }

  if (points.length === 1) {
    return { point: points[0], angle: 0 };
  }

  let remaining = normalizeProgress(progress) * metrics.length;

  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    const segmentLength = metrics.segmentLengths[index - 1] ?? 0;

    if (remaining <= segmentLength || index === points.length - 1) {
      const segmentProgress = segmentLength <= 0 ? 0 : remaining / segmentLength;
      return {
        point: {
          x: lerp(start.x, end.x, segmentProgress),
          y: lerp(start.y, end.y, segmentProgress),
        },
        angle: Math.atan2(end.y - start.y, end.x - start.x),
      };
    }

    remaining -= segmentLength;
  }

  const last = points[points.length - 1];
  const previous = points[points.length - 2];
  return {
    point: last,
    angle: Math.atan2(last.y - previous.y, last.x - previous.x),
  };
}

function normalizeProgress(progress: number): number {
  return ((progress % 1) + 1) % 1;
}

function lerp(start: number, end: number, progress: number): number {
  return start + (end - start) * progress;
}

function distance(start: Point, end: Point): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function smoothRoute(points: Point[]): Point[] {
  if (points.length < 3) {
    return points;
  }

  const closed = samePoint(points[0], points[points.length - 1]);
  const controlPoints = closed ? points.slice(0, -1) : points;
  const samples: Point[] = [];
  const segmentCount = closed ? controlPoints.length : controlPoints.length - 1;
  const stepsPerSegment = 8;

  for (let segment = 0; segment < segmentCount; segment += 1) {
    const p0 = getControlPoint(controlPoints, segment - 1, closed);
    const p1 = getControlPoint(controlPoints, segment, closed);
    const p2 = getControlPoint(controlPoints, segment + 1, closed);
    const p3 = getControlPoint(controlPoints, segment + 2, closed);

    for (let step = 0; step < stepsPerSegment; step += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, step / stepsPerSegment));
    }
  }

  samples.push(closed ? { ...samples[0] } : { ...controlPoints[controlPoints.length - 1] });
  return samples;
}

function getControlPoint(points: Point[], index: number, closed: boolean): Point {
  if (closed) {
    return points[((index % points.length) + points.length) % points.length];
  }

  return points[Math.max(0, Math.min(points.length - 1, index))];
}

function catmullRom(p0: Point, p1: Point, p2: Point, p3: Point, amount: number): Point {
  const amountSquared = amount * amount;
  const amountCubed = amountSquared * amount;

  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * amount +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * amountSquared +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * amountCubed),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * amount +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * amountSquared +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * amountCubed),
  };
}

function samePoint(first: Point, second: Point): boolean {
  return first.x === second.x && first.y === second.y;
}
