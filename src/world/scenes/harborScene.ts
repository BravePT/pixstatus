import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { SceneTheme } from '../sceneTheme';
import type { AssetTextures } from '../worldTypes';

// A parked car is painted in the static plate; this area is covered so it does
// not compete with the moving traffic.
const parkedCarFrame = new Rectangle(964, 372, 92, 84);

/** The painted plates of one theme, one container per depth layer. */
export class HarborScene {
  readonly waterView = new Container();
  readonly groundView = new Container();
  readonly staticEntityView = new Container();
  readonly buildingView = new Container();
  readonly serviceShellView = new Container();
  readonly shorelineForegroundView = new Container();
  private readonly parkedCarCover: Texture;

  constructor(textures: AssetTextures, theme: SceneTheme) {
    const pick = (day: Texture, night: Texture): Texture => (theme === 'night' ? night : day);
    addPlate(this.waterView, pick(textures.phase5BackgroundDay, textures.phase5BackgroundNight));
    addPlate(this.groundView, pick(textures.phase5GroundDay, textures.phase5GroundNight));
    addPlate(this.staticEntityView, pick(textures.phase5StaticEntitiesDay, textures.phase5StaticEntitiesNight));
    this.parkedCarCover = new Texture({
      source: pick(textures.phase5StaticCleanupDay, textures.phase5StaticCleanupNight).source,
      frame: parkedCarFrame,
    });
    addPlate(this.staticEntityView, this.parkedCarCover, parkedCarFrame.x, parkedCarFrame.y);
    addPlate(this.buildingView, pick(textures.phase5StructuresDay, textures.phase5StructuresNight));
    addPlate(this.buildingView, pick(textures.phase5ClosedHarborDay, textures.phase5ClosedHarborNight));
    // Drawn uncoloured: each service half paints its own status on top.
    addPlate(this.serviceShellView, pick(textures.phase5ServiceShellsNeutralDay, textures.phase5ServiceShellsNeutralNight));
    addPlate(this.shorelineForegroundView, pick(textures.phase5ForegroundDay, textures.phase5ForegroundNight));
  }

  destroy(): void {
    for (const view of [
      this.waterView, this.groundView, this.staticEntityView,
      this.buildingView, this.serviceShellView, this.shorelineForegroundView,
    ]) {
      view.destroy({ children: true });
    }
    this.parkedCarCover.destroy(false);
  }
}

function addPlate(container: Container, texture: Texture, x = 0, y = 0): void {
  const plate = new Sprite(texture);
  plate.position.set(x, y);
  plate.roundPixels = true;
  container.addChild(plate);
}
