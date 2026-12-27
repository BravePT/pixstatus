import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { statusLabels, type ServiceStatus } from '../../domain/status';
import type { Phase5BServiceHalf } from '../scenes/phase5bLayout';
import { cabinetLayerOrigin, type CabinetFace } from '../scenes/cabinetFaces';
import { bindHoverInteraction, type HoverHandlers } from '../interaction';
import type { HoverSubject } from '../worldTypes';

type StatusTextures = Record<ServiceStatus['status'], Texture>;

// Full status paint layers for every cabinet, one set per cabinet side.
export type ServiceModuleTextures = { left: StatusTextures; right: StatusTextures };

export class ServiceEntity {
  readonly id: string;
  readonly slot: string;
  readonly view = new Container();
  private readonly moduleSprite: Sprite;
  private readonly alertGlow: Sprite;
  private pulse = 0;
  private moduleTextures: ServiceModuleTextures;
  private readonly side: 'left' | 'right';
  private readonly paintFrame: Rectangle;
  private paintCache = new Map<Texture, Texture>();
  private service: ServiceStatus;

  constructor(
    service: ServiceStatus,
    anchor: Phase5BServiceHalf,
    face: CabinetFace,
    moduleTextures: ServiceModuleTextures,
    handlers: HoverHandlers,
  ) {
    this.id = service.id;
    this.slot = service.slot;
    this.service = service;
    this.view.tabIndex = 0;
    const hitPolygon = face.hit.map(([x, y]) => ({ x, y }));
    this.view.zIndex = Math.max(...hitPolygon.map(({ y }) => y));
    this.moduleTextures = moduleTextures;
    this.side = anchor.side;
    const [left, top, right, bottom] = face.paint;
    this.paintFrame = new Rectangle(
      left - cabinetLayerOrigin.x,
      top - cabinetLayerOrigin.y,
      right - left,
      bottom - top,
    );
    this.moduleSprite = new Sprite(this.paintFor(service.status));
    this.moduleSprite.position.set(left, top);
    this.moduleSprite.roundPixels = true;
    this.alertGlow = new Sprite(this.moduleSprite.texture);
    this.alertGlow.position.copyFrom(this.moduleSprite.position);
    this.alertGlow.roundPixels = true;
    this.alertGlow.blendMode = 'add';
    this.view.addChild(this.moduleSprite, this.alertGlow);
    this.updateService(service);

    bindHoverInteraction(this.view, hitPolygon, () => this.getSubject(), handlers);
  }

  getSubject(): HoverSubject {
    return toHoverSubject(this.service);
  }

  updateService(service: ServiceStatus): void {
    this.service = service;
    this.view.cursor = service.grafanaUrl ? 'pointer' : 'default';
    this.view.accessibleTitle = `${service.name}: ${statusLabels[service.status]}`;
    this.view.accessibleHint = `Show details for ${service.name}`;
    this.updateModuleTexture();
  }

  /** Problems breathe slowly so they can be spotted across the room. */
  update(deltaSeconds: number): void {
    const { status } = this.service;
    if (status !== 'warning' && status !== 'offline') return;
    const offline = status === 'offline';
    this.pulse += deltaSeconds * (offline ? 2.6 : 1.5);
    const wave = (Math.sin(this.pulse) + 1) / 2;
    this.alertGlow.alpha = offline ? wave * 0.5 : wave * 0.22;
  }

  setModuleTextures(moduleTextures: ServiceModuleTextures): void {
    this.moduleTextures = moduleTextures;
    this.updateModuleTexture();
  }

  destroy(): void {
    this.view.destroy({ children: true });
    for (const texture of this.paintCache.values()) texture.destroy(false);
    this.paintCache.clear();
  }

  private updateModuleTexture(): void {
    const { status } = this.service;
    this.moduleSprite.texture = this.paintFor(status);
    this.alertGlow.texture = this.moduleSprite.texture;
    this.alertGlow.visible = status === 'warning' || status === 'offline';
  }

  private paintFor(status: ServiceStatus['status']): Texture {
    const layer = this.moduleTextures[this.side][status];
    let paint = this.paintCache.get(layer);
    if (!paint) {
      paint = new Texture({ source: layer.source, frame: this.paintFrame });
      this.paintCache.set(layer, paint);
    }
    return paint;
  }
}

function toHoverSubject(service: ServiceStatus): HoverSubject {
  return {
    id: `service:${service.id}`,
    name: service.name,
    status: service.status,
    impact: service.impact,
    reason: service.reason,
    group: service.group,
    cpu: service.cpu,
    memory: service.memory,
    url: service.grafanaUrl,
  };
}
