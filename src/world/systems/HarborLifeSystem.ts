import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { SceneTheme } from '../sceneTheme';
import { cargoOrigin, craneLoadOrigin, tugOrigin, windowBays } from '../scenes/sceneLifeParts';
import { parkedFrame, parkedSlots } from '../scenes/parkedDeck';
import type { AssetTextures } from '../worldTypes';

type Vessel = { view: Container; hull: Sprite; lift: number; roll: number; pace: number; phase: number };
type WindowBay = { view: Sprite; dark: number; target: number };
type Puff = { view: Graphics; age: number; life: number; drift: number };
type Chimney = { x: number; y: number; host?: Vessel; tone: number; strength: number; puffs: Puff[] };

const forkliftHome = { x: 751, y: 491 };
const craneCableX = [260, 264, 269, 272];
const craneTrolleyY = 261;
const smoothstep = (value: number): number => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

/**
 * Slow background movement in the harbor. The vessels sway the same way
 * whatever their external activity reports; the only state shown here is the
 * red deck container of each service that is parked on the cargo ship.
 */
export class HarborLifeSystem {
  /** Drawn directly over the painted structures. */
  readonly view = new Container();
  readonly lightView = new Container();
  private readonly backdrop = new Sprite();
  private readonly cargo = createVessel(cargoOrigin, 0.9, 0.0032, 0.5, 0);
  private readonly tug = createVessel(tugOrigin, 1.4, 0.0085, 0.82, 1.7);
  private readonly parked = parkedSlots.map(() => new Sprite());
  private readonly cables = new Graphics();
  private readonly load = new Sprite();
  private readonly forklift = new Container();
  private readonly forkliftBody = new Sprite();
  private readonly glow = new Sprite();
  private windows: WindowBay[] = [];
  private readonly chimneys: Chimney[];
  private clock = 0;
  private nextWindow = 6;
  private theme: SceneTheme = 'day';

  constructor(private readonly random: () => number = Math.random) {
    this.view.eventMode = 'none';
    this.lightView.eventMode = 'none';
    this.view.zIndex = 1;
    this.glow.blendMode = 'add';
    this.lightView.addChild(this.glow);

    const shadow = new Graphics()
      .ellipse(23, 37, 20, 5).fill({ color: 0x07111a, alpha: 0.3 })
      .ellipse(23, 37, 16, 3.5).fill({ color: 0x07111a, alpha: 0.25 });
    this.forklift.addChild(shadow, this.forkliftBody);
    for (const box of this.parked) {
      box.position.copyFrom(this.cargo.hull.position);
      box.visible = false;
      this.cargo.view.addChild(box);
    }
    this.view.addChild(
      this.backdrop, this.cargo.view, this.tug.view, this.cables, this.load, this.forklift,
    );

    this.chimneys = [
      { x: 128, y: 474, host: this.tug, tone: 0x9aa3ab, strength: 0.3, puffs: [] },
      { x: 986, y: 262, tone: 0xe6edf2, strength: 0.2, puffs: [] },
      { x: 704, y: 172, tone: 0xe6edf2, strength: 0.17, puffs: [] },
    ];
    for (const chimney of this.chimneys) {
      for (let index = 0; index < 7; index += 1) {
        const view = new Graphics()
          .circle(0, 0, 3).fill({ color: 0xffffff, alpha: 0.5 })
          .circle(-0.6, -0.6, 2).fill({ color: 0xffffff, alpha: 0.5 });
        const life = 6;
        chimney.puffs.push({ view, age: (index / 7) * life, life, drift: this.random() });
        this.view.addChild(view);
      }
    }
  }

  setParkedCount(count: number): void {
    this.parked.forEach((box, index) => { box.visible = index < count; });
  }

  setTheme(theme: SceneTheme, textures: AssetTextures): void {
    this.theme = theme;
    const night = theme === 'night';
    this.backdrop.texture = night ? textures.phase5LifeBehindNight : textures.phase5LifeBehindDay;
    this.cargo.hull.texture = night ? textures.phase5LifeCargoNight : textures.phase5LifeCargoDay;
    const deck = night ? textures.phase5LifeParkedNight : textures.phase5LifeParkedDay;
    this.parked.forEach((box, index) => {
      if (box.texture !== Texture.EMPTY) box.texture.destroy();
      const { width, height } = parkedFrame;
      box.texture = new Texture({ source: deck.source, frame: new Rectangle(0, index * height, width, height) });
    });
    this.tug.hull.texture = night ? textures.phase5LifeTugNight : textures.phase5LifeTugDay;
    this.load.texture = night ? textures.phase5LifeLoadNight : textures.phase5LifeLoadDay;
    this.forkliftBody.texture = night ? textures.phase5LifeForkliftNight : textures.phase5LifeForkliftDay;
    this.lightView.visible = night;
    for (const { puffs, tone } of this.chimneys) {
      for (const { view } of puffs) view.tint = night ? 0x5b6880 : tone;
    }

    if (night) {
      this.glow.texture = textures.phase5LifeGlowNight;
      if (this.windows.length === 0) this.createWindows(textures.phase5LifeWindowsNight);
    }
    for (const { view } of this.windows) view.visible = night;
    this.update(0);
  }

  update(deltaSeconds: number): void {
    this.clock += deltaSeconds;
    for (const vessel of [this.cargo, this.tug]) {
      const time = this.clock * vessel.pace + vessel.phase;
      vessel.view.y = vessel.view.pivot.y + Math.sin(time) * vessel.lift;
      vessel.view.rotation = Math.sin(time * 0.73 + 0.9) * vessel.roll;
    }
    this.updateCrane();
    this.updateForklift();
    this.updateChimneys(deltaSeconds);
    if (this.theme === 'night') this.updateWindows(deltaSeconds);
  }

  // One slow lift every 50 seconds, with long rests.
  private updateCrane(): void {
    const time = this.clock % 50;
    const lift = smoothstep((time - 10) / 11) - smoothstep((time - 29) / 13);
    const y = craneLoadOrigin.y + 4 - lift * 25;
    const sway = Math.sin(this.clock * 0.9) * 0.7;
    this.load.position.set(craneLoadOrigin.x + sway, y);
    this.cables.clear();
    for (const x of craneCableX) {
      this.cables
        .moveTo(x + 0.5, craneTrolleyY)
        .lineTo(x + 0.5 + sway, y + 7)
        .stroke({ width: 1, color: this.theme === 'night' ? 0x070d1a : 0x15304e, alpha: 0.85 });
    }
  }

  // Forklifts really do drive a short way forward and back out in reverse.
  private updateForklift(): void {
    const time = (this.clock + 34) % 52;
    const travel = smoothstep((time - 8) / 7) - smoothstep((time - 26) / 9);
    const moving = (time > 8 && time < 15) || (time > 26 && time < 35);
    this.forklift.position.set(forkliftHome.x + travel * 46, forkliftHome.y + travel * 20);
    this.forkliftBody.y = moving ? Math.abs(Math.sin(this.clock * 13)) * -0.5 : 0;
  }

  private updateChimneys(deltaSeconds: number): void {
    for (const chimney of this.chimneys) {
      const lift = chimney.host ? chimney.host.view.y - chimney.host.view.pivot.y : 0;
      for (const puff of chimney.puffs) {
        puff.age += deltaSeconds;
        if (puff.age >= puff.life) {
          puff.age %= puff.life;
          puff.drift = this.random();
        }
        const t = puff.age / puff.life;
        puff.view.position.set(
          chimney.x + t * (9 + puff.drift * 9) + Math.sin(this.clock * 0.8 + puff.drift * 6) * t * 2,
          chimney.y + lift * (1 - t) - t * (20 + puff.drift * 7),
        );
        puff.view.scale.set(0.35 + t * 1.5);
        puff.view.alpha = Math.min(1, t * 6) * (1 - t) ** 1.4 * chimney.strength;
      }
    }
  }

  private createWindows(texture: Texture): void {
    this.windows = windowBays.map(([x, y, width, height]) => {
      const view = new Sprite(
        new Texture({ source: texture.source, frame: new Rectangle(x, y, width, height) }),
      );
      view.position.set(x, y);
      const dark = this.random() < 0.34 ? 1 : 0;
      this.view.addChild(view);
      return { view, dark, target: dark };
    });
  }

  private updateWindows(deltaSeconds: number): void {
    this.nextWindow -= deltaSeconds;
    if (this.nextWindow <= 0) {
      this.nextWindow = 14 + this.random() * 34;
      const bay = this.windows[Math.floor(this.random() * this.windows.length)];
      const darkBays = this.windows.filter(({ target }) => target === 1).length;
      // The building never goes fully dark, nor fully lit.
      if (bay) bay.target = darkBays > this.windows.length * 0.55 ? 0 : darkBays < 4 ? 1 : 1 - bay.target;
    }
    for (const bay of this.windows) {
      bay.dark += Math.sign(bay.target - bay.dark) * Math.min(Math.abs(bay.target - bay.dark), deltaSeconds * 2.5);
      bay.view.alpha = bay.dark;
    }
  }
}

function createVessel(
  origin: { x: number; y: number }, lift: number, roll: number, pace: number, phase: number,
): Vessel {
  const view = new Container();
  const hull = new Sprite();
  hull.position.set(origin.x, origin.y);
  view.addChild(hull);
  // Vessels rock around their waterline.
  const pivot = { x: origin.x + 100, y: origin.y + 130 };
  view.pivot.set(pivot.x, pivot.y);
  view.position.set(pivot.x, pivot.y);
  return { view, hull, lift, roll, pace, phase };
}
