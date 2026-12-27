import { Application, Container, Graphics, Rectangle, Sprite } from 'pixi.js';
import type { LoadedConfig, PixStatusConfig } from '../domain/config';
import { getGroupStatus } from '../domain/derivedStatus';
import type { StatusState, TimeOfDay } from '../domain/status';
import type { TooltipController } from '../ui/tooltip';
import { loadAssetTextures } from './assets';
import { BillboardEntity } from './entities/BillboardEntity';
import { SceneHotspotEntity } from './entities/SceneHotspotEntity';
import type { ServiceModuleTextures } from './entities/ServiceEntity';
import { HarborScene } from './scenes/harborScene';
import { FrameLoop } from './FrameLoop';
import { getMonitorsStatus } from './scenes/billboardPages';
import { phase5cSceneHotspots, type SceneHotspot } from './scenes/phase5cHotspots';
import { AmbientSystem } from './systems/AmbientSystem';
import { DistantLifeSystem } from './systems/DistantLifeSystem';
import { HarborLifeSystem } from './systems/HarborLifeSystem';
import { SkySystem } from './systems/SkySystem';
import { HoverSystem } from './systems/HoverSystem';
import { ServiceStatusSystem } from './systems/ServiceStatusSystem';
import { TrafficSystem } from './systems/TrafficSystem';
import { GradeFilter } from './gradeFilter';
import { fitWorldToRenderer, getRenderResolution, worldSize } from './viewport';
import { resolveSceneTheme, type SceneTheme } from './sceneTheme';
import type { AssetTextures, HoverSubject } from './worldTypes';

export class PixStatusWorld {
  private readonly app = new Application();
  private readonly frameLoop = new FrameLoop((time) => this.app.ticker.update(time));
  private readonly world = new Container();
  /** Everything that receives the colour correction. */
  private readonly graded = new Container();
  private readonly grade = new GradeFilter();
  private readonly cloudShadowLayer = new Container();
  private readonly waterLayer = new Container();
  private readonly groundLayer = new Container();
  private readonly shorelineForegroundLayer = new Container();
  private readonly buildingLayer = new Container();
  private readonly serviceLayer = new Container();
  private readonly trafficLayer = new Container();
  private readonly shipLayer = new Container();
  private readonly statusLayer = new Container();
  private readonly interactionLayer = new Container();
  private readonly hoverSystem: HoverSystem;
  private serviceSystem?: ServiceStatusSystem;
  private trafficSystem?: TrafficSystem;
  private ambientSystem?: AmbientSystem;
  private skySystem?: SkySystem;
  private harborLife?: HarborLifeSystem;
  private distantLife?: DistantLifeSystem;
  private readonly resizeObserver = new ResizeObserver(() => this.resize());
  private billboard?: BillboardEntity;
  private themeFade?: Sprite;
  private harborScene?: HarborScene;
  private textures?: AssetTextures;
  private readonly themeLoads = new Map<SceneTheme, Promise<void>>();
  private readonly loadedThemes = new Set<SceneTheme>();
  private sceneHotspotEntities: SceneHotspotEntity[] = [];
  private config?: PixStatusConfig;
  private timeOfDay?: TimeOfDay;
  // Pixi 8.19 only starts listening for Tab after its keyboard layer has been
  // enabled once, so the first Tab has to enable it from here.
  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Tab') {
      this.app.renderer.accessibility.setAccessibilityEnabled(true);
    }
  };
  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.frameLoop.stop();
    } else {
      this.frameLoop.start();
    }
  };

  constructor(
    private readonly root: HTMLElement,
    tooltip: TooltipController,
  ) {
    this.hoverSystem = new HoverSystem(tooltip);
  }

  async init(loaded: LoadedConfig, timeOfDay: TimeOfDay): Promise<void> {
    const theme = resolveSceneTheme(timeOfDay);
    await this.loadTheme(theme);
    if (!this.textures) {
      throw new Error('No scene textures were loaded.');
    }

    await this.app.init({
      width: this.root.clientWidth,
      height: this.root.clientHeight,
      backgroundAlpha: 0,
      antialias: false,
      autoDensity: true,
      resolution: this.getResolution(),
      preference: 'webgl',
      autoStart: false,
    });

    this.root.appendChild(this.app.canvas);
    this.app.stage.addChild(this.world);
    this.app.stage.eventMode = 'static';
    this.app.stage.hitArea = this.app.screen;
    this.app.stage.on('pointertap', () => {
      this.hoverSystem.dismiss();
    });
    this.world.addChild(this.graded);
    this.graded.sortableChildren = true;
    this.graded.filters = [this.grade];
    this.graded.filterArea = new Rectangle(0, 0, worldSize.width, worldSize.height);
    this.waterLayer.zIndex = 0;
    this.groundLayer.zIndex = 5;
    this.shipLayer.zIndex = 10;
    this.shorelineForegroundLayer.zIndex = 15;
    this.buildingLayer.zIndex = 20;
    this.cloudShadowLayer.zIndex = 25;
    this.serviceLayer.zIndex = 30;
    this.trafficLayer.zIndex = 40;
    this.statusLayer.zIndex = 50;
    this.interactionLayer.zIndex = 60;
    this.waterLayer.sortableChildren = true;
    this.groundLayer.sortableChildren = true;
    this.shorelineForegroundLayer.sortableChildren = true;
    this.buildingLayer.sortableChildren = true;
    this.serviceLayer.sortableChildren = true;
    this.trafficLayer.sortableChildren = true;
    const trafficMask = new Graphics()
      .rect(0, 0, worldSize.width, worldSize.height)
      .fill(0xffffff);
    this.graded.addChild(trafficMask);
    this.trafficLayer.mask = trafficMask;
    this.shipLayer.sortableChildren = true;
    this.statusLayer.sortableChildren = true;
    this.graded.addChild(
      this.cloudShadowLayer,
      this.waterLayer,
      this.groundLayer,
      this.shipLayer,
      this.shorelineForegroundLayer,
      this.buildingLayer,
      this.serviceLayer,
      this.trafficLayer,
      this.statusLayer,
      this.interactionLayer,
    );

    this.serviceSystem = new ServiceStatusSystem(
      this.serviceLayer,
      this.hoverSystem,
      getPhase5ServiceModuleTextures(this.textures, timeOfDay),
    );
    this.trafficSystem = new TrafficSystem(this.trafficLayer, this.textures.phase5VehicleAtlas);
    this.ambientSystem = new AmbientSystem(this.shipLayer, this.statusLayer);
    // The board is drawn once per update, so its font must be there first.
    await document.fonts.load('16px "Jersey 15"').catch(() => undefined);
    this.billboard = new BillboardEntity(billboardBase);
    this.skySystem = new SkySystem(this.textures);
    this.harborLife = new HarborLifeSystem();
    // `?life=showcase` plays the rare sights every few seconds, for review.
    this.distantLife = new DistantLifeSystem(
      new URLSearchParams(window.location.search).get('life') === 'showcase',
    );
    this.cloudShadowLayer.addChild(this.skySystem.shadowView);
    this.statusLayer.addChild(this.harborLife.lightView);

    this.update(loaded.config, timeOfDay);
    fitWorldToRenderer(this.world, this.app.renderer);
    this.resizeObserver.observe(this.root);

    this.app.ticker.add((ticker) => {
      const deltaSeconds = ticker.deltaMS / 1000;
      this.serviceSystem?.update(deltaSeconds);
      this.trafficSystem?.update(deltaSeconds);
      this.billboard?.tick(deltaSeconds, prefersReducedMotion.matches);
      if (!prefersReducedMotion.matches) {
        this.ambientSystem?.update(deltaSeconds);
        this.skySystem?.update(deltaSeconds);
        this.harborLife?.update(deltaSeconds);
        this.distantLife?.update(deltaSeconds);
      }
      this.updateThemeFade(deltaSeconds);
      for (const hotspot of this.sceneHotspotEntities) {
        hotspot.update(deltaSeconds);
      }
    });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('keydown', this.handleKeyDown);
    this.handleVisibilityChange();

    // Fetch the other theme in the background so dusk and dawn switch instantly.
    this.loadTheme(theme === 'night' ? 'day' : 'night').catch((error: unknown) => {
      console.warn('[PixStatus] The other scene theme is not loaded yet.', error);
    });
  }

  update(config: PixStatusConfig, timeOfDay: TimeOfDay): void {
    if (!this.textures) {
      return;
    }

    const theme = resolveSceneTheme(timeOfDay);
    if (!this.loadedThemes.has(theme)) {
      this.loadTheme(theme).catch((error: unknown) => {
        console.error('[PixStatus] The scene theme could not be loaded; keeping the current one.', error);
      });
      // Keep the state live in the current theme; the next refresh switches it.
      timeOfDay = this.timeOfDay ?? timeOfDay;
    }

    const sceneChanged =
      this.timeOfDay !== timeOfDay ||
      this.config?.labels.mainBuilding !== config.labels.mainBuilding ||
      this.config?.labels.secondaryBuilding !== config.labels.secondaryBuilding ||
      this.config?.labels.gateway !== config.labels.gateway ||
      this.config?.labels.portName !== config.labels.portName ||
      this.config?.labels.networkRoad !== config.labels.networkRoad;
    const buildingsChanged =
      sceneChanged || getBuildingStateKey(this.config) !== getBuildingStateKey(config);

    this.config = config;
    this.timeOfDay = timeOfDay;

    if (sceneChanged) {
      this.startThemeFade();
      this.rebuildScene(timeOfDay);
      const sceneTheme = resolveSceneTheme(timeOfDay);
      this.trafficSystem?.setTheme(sceneTheme);
      this.ambientSystem?.setTheme(sceneTheme);
      this.skySystem?.setTheme(sceneTheme, this.textures);
      this.harborLife?.setTheme(sceneTheme, this.textures);
      this.distantLife?.setTheme(sceneTheme);
      this.billboard?.setTheme(sceneTheme);
      this.grade.setTheme(sceneTheme);
    }

    if (buildingsChanged) {
      this.updateSceneHotspots(config);
    }

    this.serviceSystem?.setModuleTextures(getPhase5ServiceModuleTextures(this.textures, timeOfDay));
    this.serviceSystem?.setServices(config.services);
    this.trafficSystem?.setNetwork(config.network);
    this.billboard?.update(config.network, config.billboard);
    this.harborLife?.setParkedCount(config.parked?.length ?? 0);
    if (this.serviceSystem) {
      this.hoverSystem.refresh([
        ...this.serviceSystem.getSubjects(),
        ...this.sceneHotspotEntities.map((entity) => entity.getSubject()),
      ]);
    }
  }

  private getResolution(): number {
    const { clientWidth, clientHeight } = this.root;
    return getRenderResolution(clientWidth, clientHeight, window.devicePixelRatio || 1);
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.root;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.app.renderer.resize(clientWidth, clientHeight, this.getResolution());
    fitWorldToRenderer(this.world, this.app.renderer);
  }

  private loadTheme(theme: SceneTheme): Promise<void> {
    const pending = this.themeLoads.get(theme);
    if (pending) {
      return pending;
    }

    const load = loadAssetTextures(theme).then(
      (textures) => {
        // Keep textures that are already on screen (vehicles are shared by both themes).
        this.textures = { ...textures, ...this.textures } as AssetTextures;
        this.loadedThemes.add(theme);
      },
    );
    load.catch(() => this.themeLoads.delete(theme));
    this.themeLoads.set(theme, load);
    return load;
  }

  destroy(): void {
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('keydown', this.handleKeyDown);
    this.frameLoop.stop();
    this.resizeObserver.disconnect();
    this.serviceSystem?.setServices([]);
    this.trafficSystem?.destroy();
    this.clearSceneHotspots();
    this.harborScene?.destroy();
    this.app.destroy(true, { children: true });
  }

  // Dusk and dawn dissolve: a snapshot of the old scene fades out over the new one.
  private startThemeFade(): void {
    if (!this.harborScene) return;
    this.themeFade?.destroy({ texture: true, textureSource: true });
    const texture = this.app.renderer.extract.texture({
      target: this.world,
      frame: new Rectangle(0, 0, worldSize.width, worldSize.height),
      resolution: this.world.scale.x * this.app.renderer.resolution,
    });
    this.themeFade = new Sprite(texture);
    this.themeFade.eventMode = 'none';
    this.world.addChild(this.themeFade);
  }

  private updateThemeFade(deltaSeconds: number): void {
    if (!this.themeFade) return;
    this.themeFade.alpha -= deltaSeconds / themeFadeSeconds;
    if (this.themeFade.alpha <= 0) {
      this.themeFade.destroy({ texture: true, textureSource: true });
      this.themeFade = undefined;
    }
  }

  private rebuildScene(timeOfDay: TimeOfDay): void {
    if (!this.textures) {
      return;
    }

    this.waterLayer.removeChildren();
    this.groundLayer.removeChildren();
    this.shipLayer.removeChildren();
    this.shorelineForegroundLayer.removeChildren();
    this.buildingLayer.removeChildren();
    this.serviceLayer.removeChildren();
    this.interactionLayer.removeChildren();
    this.harborScene?.destroy();
    this.harborScene = new HarborScene(this.textures, resolveSceneTheme(timeOfDay));
    this.waterLayer.addChild(this.harborScene.waterView);
    this.groundLayer.addChild(this.harborScene.groundView);
    this.shipLayer.addChild(this.harborScene.staticEntityView);
    this.shorelineForegroundLayer.addChild(this.harborScene.shorelineForegroundView);
    this.buildingLayer.addChild(this.harborScene.buildingView);
    this.serviceLayer.addChild(this.harborScene.serviceShellView);
    this.ambientSystem?.reattach();
    for (const system of [this.skySystem, this.harborLife, this.distantLife]) {
      if (system) this.buildingLayer.addChild(system.view);
    }
    if (this.billboard) this.buildingLayer.addChild(this.billboard.view);
  }

  private updateSceneHotspots(config: PixStatusConfig): void {
    if (this.sceneHotspotEntities.length > 0) {
      this.sceneHotspotEntities.forEach((entity, index) => {
        const hotspot = phase5cSceneHotspots[index];
        entity.updateSubject(getSceneHotspotSubject(config, hotspot));
        entity.view.visible = isHotspotActive(config, hotspot);
        // Rebuilding the scene detaches everything in the building layer.
        this.buildingLayer.addChild(entity.view);
      });
      return;
    }

    phase5cSceneHotspots.forEach((hotspot, index) => {
      const entity = new SceneHotspotEntity(hotspot, getSceneHotspotSubject(config, hotspot), {
        onHover: ({ subject, global }) => this.hoverSystem.show(subject, global),
        onMove: (point) => this.hoverSystem.move(point),
        onLeave: () => this.hoverSystem.hide(),
        onSelect: ({ subject, global }) => this.hoverSystem.pin(subject, global),
      });
      entity.view.tabIndex = 40 + index;
      entity.view.visible = isHotspotActive(config, hotspot);
      this.sceneHotspotEntities.push(entity);
      // Below the service layer: building areas overlap some cabinets, and the
      // service in front must win the hover.
      this.buildingLayer.addChild(entity.view);
    });
  }

  private clearSceneHotspots(): void {
    for (const entity of this.sceneHotspotEntities) {
      entity.destroy();
    }
    this.sceneHotspotEntities = [];
  }
}

const billboardBase = { x: 1194, y: 636 };
const themeFadeSeconds = 4;
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function getPhase5ServiceModuleTextures(
  textures: AssetTextures,
  timeOfDay: TimeOfDay,
): ServiceModuleTextures {
  const theme = resolveSceneTheme(timeOfDay) === 'night' ? 'Night' : 'Day';
  const side = (name: 'Left' | 'Right') => ({
    online: textures[`phase5Cabinet${name}Online${theme}`],
    warning: textures[`phase5Cabinet${name}Warning${theme}`],
    offline: textures[`phase5Cabinet${name}Offline${theme}`],
    unknown: textures[`phase5Cabinet${name}Unknown${theme}`],
  });
  return { left: side('Left'), right: side('Right') };
}

function isHotspotActive(config: PixStatusConfig, { source }: SceneHotspot): boolean {
  if (source.kind === 'parked') return source.index < (config.parked?.length ?? 0);
  if (source.kind === 'group') return config.services.some(({ group }) => group === source.group);
  if (source.kind === 'external') return config.externalActivity.length > (source.vessel === 'cargo' ? 0 : 1);
  if (source.kind === 'billboard') return (config.billboard?.monitors.length ?? 0) > 0;
  return true;
}

function getSceneHotspotSubject(config: PixStatusConfig, { source }: SceneHotspot): HoverSubject {
  switch (source.kind) {
    case 'network':
      return getBuildingSubject(config, 'edge', 'gateway');
    case 'group':
      return getBuildingSubject(config, source.group, source.labelKey);
    case 'parked': {
      const parked = config.parked?.[source.index];
      return {
        id: `parked:${parked?.id ?? source.index}`,
        name: parked?.name ?? 'Empty deck',
        status: 'offline',
        statusLabel: 'Switched off',
        impact: 'Parked on the ship. Nobody is waiting for it.',
        reason: parked?.reason ?? '',
        group: 'ship',
      };
    }
    case 'billboard': {
      const monitors = config.billboard?.monitors ?? [];
      const down = monitors.filter(({ status }) => status === 'offline').map(({ name }) => name);
      return {
        id: 'billboard',
        name: config.billboard?.title ?? 'Billboard',
        status: config.billboard ? getMonitorsStatus(config.billboard) : 'unknown',
        impact: down.length > 0 ? `${down.join(', ')} not answering.` : 'Watched sites are answering.',
        reason: monitors.map(({ name, pingMs }) => (pingMs === undefined ? name : `${name} ${Math.round(pingMs)} ms`)).join(' · '),
        url: config.billboard?.url,
      };
    }
    case 'external': {
      // The cargo ship is the first external activity; the tug covers the rest.
      const [first, ...rest] = config.externalActivity;
      const activity =
        source.vessel === 'cargo'
          ? first
          : [...rest].sort((a, b) => statusRank(b.status) - statusRank(a.status))[0];
      return {
        id: `external:${source.vessel}`,
        name: activity?.label ?? 'External activity',
        status: activity?.status ?? 'unknown',
        impact: activity?.impact ?? 'No external activity is assigned to this vessel.',
        reason: activity?.reason ?? 'Add externalActivity entries to the runtime config.',
        group: 'external',
        url: activity?.grafanaUrl,
      };
    }
  }
}

function getBuildingSubject(
  config: PixStatusConfig,
  group: string,
  labelKey: 'mainBuilding' | 'secondaryBuilding' | 'gateway',
): HoverSubject {
  if (labelKey === 'gateway') {
    return {
      id: 'network',
      name: config.labels.gateway,
      status: config.network.status,
      impact: config.network.impact,
      reason: config.network.reason,
      group: 'edge',
      url: config.network.grafanaUrl,
    };
  }

  const name =
    labelKey === 'mainBuilding' ? config.labels.mainBuilding : config.labels.secondaryBuilding;
  const scoped = config.services.filter((service) => service.group === group);
  const status = getGroupStatus(scoped);

  return {
    id: `building:${labelKey}`,
    name,
    status,
    impact: getBuildingImpact(name, status),
    reason: `${scoped.length} service${scoped.length === 1 ? '' : 's'} represented here.`,
    group,
  };
}

function getBuildingImpact(name: string, status: StatusState): string {
  switch (status) {
    case 'online':
      return `${name} is healthy.`;
    case 'warning':
      return `${name} needs attention soon.`;
    case 'offline':
      return `${name} has a critical problem.`;
    case 'unknown':
      return `${name} telemetry is incomplete.`;
  }
}

function statusRank(status: StatusState): number {
  return {
    online: 0,
    unknown: 1,
    warning: 2,
    offline: 3,
  }[status];
}

function getBuildingStateKey(config?: PixStatusConfig): string {
  if (!config) {
    return '';
  }

  return JSON.stringify({
    services: config.services.map(({ id, group, status }) => ({ id, group, status })),
    network: config.network,
    externalActivity: config.externalActivity,
    parked: config.parked,
    billboard: config.billboard,
  });
}
