import { Texture } from 'pixi.js';
import { assetUrl } from '../assetUrl';
import type { SceneTheme } from './sceneTheme';
import type { AssetTextures } from './worldTypes';

const assetPaths: Record<keyof AssetTextures, string> = {
  phase5BackgroundDay: '/assets-scene-v2/day/harbor-background-day.png',
  phase5GroundDay: '/assets-scene-v2/day/harbor-ground-day.png',
  phase5StructuresDay: '/assets-scene-v2/day/harbor-structures-day.png',
  phase5StaticEntitiesDay: '/assets-scene-v2/day/harbor-static-entities-day.png',
  phase5StaticCleanupDay: '/assets-scene-v2/phase5c/day/harbor-static-cleanup-day.png',
  phase5ServiceShellsNeutralDay:
    '/assets-scene-v2/phase5c/closed-harbor/harbor-service-shells-day.png',
  phase5ClosedHarborDay: '/assets-scene-v2/phase5c/closed-harbor/harbor-closed-day.png',
  phase5CabinetLeftOnlineDay:
    '/assets-scene-v2/phase5c/cabinets/cabinet-left-online-day.png',
  phase5CabinetLeftWarningDay:
    '/assets-scene-v2/phase5c/cabinets/cabinet-left-warning-day.png',
  phase5CabinetLeftOfflineDay:
    '/assets-scene-v2/phase5c/cabinets/cabinet-left-offline-day.png',
  phase5CabinetLeftUnknownDay:
    '/assets-scene-v2/phase5c/cabinets/cabinet-left-unknown-day.png',
  phase5CabinetRightOnlineDay:
    '/assets-scene-v2/phase5c/cabinets/cabinet-right-online-day.png',
  phase5CabinetRightWarningDay:
    '/assets-scene-v2/phase5c/cabinets/cabinet-right-warning-day.png',
  phase5CabinetRightOfflineDay:
    '/assets-scene-v2/phase5c/cabinets/cabinet-right-offline-day.png',
  phase5CabinetRightUnknownDay:
    '/assets-scene-v2/phase5c/cabinets/cabinet-right-unknown-day.png',
  phase5ForegroundDay: '/assets-scene-v2/day/harbor-foreground-day.png',
  phase5BackgroundNight: '/assets-scene-v2/night/harbor-background-night.png',
  phase5GroundNight: '/assets-scene-v2/night/harbor-ground-night.png',
  phase5StructuresNight: '/assets-scene-v2/night/harbor-structures-night.png',
  phase5StaticEntitiesNight: '/assets-scene-v2/night/harbor-static-entities-night.png',
  phase5StaticCleanupNight: '/assets-scene-v2/phase5c/night/harbor-static-cleanup-night.png',
  phase5ServiceShellsNeutralNight:
    '/assets-scene-v2/phase5c/closed-harbor/harbor-service-shells-night.png',
  phase5ClosedHarborNight: '/assets-scene-v2/phase5c/closed-harbor/harbor-closed-night.png',
  phase5CabinetLeftOnlineNight:
    '/assets-scene-v2/phase5c/cabinets/cabinet-left-online-night.png',
  phase5CabinetLeftWarningNight:
    '/assets-scene-v2/phase5c/cabinets/cabinet-left-warning-night.png',
  phase5CabinetLeftOfflineNight:
    '/assets-scene-v2/phase5c/cabinets/cabinet-left-offline-night.png',
  phase5CabinetLeftUnknownNight:
    '/assets-scene-v2/phase5c/cabinets/cabinet-left-unknown-night.png',
  phase5CabinetRightOnlineNight:
    '/assets-scene-v2/phase5c/cabinets/cabinet-right-online-night.png',
  phase5CabinetRightWarningNight:
    '/assets-scene-v2/phase5c/cabinets/cabinet-right-warning-night.png',
  phase5CabinetRightOfflineNight:
    '/assets-scene-v2/phase5c/cabinets/cabinet-right-offline-night.png',
  phase5CabinetRightUnknownNight:
    '/assets-scene-v2/phase5c/cabinets/cabinet-right-unknown-night.png',
  phase5ForegroundNight: '/assets-scene-v2/night/harbor-foreground-night.png',
  phase5VehicleAtlas: '/assets-scene-v2/phase5c/life/vehicles.png',
  phase5LifeCloudShadows: '/assets-scene-v2/phase5c/life/cloud-shadows.png',
  phase5LifeGlowNight: '/assets-scene-v2/phase5c/life/glow-night.png',
  phase5LifeWindowsNight: '/assets-scene-v2/phase5c/life/windows-night.png',
  phase5LifeBehindDay: '/assets-scene-v2/phase5c/life/behind-day.png',
  phase5LifeBehindNight: '/assets-scene-v2/phase5c/life/behind-night.png',
  phase5LifeCargoDay: '/assets-scene-v2/phase5c/life/cargo-day.png',
  phase5LifeCargoNight: '/assets-scene-v2/phase5c/life/cargo-night.png',
  phase5LifeParkedDay: '/assets-scene-v2/phase5c/life/parked-day.png',
  phase5LifeParkedNight: '/assets-scene-v2/phase5c/life/parked-night.png',
  phase5LifeTugDay: '/assets-scene-v2/phase5c/life/tug-day.png',
  phase5LifeTugNight: '/assets-scene-v2/phase5c/life/tug-night.png',
  phase5LifeLoadDay: '/assets-scene-v2/phase5c/life/load-day.png',
  phase5LifeLoadNight: '/assets-scene-v2/phase5c/life/load-night.png',
  phase5LifeForkliftDay: '/assets-scene-v2/phase5c/life/forklift-day.png',
  phase5LifeForkliftNight: '/assets-scene-v2/phase5c/life/forklift-night.png',
  phase5LifeSkyDay: '/assets-scene-v2/phase5c/life/sky-day.png',
  phase5LifeSkyNight: '/assets-scene-v2/phase5c/life/sky-night.png',
  phase5LifeCloudsDay: '/assets-scene-v2/phase5c/life/clouds-day.png',
  phase5LifeCloudsNight: '/assets-scene-v2/phase5c/life/clouds-night.png',
  phase5LifeSkyMaskDay: '/assets-scene-v2/phase5c/life/sky-mask-day.png',
  phase5LifeSkyMaskNight: '/assets-scene-v2/phase5c/life/sky-mask-night.png',
};

// Moving pieces travel by fractions of a pixel; nearest sampling makes them shimmer.
const movesBySubpixels = /^phase5(Vehicle|Life(Cargo|Parked|Tug|Load|Forklift|Clouds|CloudShadows|Glow))/;

/** Loads the textures one theme needs; plates of the other theme are skipped. */
export async function loadAssetTextures(
  theme: SceneTheme,
): Promise<Partial<AssetTextures>> {
  const otherTheme = theme === 'night' ? 'Day' : 'Night';
  const activePaths = Object.entries(assetPaths).filter(
    ([key]) => !key.endsWith(otherTheme),
  );
  const entries = await Promise.all(
    activePaths.map(async ([key, src]) => {
      const texture = Texture.from(await loadImage(assetUrl(src)));
      if (key === 'phase5LifeCloudShadows') texture.source.addressMode = 'repeat';
      texture.source.scaleMode = movesBySubpixels.test(key) ? 'linear' : 'nearest';

      return [key, texture] as const;
    }),
  );

  return Object.fromEntries(entries) as Partial<AssetTextures>;
}

const decodeTimeoutMs = 4000;

async function loadImage(
  src: string,
  attemptsLeft = 2,
): Promise<ImageBitmap | HTMLImageElement> {
  try {
    const response = await fetch(src);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    // The art files carry a gamma tag that makes browsers crush the shadows;
    // use the pixel values exactly as they were painted.
    const bitmap = await Promise.race([
      createImageBitmap(blob, { colorSpaceConversion: 'none' }),
      new Promise<undefined>((resolve) => window.setTimeout(resolve, decodeTimeoutMs)),
    ]);
    // A decoder that never answers must not leave the wall empty.
    return bitmap ?? (await loadImageElement(src));
  } catch {
    if (attemptsLeft <= 0) {
      throw new Error(`Unable to load visual asset ${src}.`);
    }
    await new Promise((resolve) => window.setTimeout(resolve, 1000));
    return loadImage(src, attemptsLeft - 1);
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image), { once: true });
    image.addEventListener('error', reject, { once: true });
    image.src = src;
  });
}
