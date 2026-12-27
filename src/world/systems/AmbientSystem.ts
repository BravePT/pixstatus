import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { SceneTheme } from '../sceneTheme';
import { openWaterGlints, reflectionGlints } from '../scenes/waterGlints';
import { worldSize } from '../viewport';

type Glint = { view: Sprite; phase: number; speed: number; strength: number };
type Beacon = { view: Graphics; phase: number };
type Gull = { view: Container; wings: [Graphics, Graphics]; x: number; y: number; speed: number; phase: number };

// Red lights painted in the night art: mast, crane and the distant skyline.
const beaconPoints = [[766, 86], [306, 176], [1035, 86], [1084, 87]] as const;

/** Decorative motion only; nothing here carries status. */
export class AmbientSystem {
  private readonly glintLayer = new Container();
  private readonly nightLayer = new Container();
  private readonly dayLayer = new Container();
  private readonly glints: Glint[];
  private readonly beacons: Beacon[];
  private readonly gulls: Gull[];
  private clock = 0;
  private theme: SceneTheme = 'day';

  constructor(
    private readonly waterLayer: Container,
    skyLayer: Container,
  ) {
    this.glints = [
      ...reflectionGlints.map((point, index) => this.createGlint(point, index, 0.8)),
      ...openWaterGlints.map((point, index) => this.createGlint(point, index + 100, 0.5)),
    ];
    this.beacons = beaconPoints.map(([x, y], index) => {
      const view = new Graphics()
        .circle(0, 0, 7).fill({ color: 0xff3b30, alpha: 0.16 })
        .circle(0, 0, 3.5).fill({ color: 0xff5b4a, alpha: 0.4 })
        .circle(0, 0, 1.4).fill(0xffb0a0);
      view.position.set(x, y);
      view.scale.set(index < 2 ? 1 : 0.55);
      view.blendMode = 'add';
      this.nightLayer.addChild(view);
      return { view, phase: index * 0.9 };
    });
    this.gulls = [0, 1, 2].map((index) => this.createGull(index));
    for (const layer of [this.glintLayer, this.nightLayer, this.dayLayer]) layer.eventMode = 'none';
    this.glintLayer.zIndex = 5;
    waterLayer.addChild(this.glintLayer);
    skyLayer.addChild(this.nightLayer, this.dayLayer);
  }

  /** The water layer is emptied whenever the scene is rebuilt. */
  reattach(): void {
    this.waterLayer.addChild(this.glintLayer);
  }

  setTheme(theme: SceneTheme): void {
    this.theme = theme;
    this.nightLayer.visible = theme === 'night';
    this.dayLayer.visible = theme === 'day';
    for (const { view } of this.glints) view.tint = theme === 'night' ? 0xb9d2ff : 0xffffff;
  }

  update(deltaSeconds: number): void {
    this.clock += deltaSeconds;
    const themeStrength = this.theme === 'night' ? 0.6 : 1;
    for (const glint of this.glints) {
      const wave = Math.sin(this.clock * glint.speed + glint.phase);
      glint.view.alpha = wave > 0 ? wave ** 4 * glint.strength * themeStrength : 0;
    }

    if (this.theme === 'night') {
      for (const { view, phase } of this.beacons) {
        view.alpha = Math.max(0.12, Math.sin(this.clock * 1.6 + phase) ** 3);
      }
      return;
    }

    for (const gull of this.gulls) {
      gull.x += gull.speed * deltaSeconds;
      if (gull.x > worldSize.width + 20) gull.x = -160;
      // Mostly gliding, with a few wing beats now and then.
      const beating = Math.sin(this.clock * 0.7 + gull.phase) > 0.35;
      const raised = beating && Math.sin(this.clock * 11 + gull.phase) > 0;
      gull.wings[0].visible = !raised;
      gull.wings[1].visible = raised;
      gull.view.visible = gull.x > 6 && gull.x < worldSize.width - 6;
      gull.view.position.set(gull.x, gull.y + Math.sin(this.clock * 0.5 + gull.phase) * 7);
    }
  }

  private createGlint([x, y]: readonly [number, number], index: number, strength: number): Glint {
    const view = new Sprite(Texture.WHITE);
    // Glints shrink towards the horizon with the rest of the water.
    const near = y > 330;
    view.setSize(near ? 3 : 2, 1);
    view.position.set(x, y);
    view.alpha = 0;
    this.glintLayer.addChild(view);
    return { view, phase: (index * 2.399) % (Math.PI * 2), speed: 0.7 + ((index * 37) % 11) / 12, strength };
  }

  private createGull(index: number): Gull {
    const view = new Container();
    const color = { color: 0xf4f8fb, alpha: 0.95 };
    const shade = { color: 0x8797a5, alpha: 0.9 };
    const glide = new Graphics()
      .rect(-4, -1, 3, 1).fill(color).rect(1, -1, 3, 1).fill(color)
      .rect(-1, 0, 3, 1).fill(color).rect(-5, 0, 1, 1).fill(shade).rect(4, 0, 1, 1).fill(shade);
    const beat = new Graphics()
      .rect(-4, -3, 1, 1).fill(shade).rect(3, -3, 1, 1).fill(shade)
      .rect(-3, -2, 1, 1).fill(color).rect(2, -2, 1, 1).fill(color)
      .rect(-2, -1, 1, 1).fill(color).rect(1, -1, 1, 1).fill(color).rect(-1, 0, 3, 1).fill(color);
    view.addChild(glide, beat);
    this.dayLayer.addChild(view);
    return {
      view, wings: [glide, beat], x: 330 + index * 34, y: 118 + (index % 2) * 13 + index * 4,
      speed: 9 + index * 0.6, phase: index * 1.7,
    };
  }
}
