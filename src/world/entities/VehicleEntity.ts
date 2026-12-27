import { Container, Graphics, GraphicsContext, Rectangle, Sprite, Texture } from 'pixi.js';
import type { SceneTheme } from '../sceneTheme';
import { overlapsWorld } from '../scenes/phase5cMovement';
import { getRoadScale, type RoadPath } from '../scenes/roadPerspective';
import type { LaneVehicle } from '../scenes/trafficFlow';
import type { VehicleModel } from '../scenes/vehicleModels';

const spriteScale = 0.92;
/** Slope of the road the sprites were drawn for. */
const drawnSlope = -0.56;
const maxTurn = 0.12;

// Drawn along +x and turned to follow the road; shared by every vehicle.
const headlightBeam = createHeadlightBeam();
const lampGlow = new GraphicsContext()
  .circle(0, 0, 3.4).fill({ color: 0xffffff, alpha: 0.16 })
  .circle(0, 0, 2).fill({ color: 0xffffff, alpha: 0.3 })
  .rect(-1, -0.8, 2, 1.6).fill(0xffffff);

export class VehicleEntity implements LaneVehicle {
  readonly view = new Container();
  readonly length: number;
  speed = 0;
  braking = false;
  private readonly body = new Container();
  private readonly sprite: Sprite;
  private readonly beam = new Graphics(headlightBeam);
  private readonly lamps: Graphics[];
  private readonly away: boolean;
  private night = false;
  private brakeLevel = 0;

  constructor(
    private readonly path: RoadPath,
    readonly model: VehicleModel,
    direction: 'northeast' | 'southwest',
    atlas: Texture,
    public position: number,
    readonly pace: number,
    private readonly wander: number,
  ) {
    this.length = model.length;
    this.away = direction === 'northeast';
    const look = this.away ? model.away : model.toward;
    const [x, y, width, height] = look.frame;
    this.sprite = new Sprite(
      new Texture({ source: atlas.source, frame: new Rectangle(x, y, width, height) }),
    );
    this.sprite.position.set(-look.anchor[0], -look.anchor[1]);

    const shadow = new Graphics()
      .ellipse(0, 0, model.length * 0.52, 7).fill({ color: 0x07111a, alpha: 0.2 })
      .ellipse(0, 0, model.length * 0.46, 5).fill({ color: 0x07111a, alpha: 0.22 });
    shadow.position.set(2, 1);
    shadow.rotation = drawnSlope;
    this.beam.position.set(look.beam[0], look.beam[1]);
    this.beam.blendMode = 'add';
    this.lamps = look.lamps.map(([lampX, lampY]) => {
      const lamp = new Graphics(lampGlow);
      lamp.position.set(lampX, lampY);
      lamp.tint = this.away ? 0xff3a2c : 0xfff0c4;
      lamp.blendMode = 'add';
      return lamp;
    });
    this.body.addChild(shadow, this.sprite, ...this.lamps);
    this.view.addChild(this.beam, this.body);
    this.refresh(0, 0);
  }

  setTheme(theme: SceneTheme): void {
    this.night = theme === 'night';
    this.sprite.tint = this.night ? 0x707ca2 : 0xffffff;
    this.beam.visible = this.night;
    this.refresh(0, 0);
  }

  /** Places the sprite where the simulation put the vehicle. */
  refresh(clock: number, deltaSeconds: number): void {
    const { point, angle } = this.path.sample(this.position);
    const scale = getRoadScale(point.x) * spriteScale;
    // Nobody holds a perfectly straight line inside the lane.
    const drift = Math.sin(clock * 0.45 + this.wander * 6.28) * 1.1 * scale;
    this.view.position.set(point.x + drift * 0.55, point.y + drift * 0.83);
    this.view.scale.set(scale);
    this.view.zIndex = point.y;
    this.view.visible = overlapsWorld(point, { halfWidth: 34 * scale, halfHeight: 36 * scale });

    const slope = this.away ? angle : angle - Math.PI;
    const turn = Math.atan2(Math.sin(slope - drawnSlope), Math.cos(slope - drawnSlope));
    this.body.rotation = Math.max(-maxTurn, Math.min(maxTurn, turn));
    this.beam.rotation = angle;

    const target = this.braking ? 1 : 0;
    this.brakeLevel += (target - this.brakeLevel) * Math.min(1, deltaSeconds * 9);
    const level = this.away
      ? Math.max(this.night ? 0.45 : 0, this.brakeLevel)
      : this.night ? 0.9 : 0;
    for (const lamp of this.lamps) {
      lamp.alpha = level;
      lamp.scale.set(0.8 + (this.away ? this.brakeLevel * 0.35 : 0));
    }
  }

  destroy(): void {
    const { texture } = this.sprite;
    this.view.destroy({ children: true });
    texture.destroy(false);
  }
}

function createHeadlightBeam(): GraphicsContext {
  const context = new GraphicsContext();
  const steps = 14;
  const length = 54;
  // Two overlapping cones, each fading out in short steps, give a soft edge.
  for (const spread of [0.3, 0.17]) {
    for (let step = 0; step < steps; step += 1) {
      const start = (step / steps) * length;
      const end = ((step + 1) / steps) * length;
      context
        .poly([
          start, -1.5 - start * spread, end, -1.5 - end * spread,
          end, 1.5 + end * spread, start, 1.5 + start * spread,
        ])
        .fill({ color: 0xffe2a4, alpha: 0.13 * (1 - step / steps) ** 1.6 });
    }
  }
  return context;
}
