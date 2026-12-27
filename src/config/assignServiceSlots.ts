import type { ServiceStatus } from '../domain/status';
import type { ConfigIssue } from '../domain/config';
import {
  canonicalSlotsByGroup,
  groupCapacities,
  isCanonicalSlotId,
  isSupportedGroup,
  slotGroupById,
  supportedGroups,
  totalServiceCapacity,
  type CanonicalSlotId,
  type SupportedGroup,
} from './configContract';

export type AssignableService = Omit<ServiceStatus, 'slot'> & { slot?: string };

export type ServiceAssignmentResult =
  | { ok: true; services: ServiceStatus[] }
  | { ok: false; issues: ConfigIssue[] };

export function assignServiceSlots(services: AssignableService[]): ServiceAssignmentResult {
  const issues: ConfigIssue[] = [];
  const seenIds = new Map<string, number>();
  const seenSlots = new Map<string, number>();
  const groupCounts = new Map<SupportedGroup, number>();

  if (services.length > totalServiceCapacity) {
    issues.push({
      path: '/services',
      message: `contains ${services.length} services but the harbor supports ${totalServiceCapacity}.`,
    });
  }

  services.forEach((service, index) => {
    const previousIdIndex = seenIds.get(service.id);
    if (previousIdIndex !== undefined) {
      issues.push({
        path: `/services/${index}/id`,
        message: `duplicates services/${previousIdIndex}/id (${service.id}).`,
      });
    } else {
      seenIds.set(service.id, index);
    }

    if (!isSupportedGroup(service.group)) {
      issues.push({
        path: `/services/${index}/group`,
        message: `must be one of: ${supportedGroups.join(', ')}.`,
      });
      return;
    }

    groupCounts.set(service.group, (groupCounts.get(service.group) ?? 0) + 1);

    if (!service.slot) {
      return;
    }

    if (!isCanonicalSlotId(service.slot)) {
      issues.push({
        path: `/services/${index}/slot`,
        message: `${service.slot} is not a canonical harbor slot.`,
      });
      return;
    }

    const previousSlotIndex = seenSlots.get(service.slot);
    if (previousSlotIndex !== undefined) {
      issues.push({
        path: `/services/${index}/slot`,
        message: `duplicates services/${previousSlotIndex}/slot (${service.slot}).`,
      });
    } else {
      seenSlots.set(service.slot, index);
    }

    const slotGroup = slotGroupById.get(service.slot);
    if (slotGroup !== service.group) {
      issues.push({
        path: `/services/${index}/slot`,
        message: `${service.slot} belongs to ${slotGroup}, not ${service.group}.`,
      });
    }
  });

  for (const group of supportedGroups) {
    const count = groupCounts.get(group) ?? 0;
    if (count > groupCapacities[group]) {
      issues.push({
        path: '/services',
        message: `${group} contains ${count} services but supports ${groupCapacities[group]}.`,
      });
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const assignedById = new Map<string, CanonicalSlotId>();
  const reservedSlots = new Set<CanonicalSlotId>();

  for (const service of services) {
    if (service.slot && isCanonicalSlotId(service.slot)) {
      assignedById.set(service.id, service.slot);
      reservedSlots.add(service.slot);
    }
  }

  for (const group of supportedGroups) {
    const availableSlots = canonicalSlotsByGroup[group].filter((slot) => !reservedSlots.has(slot));
    const automaticServices = services
      .filter((service) => service.group === group && !service.slot)
      .sort((left, right) => compareStableIds(left.id, right.id));

    automaticServices.forEach((service, index) => {
      assignedById.set(service.id, availableSlots[index]);
    });
  }

  return {
    ok: true,
    services: services.map((service) => ({
      ...service,
      slot: assignedById.get(service.id) as CanonicalSlotId,
    })),
  };
}

function compareStableIds(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}
