import type { TimeOfDay } from '../domain/status';

export type SceneTheme = 'day' | 'night';

export function resolveSceneTheme(timeOfDay: TimeOfDay): SceneTheme {
  const forcedTheme = new URLSearchParams(window.location.search).get('theme');
  if (forcedTheme === 'day' || forcedTheme === 'night') {
    return forcedTheme;
  }

  return timeOfDay === 'night' || timeOfDay === 'sunset' ? 'night' : 'day';
}
