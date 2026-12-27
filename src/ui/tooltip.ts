import { statusLabels } from '../domain/status';
import type { HoverSubject, Point } from '../world/worldTypes';

export type TooltipController = {
  show(subject: HoverSubject, point: Point): void;
  move(point: Point): void;
  hide(): void;
  pin(subject: HoverSubject, point: Point): void;
  /** Replaces the open subject with its latest state after a config refresh. */
  refresh(subjects: HoverSubject[]): void;
  dismiss(): void;
  setContext(lastSuccessAt: Date | undefined, timeZone: string): void;
};

export function createTooltip(element: HTMLElement): TooltipController {
  let pinned = false;
  let currentSubject: HoverSubject | undefined;
  let currentPoint: Point | undefined;
  let lastSuccessAt: Date | undefined;
  let timeZone = 'UTC';
  let renderedHtml = '';

  const rerender = (): void => {
    if (element.hidden || !currentSubject || !currentPoint) {
      return;
    }

    const html = renderTooltip(currentSubject, pinned, lastSuccessAt, timeZone);
    if (html === renderedHtml) {
      return;
    }

    const focusedSelector = ['[data-tooltip-close]', '.tooltip-link'].find((selector) =>
      element.querySelector(selector)?.contains(document.activeElement),
    );
    setHtml(html);
    if (focusedSelector) {
      element.querySelector<HTMLElement>(focusedSelector)?.focus();
    }
    if (pinned) {
      placePinnedCard(element, currentPoint);
    } else {
      placeTooltip(element, currentPoint);
    }
  };

  const setHtml = (html: string): void => {
    renderedHtml = html;
    element.innerHTML = html;
  };

  const controller: TooltipController = {
    show(subject, point) {
      if (pinned) {
        return;
      }

      currentSubject = subject;
      currentPoint = { x: point.x, y: point.y };
      element.hidden = false;
      element.classList.remove('pinned');
      element.setAttribute('role', 'tooltip');
      setHtml(renderTooltip(subject, false, lastSuccessAt, timeZone));
      placeTooltip(element, point);
    },
    move(point) {
      if (pinned) {
        return;
      }

      currentPoint = { x: point.x, y: point.y };
      placeTooltip(element, point);
    },
    hide() {
      if (pinned) {
        return;
      }

      element.hidden = true;
      currentSubject = undefined;
      currentPoint = undefined;
    },
    pin(subject, point) {
      pinned = true;
      currentSubject = subject;
      currentPoint = { x: point.x, y: point.y };
      element.hidden = false;
      element.classList.add('pinned');
      element.setAttribute('role', 'dialog');
      element.setAttribute('aria-label', `${subject.name} details`);
      setHtml(renderTooltip(subject, true, lastSuccessAt, timeZone));
      placePinnedCard(element, point);
    },
    refresh(subjects) {
      if (!currentSubject) {
        return;
      }

      const { id } = currentSubject;
      const latest = subjects.find((subject) => subject.id === id);
      if (!latest) {
        controller.dismiss();
        return;
      }

      currentSubject = latest;
      rerender();
    },
    dismiss() {
      pinned = false;
      currentSubject = undefined;
      currentPoint = undefined;
      element.hidden = true;
      element.classList.remove('pinned');
      element.removeAttribute('aria-label');
      element.setAttribute('role', 'tooltip');
    },
    setContext(nextLastSuccessAt, nextTimeZone) {
      lastSuccessAt = nextLastSuccessAt;
      timeZone = nextTimeZone;

      rerender();
    },
  };

  element.addEventListener('click', (event) => {
    if ((event.target as Element).closest('[data-tooltip-close]')) {
      controller.dismiss();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      controller.dismiss();
    }
  });

  return controller;
}

function renderTooltip(
  subject: HoverSubject,
  pinned: boolean,
  lastSuccessAt: Date | undefined,
  timeZone: string,
): string {
  const metrics = [
    typeof subject.cpu === 'number' ? `<dt>CPU</dt><dd>${subject.cpu}%</dd>` : '',
    typeof subject.memory === 'number' ? `<dt>Memory</dt><dd>${subject.memory}%</dd>` : '',
    subject.group ? `<dt>Group</dt><dd>${escapeHtml(formatGroup(subject.group))}</dd>` : '',
    `<dt>Updated</dt><dd>${escapeHtml(formatLastUpdate(lastSuccessAt, timeZone))}</dd>`,
  ].join('');

  const grafanaLink = subject.url
    ? `<a class="tooltip-link" href="${escapeAttribute(subject.url)}" target="_blank" rel="noopener noreferrer">Open details</a>`
    : '';

  return `
    <div class="tooltip-header">
      <strong>${escapeHtml(subject.name)}</strong>
      <div class="tooltip-header-actions">
        <span class="tooltip-status status-${subject.status}">${escapeHtml(subject.statusLabel ?? statusLabels[subject.status])}</span>
        ${pinned ? '<button class="tooltip-close" type="button" data-tooltip-close aria-label="Close details">×</button>' : ''}
      </div>
    </div>
    <p class="tooltip-impact">${escapeHtml(subject.impact)}</p>
    <p class="tooltip-reason">${escapeHtml(subject.reason)}</p>
    <dl>${metrics}</dl>
    ${grafanaLink}
  `;
}

function placePinnedCard(element: HTMLElement, point: Point): void {
  const margin = 18;
  const gap = 28;
  const width = element.offsetWidth || 300;
  const height = element.offsetHeight || 210;
  const safeBottom = window.innerHeight - 78;
  const candidates = [
    { x: point.x + gap, y: point.y - height / 2 },
    { x: point.x - width - gap, y: point.y - height / 2 },
    { x: point.x - width / 2, y: point.y + gap },
    { x: point.x - width / 2, y: point.y - height - gap },
    { x: margin, y: window.innerHeight * 0.22 },
    { x: window.innerWidth - width - margin, y: window.innerHeight * 0.2 },
  ];
  const protectedZones = [
    normalizedRect(0.43, 0.13, 0.76, 0.53),
    normalizedRect(0.69, 0.24, 0.86, 0.56),
    { x: point.x - 52, y: point.y - 42, width: 104, height: 84 },
  ];
  const selected = [...candidates].sort((first, second) =>
    placementScore(first) - placementScore(second),
  )[0] ?? candidates[0];
  const x = Math.min(window.innerWidth - width - margin, Math.max(margin, selected.x));
  const y = Math.min(safeBottom - height, Math.max(margin, selected.y));

  element.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;

  function placementScore(candidate: { x: number; y: number }): number {
    const rect = { ...candidate, width, height };
    const outside =
      Math.max(0, margin - rect.x) +
      Math.max(0, margin - rect.y) +
      Math.max(0, rect.x + width - (window.innerWidth - margin)) +
      Math.max(0, rect.y + height - safeBottom);
    const overlap = protectedZones.reduce((total, zone) => total + overlapArea(rect, zone), 0);
    const distance = Math.hypot(rect.x + width / 2 - point.x, rect.y + height / 2 - point.y);
    return outside * 100_000 + overlap * 100 + distance;
  }
}

function normalizedRect(left: number, top: number, right: number, bottom: number) {
  return {
    x: window.innerWidth * left,
    y: window.innerHeight * top,
    width: window.innerWidth * (right - left),
    height: window.innerHeight * (bottom - top),
  };
}

function overlapArea(
  first: { x: number; y: number; width: number; height: number },
  second: { x: number; y: number; width: number; height: number },
): number {
  const width = Math.max(0, Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x));
  const height = Math.max(0, Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y));
  return width * height;
}

function formatLastUpdate(value: Date | undefined, timeZone: string): string {
  if (!value) {
    return 'No runtime update';
  }

  return value.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });
}

function formatGroup(value: string): string {
  return value
    .split(/[-_\s]+/)
    .map((part) => (part.toLowerCase() === 'nas' ? 'NAS' : `${part.charAt(0).toUpperCase()}${part.slice(1)}`))
    .join(' ');
}

function placeTooltip(element: HTMLElement, point: Point): void {
  const margin = 14;
  const width = element.offsetWidth || 280;
  const height = element.offsetHeight || 160;
  const x = Math.min(window.innerWidth - width - margin, Math.max(margin, point.x + 16));
  const y = Math.min(window.innerHeight - height - margin, Math.max(margin, point.y + 16));

  element.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeAttribute(value: string): string {
  return escapeHtml(value);
}
