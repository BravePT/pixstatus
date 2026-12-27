import type { Point, TrafficRoute } from '../worldTypes';
import { measureRoute, sampleRoute } from '../pathing';
import { worldSize } from '../viewport';

export type MovementBounds = {
  halfWidth: number;
  halfHeight: number;
};

export type Phase5CExternalRoadRoute = TrafficRoute & {
  flow: 'download' | 'upload';
  lane: 'harbor-side' | 'outer';
  visualDirection: 'northeast' | 'southwest';
  safeArea: Point[];
  bounds: MovementBounds;
};

// Painted lines of the highway art, measured at matching x positions. Lanes are
// derived from them because the road narrows towards the horizon.
const roadX = [1340, 1280, 1230, 1180, 1130, 1080, 1030, 980, 930, 880, 830, 780, 740];
const harborEdgeY = [375, 394, 411, 436, 467, 499, 532, 567, 602, 637, 672, 704, 730];
const centerLineY = [388, 413, 434, 462, 494, 527, 561, 599, 638, 676, 717, 757, 790];
const outerEdgeY = [410, 436, 462, 495, 532, 572, 610, 647, 686, 726, 767, 808, 841];
// Sprites are anchored near their wheels, slightly below their visual middle.
const wheelOffset = 4;

// The exterior road uses normal right-hand traffic. Northeast-bound ingress
// therefore occupies the outer/down-right lane, while southwest-bound egress
// occupies the harbor-side/up-left lane.
const egressCenterline = laneBetween(harborEdgeY, centerLineY);
const ingressCenterline = laneBetween(centerLineY, outerEdgeY).reverse();

export const phase5cRightHandLaneByDirection = {
  northeast: 'outer',
  southwest: 'harbor-side',
} as const satisfies Record<Phase5CExternalRoadRoute['visualDirection'], Phase5CExternalRoadRoute['lane']>;

export const phase5cExternalRoadMask = [
  ...roadX.map((x, index) => ({ x: x - 24, y: harborEdgeY[index] - 40 })),
  ...roadX.map((x, index) => ({ x: x + 24, y: outerEdgeY[index] + 40 })).reverse(),
];

export const phase5cExternalRoadLaneMasks = {
  'harbor-side': lanePolygon(egressCenterline, -30, -34, 30, 34),
  outer: lanePolygon(ingressCenterline, -30, -34, 30, 34),
} as const;

export const phase5cExternalRoadRoutes: Phase5CExternalRoadRoute[] = [
  createTrafficRoute(
    'phase5-download-ingress',
    'inbound',
    'download',
    'outer',
    'northeast',
    ingressCenterline,
    phase5cExternalRoadLaneMasks.outer,
  ),
  createTrafficRoute(
    'phase5-upload-egress',
    'outbound',
    'upload',
    'harbor-side',
    'southwest',
    egressCenterline,
    phase5cExternalRoadLaneMasks['harbor-side'],
  ),
];

export function validatePhase5CMovement(): string[] {
  const errors: string[] = [];
  phase5cExternalRoadRoutes.forEach((route) => {
    errors.push(...validateRouteBounds(route, route.safeArea, route.bounds));
    errors.push(...validateRouteBounds(route, phase5cExternalRoadMask, route.bounds));
    if (!routeStartsAndEndsOffscreen(route, route.bounds)) {
      errors.push(`${route.id} must start and end fully offscreen.`);
    }
    if (route.lane !== phase5cRightHandLaneByDirection[route.visualDirection]) {
      errors.push(`${route.id} uses ${route.lane}, not the right-hand lane for ${route.visualDirection} travel.`);
    }
    for (let index = 1; index < route.points.length; index += 1) {
      const previous = route.points[index - 1];
      const current = route.points[index];
      const reversesSouthwest = route.visualDirection === 'southwest' &&
        (current.x > previous.x || current.y < previous.y);
      const reversesNortheast = route.visualDirection === 'northeast' &&
        (current.x < previous.x || current.y > previous.y);
      if (reversesSouthwest || reversesNortheast) {
        errors.push(`${route.id} reverses its ${route.visualDirection} direction between points ${index - 1} and ${index}.`);
        break;
      }
    }
  });

  return errors;
}

export function boundsInsidePolygon(
  center: Point,
  bounds: MovementBounds,
  polygon: readonly Point[],
): boolean {
  return [
    { x: center.x - bounds.halfWidth, y: center.y - bounds.halfHeight },
    { x: center.x + bounds.halfWidth, y: center.y - bounds.halfHeight },
    { x: center.x + bounds.halfWidth, y: center.y + bounds.halfHeight },
    { x: center.x - bounds.halfWidth, y: center.y + bounds.halfHeight },
  ].every((point) => pointInPolygon(point, polygon));
}

export function isFullyInsideWorld(center: Point, bounds: MovementBounds): boolean {
  return center.x - bounds.halfWidth >= 0 &&
    center.x + bounds.halfWidth <= worldSize.width &&
    center.y - bounds.halfHeight >= 0 &&
    center.y + bounds.halfHeight <= worldSize.height;
}

export function overlapsWorld(center: Point, bounds: MovementBounds): boolean {
  return center.x + bounds.halfWidth > 0 &&
    center.x - bounds.halfWidth < worldSize.width &&
    center.y + bounds.halfHeight > 0 &&
    center.y - bounds.halfHeight < worldSize.height;
}

export function pointInPolygon(point: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const currentPoint = polygon[index];
    const previousPoint = polygon[previous];
    const intersects = ((currentPoint.y > point.y) !== (previousPoint.y > point.y)) &&
      point.x < ((previousPoint.x - currentPoint.x) * (point.y - currentPoint.y)) /
        (previousPoint.y - currentPoint.y) + currentPoint.x;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

function validateRouteBounds(
  route: TrafficRoute,
  polygon: readonly Point[],
  bounds: MovementBounds,
): string[] {
  const errors: string[] = [];
  const metrics = measureRoute(route);
  for (let index = 0; index <= 600; index += 1) {
    const progress = index / 600;
    const point = sampleRoute(route, progress, metrics).point;
    if (isFullyInsideWorld(point, bounds) && !boundsInsidePolygon(point, bounds, polygon)) {
      errors.push(`${route.id} leaves its validated surface at ${progress.toFixed(3)} (${point.x.toFixed(1)}, ${point.y.toFixed(1)}).`);
      break;
    }
  }
  return errors;
}

function routeStartsAndEndsOffscreen(
  route: TrafficRoute,
  bounds: MovementBounds,
): boolean {
  const first = route.points[0];
  const last = route.points[route.points.length - 1];
  return !isFullyInsideWorld(first, bounds) && !isFullyInsideWorld(last, bounds);
}

function createTrafficRoute(
  id: string,
  direction: TrafficRoute['direction'],
  flow: Phase5CExternalRoadRoute['flow'],
  lane: Phase5CExternalRoadRoute['lane'],
  visualDirection: Phase5CExternalRoadRoute['visualDirection'],
  routePoints: Point[],
  safeArea: Point[],
): Phase5CExternalRoadRoute {
  return {
    id,
    direction,
    flow,
    lane,
    visualDirection,
    points: routePoints,
    safeArea,
    bounds: { halfWidth: 22, halfHeight: 17 },
    speedByTraffic: { calm: 36, normal: 40, busy: 38, congested: 27 },
  };
}

function laneBetween(firstEdge: readonly number[], secondEdge: readonly number[]): Point[] {
  return roadX.map((x, index) => ({
    x,
    y: (firstEdge[index] + secondEdge[index]) / 2 + wheelOffset,
  }));
}

function lanePolygon(
  centerline: Point[],
  firstX: number,
  firstY: number,
  secondX: number,
  secondY: number,
): Point[] {
  return [
    ...offsetPoints(centerline, firstX, firstY),
    ...offsetPoints(centerline, secondX, secondY).reverse(),
  ];
}

function offsetPoints(source: Point[], x: number, y: number): Point[] {
  return source.map((point) => ({ x: point.x + x, y: point.y + y }));
}
