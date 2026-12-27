import { Container, Sprite, TilingSprite, type Texture } from 'pixi.js';
import type { SceneTheme } from '../sceneTheme';
import { worldSize } from '../viewport';
import type { AssetTextures } from '../worldTypes';

const cloudHeight = 120;
const shadowTop = 150;

/** Clean sky with its painted clouds drifting on their own, and their shadows. */
export class SkySystem {
  /** Sits above the painted structures; its mask keeps mountains and towers in front. */
  readonly view = new Container();
  readonly shadowView = new Container();
  private readonly sky = new Sprite();
  private readonly clouds: TilingSprite;
  private readonly cloudMask = new Sprite();
  private readonly shadows: TilingSprite;
  private drift = 0;

  constructor(textures: AssetTextures) {
    this.clouds = new TilingSprite({ width: worldSize.width, height: cloudHeight });
    this.view.addChild(this.sky, this.clouds, this.cloudMask);
    this.clouds.mask = this.cloudMask;
    this.view.eventMode = 'none';
    this.view.zIndex = 2;

    this.shadows = new TilingSprite({
      texture: textures.phase5LifeCloudShadows,
      width: worldSize.width,
      height: worldSize.height - shadowTop,
    });
    this.shadows.tileScale.set(1.7);
    this.shadows.y = shadowTop;
    this.shadowView.addChild(this.shadows);
    this.shadowView.eventMode = 'none';
  }

  setTheme(theme: SceneTheme, textures: AssetTextures): void {
    const night = theme === 'night';
    const pick = (day: Texture, dark: Texture): Texture => (night ? dark : day);
    this.sky.texture = pick(textures.phase5LifeSkyDay, textures.phase5LifeSkyNight);
    this.clouds.texture = pick(textures.phase5LifeCloudsDay, textures.phase5LifeCloudsNight);
    this.cloudMask.texture = pick(textures.phase5LifeSkyMaskDay, textures.phase5LifeSkyMaskNight);
    this.shadows.alpha = night ? 0 : 0.2;
    this.shadows.visible = !night;
  }

  update(deltaSeconds: number): void {
    this.drift += deltaSeconds;
    this.clouds.tilePosition.x = (this.drift * 1.3) % worldSize.width;
    this.shadows.tilePosition.set(this.drift * 5, this.drift * 1.4);
  }
}
