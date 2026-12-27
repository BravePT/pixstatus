import type { HoverSubject, Point } from '../worldTypes';
import type { TooltipController } from '../../ui/tooltip';

export class HoverSystem {
  constructor(private readonly tooltip: TooltipController) {}

  show(subject: HoverSubject, point: Point): void {
    this.tooltip.show(subject, point);
  }

  move(point: Point): void {
    this.tooltip.move(point);
  }

  hide(): void {
    this.tooltip.hide();
  }

  pin(subject: HoverSubject, point: Point): void {
    this.tooltip.pin(subject, point);
  }

  refresh(subjects: HoverSubject[]): void {
    this.tooltip.refresh(subjects);
  }

  dismiss(): void {
    this.tooltip.dismiss();
  }
}
