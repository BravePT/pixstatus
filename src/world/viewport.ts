import type { Container, Renderer } from 'pixi.js';
import type { WorldSize } from './worldTypes';

export const worldSize: WorldSize = {
  width: 1280,
  height: 720,
};

const maxPixelSize = 3;

/**
 * Renders the world at a whole number of canvas pixels per art pixel, so every
 * art pixel has the same size; the browser then scales the canvas smoothly to
 * the screen. Drawing straight at 1.25x made some pixels twice as wide as others.
 */
export function getRenderResolution(width: number, height: number, devicePixelRatio: number): number {
  const scale = Math.min(width / worldSize.width, height / worldSize.height);
  if (!(scale > 0)) return 1;
  const pixelSize = Math.min(maxPixelSize, Math.max(1, Math.ceil(scale * devicePixelRatio - 0.02)));
  return pixelSize / scale;
}

export function fitWorldToRenderer(world: Container, renderer: Renderer): void {
  const { width: screenWidth, height: screenHeight } = renderer.screen;
  const scale = Math.min(screenWidth / worldSize.width, screenHeight / worldSize.height);

  world.scale.set(scale);
  world.position.set(
    Math.round((screenWidth - worldSize.width * scale) / 2),
    Math.round((screenHeight - worldSize.height * scale) / 2),
  );
}
