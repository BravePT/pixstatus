import { Container, Graphics } from 'pixi.js';
import { statusLabels } from '../../domain/status';
import type { SceneHotspot } from '../scenes/phase5cHotspots';
import { bindHoverInteraction, type HoverHandlers } from '../interaction';
import type { HoverSubject } from '../worldTypes';
import { statusColors } from '../worldTypes';

export class SceneHotspotEntity {
  readonly view = new Container();
  private readonly indicator = new Graphics();
  private pulse = 0;

  constructor(
    private readonly hotspot: SceneHotspot,
    private subject: HoverSubject,
    handlers: HoverHandlers,
  ) {
    this.view.zIndex = hotspot.zIndex ?? Math.max(...hotspot.hitPolygon.map(({ y }) => y));
    if (hotspot.statusAnchor) {
      this.indicator.position.set(hotspot.statusAnchor.x, hotspot.statusAnchor.y);
    }
    this.view.addChild(this.indicator);
    this.updateSubject(subject);

    bindHoverInteraction(this.view, hotspot.hitPolygon, () => this.subject, handlers);
  }

  getSubject(): HoverSubject {
    return this.subject;
  }

  updateSubject(subject: HoverSubject): void {
    this.subject = subject;
    this.view.cursor = subject.url ? 'pointer' : 'default';
    this.view.accessibleTitle = `${subject.name}: ${subject.statusLabel ?? statusLabels[subject.status]}`;
    this.view.accessibleHint = `Show details for ${subject.name}`;
    this.drawIndicator();
  }

  update(deltaSeconds: number): void {
    if (this.subject.status !== 'warning' && this.subject.status !== 'offline') {
      return;
    }

    this.pulse += deltaSeconds * (this.subject.status === 'offline' ? 2.7 : 1.9);
    this.indicator.alpha = 0.7 + ((Math.sin(this.pulse) + 1) / 2) * 0.3;
  }

  destroy(): void {
    this.view.destroy({ children: true });
  }

  private drawIndicator(): void {
    this.indicator.clear();
    if (!this.hotspot.statusAnchor) {
      return;
    }

    const color = statusColors[this.subject.status];
    const isHealthy = this.subject.status === 'online';
    const radius = isHealthy ? 1.5 : 2.5;
    this.indicator.alpha = isHealthy ? 0.48 : 0.9;
    this.indicator.circle(0, 0, radius + 1).fill({ color: 0x101820, alpha: 0.9 });
    this.indicator.circle(0, 0, radius).fill({ color, alpha: isHealthy ? 0.62 : 1 });
  }
}
