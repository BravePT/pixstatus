import { Polygon, type Container, type FederatedPointerEvent } from 'pixi.js';
import type { HoverPayload, HoverSubject, Point } from './worldTypes';

export type HoverHandlers = {
  onHover(payload: HoverPayload): void;
  onMove(point: Point): void;
  onLeave(): void;
  onSelect(payload: HoverPayload): void;
};

/**
 * Makes a view hoverable, clickable and keyboard-selectable over a polygon in
 * its local space.
 */
export function bindHoverInteraction(
  view: Container,
  hitPoints: readonly Point[],
  getSubject: () => HoverSubject,
  handlers: HoverHandlers,
): void {
  const polygon = new Polygon(hitPoints.flatMap(({ x, y }) => [x, y]));
  const { x, y, width, height } = polygon.getBounds();

  view.eventMode = 'static';
  view.accessible = true;
  view.accessibleType = 'button';
  // Pixi places the keyboard button from x/y/width/height, which a bare
  // Polygon does not provide.
  view.hitArea = {
    x,
    y,
    width,
    height,
    contains: (pointX: number, pointY: number) => polygon.contains(pointX, pointY),
  } as unknown as Polygon;

  view.on('pointerover', (event) => {
    handlers.onHover({ subject: getSubject(), global: event.global });
  });
  view.on('pointermove', (event) => handlers.onMove(event.global));
  view.on('pointerout', () => handlers.onLeave());
  view.on('pointertap', (event) => {
    event.stopPropagation();
    // Events from the keyboard button carry no pointer position.
    const pointer = (event as Partial<FederatedPointerEvent>).global;
    handlers.onSelect({
      subject: getSubject(),
      global: pointer ?? view.toGlobal({ x: x + width / 2, y: y + height / 2 }),
    });
  });
}
