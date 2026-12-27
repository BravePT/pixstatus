import type { ThemeMode } from '../../domain/config';
import type { TimeOfDay } from '../../domain/status';
import { getTimeOfDay } from '../../domain/derivedStatus';

export function resolveTimeOfDay(mode: ThemeMode, timezone: string): TimeOfDay {
  if (mode === 'dawn' || mode === 'day' || mode === 'sunset' || mode === 'night') {
    return mode;
  }

  return getTimeOfDay(new Date(), timezone);
}
