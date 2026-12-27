import { Container, Graphics, Text } from 'pixi.js';
import type { Billboard, BillboardMonitor, NetworkStatus } from '../../domain/status';
import { getSignSegments, getThroughput, getUtilization, isSaturated } from '../scenes/networkTraffic';
import { getBillboardPages, type BillboardPage } from '../scenes/billboardPages';
import { formatMbps } from '../../domain/formatMbps';
import type { SceneTheme } from '../sceneTheme';
import { statusColors, type Point } from '../worldTypes';

const board = { width: 128, height: 58, post: 26 } as const;
const face = { x: -board.width / 2 + 3, y: -board.post - board.height + 3, width: board.width - 6, height: board.height - 6 };
const slatCount = 12;
const pageSeconds = 12;
const turnSeconds = 0.9;
const segments = 8;
const unlit = 0x24303a;

/**
 * Roadside billboard that alternates between the network and the watched websites. It
 * turns like a real slat billboard: the slats close, the page swaps, they open.
 */
export class BillboardEntity {
  readonly view = new Container();
  private readonly page = new Container();
  private readonly art = new Graphics();
  // Reused on every update: a wall stays open for months.
  private readonly labels: Text[] = [];
  private usedLabels = 0;
  private readonly slats = new Graphics();
  private readonly lamps = new Graphics();
  private network?: NetworkStatus;
  private billboard?: Billboard;
  private pages: BillboardPage[] = ['network'];
  private current = 0;
  private clock = 0;
  private swapped = false;

  constructor(base: Point) {
    this.view.position.set(base.x, base.y);
    this.view.zIndex = base.y;
    this.view.eventMode = 'none';
    const { width, height, post } = board;
    const left = -width / 2;
    const top = -post - height;
    const frame = new Graphics()
      .ellipse(4, 0, 58, 4).fill({ color: 0x07111a, alpha: 0.35 });
    for (const x of [-42, 38]) {
      frame.rect(x, -post - 2, 5, post + 2).fill(0x39454f).rect(x, -post - 2, 1, post + 2).fill(0x5b6871);
    }
    frame
      .rect(-42, -post + 8, 85, 2).fill(0x2a343d)
      // The board has some depth on the side that faces away from the sun.
      .rect(left + width, top + 2, 4, height).fill(0x11181e)
      .rect(left, top, width, height).fill(0x1a2229)
      .rect(left, top, width, 1).fill(0x74818b)
      .rect(left, top, 1, height).fill(0x53606a)
      .rect(face.x, face.y, face.width, face.height).fill(0x0a0f13);
    this.page.addChild(this.art);
    this.page.mask = this.slats;
    this.view.addChild(frame, this.page, this.slats, this.lamps);
    this.drawSlats(1);
  }

  setTheme(theme: SceneTheme): void {
    this.lamps.clear();
    const top = -board.post - board.height;
    for (const x of [-38, 0, 38]) {
      this.lamps.rect(x, top - 5, 1, 5).fill(0x53606a).rect(x - 3, top - 6, 7, 2).fill(0x39454f);
      if (theme === 'night') {
        this.lamps
          .rect(x - 2, top - 4, 5, 1).fill(0xffe2a0)
          .poly([x - 3, top - 3, x + 4, top - 3, x + 18, top + 16, x - 17, top + 16])
          .fill({ color: 0xffdc96, alpha: 0.07 });
      }
    }
  }

  update(network: NetworkStatus, billboard: Billboard | undefined): void {
    this.network = network;
    this.billboard = billboard;
    const showing = this.pages[this.current];
    this.pages = getBillboardPages(network, billboard);
    this.current = Math.max(0, this.pages.indexOf(showing));
    this.drawPage();
  }

  tick(deltaSeconds: number, reducedMotion: boolean): void {
    if (this.pages.length < 2) {
      if (this.clock !== 0) this.drawSlats(1);
      this.clock = 0;
      return;
    }
    this.clock += deltaSeconds;
    const turning = this.clock - pageSeconds;
    if (turning < 0) return;
    if (!this.swapped && (reducedMotion || turning >= turnSeconds / 2)) {
      this.swapped = true;
      this.current = (this.current + 1) % this.pages.length;
      this.drawPage();
    }
    if (reducedMotion || turning >= turnSeconds) {
      this.clock = 0;
      this.swapped = false;
      this.drawSlats(1);
    } else {
      this.drawSlats(Math.abs(1 - (turning / turnSeconds) * 2));
    }
  }

  private drawSlats(open: number): void {
    const slat = face.width / slatCount;
    this.slats.clear();
    for (let index = 0; index < slatCount; index += 1) {
      this.slats
        .rect(face.x + index * slat + (slat * (1 - open)) / 2, face.y, Math.max(0.01, slat * open), face.height)
        .fill(0xffffff);
    }
  }

  private drawPage(): void {
    this.art.clear();
    this.usedLabels = 0;
    for (const label of this.labels) label.visible = false;
    if (!this.network) return;
    if (this.pages[this.current] === 'monitors' && this.billboard) {
      this.drawMonitors(this.billboard);
    } else {
      this.drawNetwork(this.network);
    }
  }

  private drawHeader(title: string, background: number, color: number): Graphics {
    this.art
      .rect(face.x, face.y, face.width, face.height).fill(0x0c141a)
      .rect(face.x, face.y, face.width, 14).fill(background);
    this.write(title, face.x + 5, 7, color, 14);
    return this.art;
  }

  private drawNetwork(network: NetworkStatus): void {
    const art = this.drawHeader('NETWORK', 0x1f4f73, 0xe8f6ff);
    const status = statusColors[network.status];
    art.rect(face.x + face.width - 10, face.y + 5, 5, 5).fill(status);
    const offline = network.status === 'offline';
    const silent = offline || network.status === 'unknown';
    (['download', 'upload'] as const).forEach((flow, row) => {
      const middle = 24 + row * 17;
      const color = silent
        ? 0x7a8490
        : isSaturated(network, flow) ? statusColors.warning : row === 0 ? 0x79d1ff : 0x61dfa0;
      // Pixel arrow: down for download, up for upload.
      const widths = flow === 'download' ? [2, 2, 2, 8, 6, 4, 2] : [2, 4, 6, 8, 2, 2, 2];
      widths.forEach((width, line) => {
        art.rect(face.x + 9 - width / 2, face.y + middle - 3 + line, width, 1).fill(color);
      });
      const mbps = getThroughput(network, flow);
      this.write(offline ? 'NO SIGNAL' : silent ? 'NO DATA' : formatMbps(mbps), face.x + 18, middle, color, 15);
      const lit = silent ? 0 : getSignSegments(mbps, getUtilization(network, flow), segments);
      for (let index = 0; index < segments; index += 1) {
        art.rect(face.x + 80 + index * 5, face.y + middle - 3, 3, 7).fill(index < lit ? color : unlit);
      }
    });
  }

  private drawMonitors({ title, monitors }: Billboard): void {
    const art = this.drawHeader(title.toUpperCase(), 0x2f9e62, 0xf2fff7);
    monitors.forEach((monitor, row) => {
      const middle = 21 + row * 12.5;
      const color = statusColors[monitor.status];
      art.rect(face.x + 6, Math.round(face.y + middle) - 2, 5, 5).fill(color);
      const value = this.write(describe(monitor), face.x + face.width - 5, middle, color, 13);
      value.anchor.x = 1;
      const name = this.write(monitor.name, face.x + 16, middle, 0xe6eef3, 13);
      // Long names are cut so the layout never breaks.
      const room = face.width - 27 - value.width;
      while (name.width > room && name.text.length > 1) {
        name.text = `${name.text.replace(/\.\.$/, '').slice(0, -1).trimEnd()}..`;
        if (name.text === '..') break;
      }
    });
  }

  private write(text: string, x: number, middle: number, fill: number, fontSize: number): Text {
    let label = this.labels[this.usedLabels];
    if (!label) {
      label = new Text({ style: { fontFamily: 'Jersey 15' }, resolution: 4 });
      this.labels.push(label);
      this.page.addChild(label);
    }
    this.usedLabels += 1;
    label.visible = true;
    label.text = text;
    label.style.fontSize = fontSize;
    label.style.fill = fill;
    label.anchor.set(0, 0.5);
    label.position.set(x, face.y + middle);
    return label;
  }
}

function describe(monitor: BillboardMonitor): string {
  if (monitor.status === 'offline') return 'DOWN';
  if (monitor.status === 'warning') return 'WAIT';
  if (monitor.status === 'unknown') return '--';
  return monitor.pingMs === undefined ? 'UP' : `${Math.round(monitor.pingMs)} ms`;
}
