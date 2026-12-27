import assert from 'node:assert/strict';
import test from 'node:test';
import { getRenderResolution, worldSize } from '../../src/world/viewport';

test('every art pixel covers a whole number of canvas pixels on common screens', () => {
  for (const [width, height, ratio] of [
    [1600, 900, 1], [1366, 768, 1], [1920, 1080, 1], [2560, 1440, 1], [3840, 2160, 1],
    [1536, 864, 1.25], [3440, 1440, 1], [800, 600, 1], [390, 844, 3],
  ]) {
    const scale = Math.min(width / worldSize.width, height / worldSize.height);
    const pixelSize = scale * getRenderResolution(width, height, ratio);
    assert.ok(Math.abs(pixelSize - Math.round(pixelSize)) < 1e-9, `${width}x${height}`);
    assert.ok(pixelSize >= 1 && pixelSize <= 3);
  }
});
