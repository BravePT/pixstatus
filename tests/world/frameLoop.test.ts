import assert from 'node:assert/strict';
import test from 'node:test';
import { FrameLoop } from '../../src/world/FrameLoop';

/** Runs the loop for ten seconds on a display with the given refresh rate. */
function countFrames(hertz: number, stopAfterMs = Infinity): number {
  let pending: ((time: number) => void) | undefined;
  globalThis.requestAnimationFrame = (callback) => { pending = callback; return 1; };
  globalThis.cancelAnimationFrame = () => { pending = undefined; };
  let frames = 0;
  const loop = new FrameLoop(() => { frames += 1; });
  loop.start();
  loop.start();
  for (let time = 1000 / hertz; time <= 10_000; time += 1000 / hertz) {
    if (time > stopAfterMs) loop.stop();
    const callback = pending;
    pending = undefined;
    callback?.(time);
  }
  return frames;
}

test('the scene never draws more than about 30 frames per second', () => {
  for (const hertz of [30, 60, 75, 120, 144, 240]) {
    const perSecond = countFrames(hertz) / 10;
    assert.ok(perSecond <= 31 && perSecond >= 24, `${perSecond} at ${hertz} Hz`);
  }
});

test('nothing is drawn after the loop stops', () => {
  assert.ok(countFrames(60, 1000) <= 31);
});
