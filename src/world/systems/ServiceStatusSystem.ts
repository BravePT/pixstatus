import { Container } from 'pixi.js';
import { isCanonicalSlotId } from '../../config/configContract';
import type { ServiceStatus } from '../../domain/status';
import { ServiceEntity, type ServiceModuleTextures } from '../entities/ServiceEntity';
import { cabinetFaces } from '../scenes/cabinetFaces';
import { phase5bServiceAnchors } from '../scenes/phase5bLayout';
import type { HoverSubject } from '../worldTypes';
import type { HoverSystem } from './HoverSystem';

const anchorsBySlot = new Map(phase5bServiceAnchors.map((anchor) => [anchor.slotId, anchor]));
const accessibilityOrderBySlot = new Map(
  phase5bServiceAnchors.map((anchor, index) => [anchor.slotId, index + 10]),
);

export class ServiceStatusSystem {
  private readonly entities = new Map<string, ServiceEntity>();

  constructor(
    private readonly layer: Container,
    private readonly hoverSystem: HoverSystem,
    private moduleTextures: ServiceModuleTextures,
  ) {}

  setModuleTextures(moduleTextures: ServiceModuleTextures): void {
    if (moduleTextures.left.online === this.moduleTextures.left.online) return;
    this.moduleTextures = moduleTextures;
    for (const entity of this.entities.values()) {
      entity.setModuleTextures(moduleTextures);
    }
  }

  setServices(services: ServiceStatus[]): void {
    const placements = services.map((service) => {
      if (!isCanonicalSlotId(service.slot)) {
        throw new Error(`Validated service ${service.id} references unknown Phase 5 slot ${service.slot}.`);
      }

      const anchor = anchorsBySlot.get(service.slot);
      if (!anchor) {
        throw new Error(`Validated service ${service.id} references unknown Phase 5 slot ${service.slot}.`);
      }

      return { service, anchor };
    });
    const slotById = new Map(services.map((service) => [service.id, service.slot]));

    for (const [id, entity] of this.entities) {
      // A service that moved to another slot is drawn again in its new place.
      if (slotById.get(id) !== entity.slot) {
        entity.destroy();
        this.entities.delete(id);
      }
    }

    placements.forEach(({ service, anchor }) => {
      const existing = this.entities.get(service.id);

      if (existing) {
        existing.updateService(service);
        existing.view.tabIndex = accessibilityOrderBySlot.get(anchor.slotId) ?? 0;
        if (existing.view.parent !== this.layer) {
          this.layer.addChild(existing.view);
        }
        return;
      }

      const face = cabinetFaces[anchor.moduleId]?.[anchor.side];
      if (!face) {
        throw new Error(`Phase 5 slot ${anchor.slotId} has no cabinet module.`);
      }
      const entity = new ServiceEntity(service, anchor, face, this.moduleTextures, {
        onHover: ({ subject, global }) => {
          this.hoverSystem.show(subject, global);
        },
        onMove: (point) => {
          this.hoverSystem.move(point);
        },
        onLeave: () => {
          this.hoverSystem.hide();
        },
        onSelect: ({ subject, global }) => {
          this.hoverSystem.pin(subject, global);
        },
      });

      entity.view.tabIndex = accessibilityOrderBySlot.get(anchor.slotId) ?? 0;
      this.entities.set(service.id, entity);
      this.layer.addChild(entity.view);
    });
  }

  getSubjects(): HoverSubject[] {
    return [...this.entities.values()].map((entity) => entity.getSubject());
  }

  update(deltaSeconds: number): void {
    for (const entity of this.entities.values()) entity.update(deltaSeconds);
  }

}
