// Just under 1000 / 30, so the 33.3 ms frame of a 60 Hz display is accepted.
const minFrameMs = 32;

/**
 * Drives rendering at up to 30 FPS on an even rhythm. Pixi's own `maxFPS`
 * alternates between short and long frames when the display rate is not a
 * multiple of the cap (28/35 ms at 144 Hz), which shows as uneven motion.
 */
export class FrameLoop {
  private request?: number;
  private lastFrame = 0;

  constructor(private readonly onFrame: (time: number) => void) {}

  start(): void {
    this.request ??= requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (this.request !== undefined) {
      cancelAnimationFrame(this.request);
      this.request = undefined;
    }
  }

  private readonly tick = (time: number): void => {
    this.request = requestAnimationFrame(this.tick);
    if (time - this.lastFrame >= minFrameMs) {
      this.lastFrame = time;
      this.onFrame(time);
    }
  };
}
