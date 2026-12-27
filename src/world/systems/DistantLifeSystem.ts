import { Container, Graphics } from 'pixi.js';
import type { SceneTheme } from '../sceneTheme';

type Event = {
  view: Container;
  theme: SceneTheme | 'any';
  /** Seconds between appearances: shortest and longest. */
  every: readonly [number, number];
  duration: number;
  wait: number;
  age: number;
  begin(): void;
  play(progress: number, clock: number): void;
};

const lighthouse = { x: 214, y: 131 };
const sailLane = { left: -14, right: 196, y: 187 };

/** A sailboat, a lighthouse and a few rare sights for whoever happens to look. */
export class DistantLifeSystem {
  readonly view = new Container();
  private readonly sailboat = new Container();
  private readonly beam = new Graphics();
  private readonly flash = new Graphics();
  private readonly events: Event[];
  private clock = 0;
  private theme: SceneTheme = 'day';

  constructor(showcase = false, private readonly random: () => number = Math.random) {
    this.view.eventMode = 'none';
    this.view.zIndex = 3;
    this.view.addChild(this.createLighthouse(), this.beam, this.flash, this.createSailboat());
    this.beam.position.set(lighthouse.x, lighthouse.y - 11);
    this.beam.blendMode = 'add';
    this.flash.position.copyFrom(this.beam.position);
    this.flash.blendMode = 'add';
    this.flash
      .circle(0, 0, 7).fill({ color: 0xfff0c0, alpha: 0.14 })
      .circle(0, 0, 3.5).fill({ color: 0xfff0c0, alpha: 0.3 })
      .circle(0, 0, 1.3).fill(0xfffbe8);

    this.events = [this.createShootingStar(), this.createPlane(), this.createDolphin()];
    for (const event of this.events) {
      event.view.visible = false;
      this.view.addChild(event.view);
      if (showcase) event.every = [9, 14];
      event.wait = this.pickWait(event) * (showcase ? 0.4 : 0.6);
    }
  }

  setTheme(theme: SceneTheme): void {
    this.theme = theme;
    const night = theme === 'night';
    this.beam.visible = night;
    this.flash.visible = night;
    this.sailboat.tint = night ? 0x76839f : 0xffffff;
    this.update(0);
  }

  update(deltaSeconds: number): void {
    this.clock += deltaSeconds;
    this.updateSailboat();
    if (this.theme === 'night') this.updateLighthouse();
    for (const event of this.events) this.updateEvent(event, deltaSeconds);
  }

  private updateEvent(event: Event, deltaSeconds: number): void {
    if (event.age >= 0) {
      event.age += deltaSeconds;
      const progress = event.age / event.duration;
      if (progress < 1) {
        event.play(progress, this.clock);
        return;
      }
      event.age = -1;
      event.view.visible = false;
      event.wait = this.pickWait(event);
      return;
    }
    event.wait -= deltaSeconds;
    if (event.wait <= 0 && (event.theme === 'any' || event.theme === this.theme)) {
      event.age = 0;
      event.begin();
      event.play(0, this.clock);
      event.view.visible = true;
    }
  }

  private pickWait({ every: [shortest, longest] }: Event): number {
    return shortest + this.random() * (longest - shortest);
  }

  // Tacks back and forth across the open water, out of the crane's way.
  private updateSailboat(): void {
    const width = sailLane.right - sailLane.left;
    const travelled = (this.clock * 1.5 + 60) % (width * 2);
    const outbound = travelled < width;
    this.sailboat.position.set(
      outbound ? sailLane.left + travelled : sailLane.right - (travelled - width),
      sailLane.y + Math.sin(this.clock * 0.9) * 0.5,
    );
    this.sailboat.scale.x = outbound ? 1 : -1;
    this.sailboat.rotation = Math.sin(this.clock * 0.7) * 0.05;
  }

  private updateLighthouse(): void {
    const angle = this.clock * 0.55;
    this.beam.clear();
    for (const side of [0, Math.PI]) {
      const x = Math.cos(angle + side);
      const depth = Math.sin(angle + side);
      const reach = 24 + Math.abs(x) * 70;
      // Short slices that fade out, so the beam has no visible end.
      const slices = 12;
      for (let slice = 0; slice < slices; slice += 1) {
        const from = slice / slices;
        const to = (slice + 1) / slices;
        const edge = (part: number, sideways: number): [number, number] => [
          x * reach * part,
          depth * 12 * part + sideways * (0.6 + 3.4 * part),
        ];
        this.beam
          .poly([...edge(from, -1), ...edge(to, -1), ...edge(to, 1), ...edge(from, 1)])
          .fill({ color: 0xffefc0, alpha: 0.2 * (1 - from) ** 1.8 });
      }
    }
    // Brightest when the lamp sweeps past the viewer.
    this.flash.alpha = 0.35 + 0.65 * Math.abs(Math.sin(angle)) ** 24;
  }

  private createLighthouse(): Graphics {
    const { x, y } = lighthouse;
    return new Graphics()
      .rect(x - 2, y - 9, 4, 9).fill(0xe3e6e6)
      .rect(x + 1, y - 9, 1, 9).fill(0xa9b4ba)
      .rect(x - 2, y - 5, 4, 2).fill(0x3f6076)
      .rect(x - 2.5, y - 10, 5, 1).fill(0x46525b)
      .rect(x - 1, y - 12, 2, 2).fill(0xf6e6ae)
      .rect(x - 1.5, y - 13, 3, 1).fill(0x46525b);
  }

  private createSailboat(): Container {
    this.sailboat.addChild(
      new Graphics()
        .rect(-4, 1.5, 9, 1).fill({ color: 0x0b3a63, alpha: 0.45 })
        .rect(-4, 0, 8, 1.5).fill(0x5d4636)
        .rect(-3, -0.5, 7, 0.7).fill(0xd9cbb0)
        .rect(0, -11, 0.7, 11).fill(0x59636b)
        .poly([1, -11, 1, -1.2, 5.4, -1.2]).fill(0xf5f3ea)
        .poly([-0.5, -9.5, -0.5, -1.2, -3.4, -1.2]).fill(0xd8dcdc),
    );
    return this.sailboat;
  }

  private createShootingStar(): Event {
    const view = new Container();
    const trail = new Graphics();
    for (let index = 0; index < 16; index += 1) {
      trail.rect(-index * 2, -index * 0.75, 2, 1).fill({ color: 0xdfeaff, alpha: (1 - index / 16) ** 1.7 });
    }
    view.addChild(trail);
    let start = { x: 0, y: 0 };
    return {
      view, theme: 'night', every: [1500, 3600], duration: 1.1, wait: 0, age: -1,
      begin: () => {
        start = { x: 260 + this.random() * 640, y: 8 + this.random() * 22 };
      },
      play: (progress) => {
        view.position.set(start.x + progress * 120, start.y + progress * 45);
        view.alpha = Math.sin(progress * Math.PI);
      },
    };
  }

  private createPlane(): Event {
    const view = new Container();
    const body = new Graphics()
      .rect(-4, 0, 8, 1).fill(0xe8edf0).rect(-1, 1, 3, 1).fill(0xaab6bf).rect(-4, -1.5, 1, 1.5).fill(0xaab6bf);
    const contrail = new Graphics();
    for (let index = 0; index < 22; index += 1) {
      contrail.rect(-7 - index * 3, 0, 3, 1).fill({ color: 0xffffff, alpha: 0.42 * (1 - index / 22) });
    }
    const strobe = new Graphics()
      .circle(0, 0.5, 3).fill({ color: 0xffffff, alpha: 0.25 }).circle(0, 0.5, 1).fill(0xffffff);
    view.addChild(contrail, body, strobe);
    return {
      view, theme: 'any', every: [900, 2100], duration: 75, wait: 0, age: -1,
      begin: () => undefined,
      play: (progress, clock) => {
        const night = this.theme === 'night';
        view.position.set(-20 + progress * 1390, 34 - progress * 16);
        contrail.alpha = night ? 0.12 : 1;
        body.alpha = night ? 0.25 : 1;
        strobe.visible = night && clock % 1.3 < 0.13;
      },
    };
  }

  private createDolphin(): Event {
    const view = new Container();
    const body = new Graphics()
      .poly([-7, 1, -4, -2, 1, -3, 5, -1.5, 8, 0.6, 4, 1.4, -2, 1.6]).fill(0x4d6a80)
      .poly([-3, 1.4, 4, 1.2, 6, 0.8, 2, 0.2]).fill(0xb9cbd6)
      .poly([-0.5, -2.8, -2.2, -5, 1.6, -2.9]).fill(0x3c566a)
      .poly([-6.5, 0.8, -10, -1.4, -8.8, 1.4, -10, 3.2]).fill(0x3c566a);
    const splash = new Graphics();
    for (const [x, y] of [[-5, -2], [-2, -4], [1, -3], [4, -4], [6, -1], [-7, 0], [0, 0], [3, 0]]) {
      splash.rect(x, y, 1.5, 1).fill({ color: 0xeaf6ff, alpha: 0.9 });
    }
    view.addChild(splash, body);
    return {
      view, theme: 'day', every: [1200, 2700], duration: 5.4, wait: 0, age: -1,
      begin: () => {
        view.position.set(34 + this.random() * 60, 430 + this.random() * 8);
      },
      play: (progress) => {
        // Three leaps, moving on between them.
        const leap = (progress * 3) % 1;
        const inAir = Math.min(1, leap / 0.42);
        const x = Math.floor(progress * 3) * 30 + inAir * 24;
        body.position.set(x, -Math.sin(inAir * Math.PI) * 13 + 3);
        body.rotation = -0.85 + inAir * 1.7;
        body.visible = leap < 0.42;
        const landed = leap > 0.36;
        splash.position.set(landed ? x : x - inAir * 24, 3 - (landed ? leap - 0.36 : leap) * 6);
        splash.alpha = landed ? Math.max(0, 1 - (leap - 0.36) * 3) : Math.max(0, 1 - leap * 6);
      },
    };
  }
}
