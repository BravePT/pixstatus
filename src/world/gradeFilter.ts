import { defaultFilterVert, Filter, GlProgram, UniformGroup } from 'pixi.js';
import type { SceneTheme } from './sceneTheme';

const fragment = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform float uNight;

void main(void) {
  vec4 source = texture(uTexture, vTextureCoord);
  vec3 color = source.rgb;
  float light = dot(color, vec3(0.299, 0.587, 0.114));

  // Day: calmer blues so the cabinets stand out, and warmer sunlight.
  float blueness = smoothstep(0.08, 0.5, color.b - max(color.r, color.g * 0.82));
  vec3 day = mix(color, vec3(light), 0.05 + blueness * 0.17);
  day += vec3(0.0, 0.018, -0.012) * blueness;
  day *= mix(vec3(0.985, 0.995, 1.02), vec3(1.045, 1.015, 0.95), smoothstep(0.15, 0.75, light));

  // Night: lift only the shadows, in moonlight blue; lamps stay as they are.
  float shadow = pow(1.0 - clamp(light * 1.5, 0.0, 1.0), 2.0);
  vec3 night = pow(color, vec3(0.93)) * 1.03 + vec3(0.004, 0.010, 0.022) * shadow;

  finalColor = vec4(clamp(mix(day, night, uNight), 0.0, 1.0) * step(0.001, source.a), source.a);
}
`;

/** Final colour correction of the whole scene; the art files stay untouched. */
export class GradeFilter extends Filter {
  private readonly grade: UniformGroup;

  constructor() {
    const grade = new UniformGroup({ uNight: { value: 0, type: 'f32' } });
    super({
      glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment, name: 'scene-grade' }),
      resources: { grade },
      resolution: 'inherit',
    });
    this.grade = grade;
  }

  setTheme(theme: SceneTheme): void {
    this.grade.uniforms.uNight = theme === 'night' ? 1 : 0;
  }
}
