import type { Billboard, NetworkStatus, StatusState } from '../../domain/status';

export type BillboardPage = 'network' | 'monitors';

/** A page with a problem stays up; otherwise the pages take turns. */
export function getBillboardPages(
  network: NetworkStatus,
  billboard: Billboard | undefined,
): BillboardPage[] {
  if (!billboard || billboard.monitors.length === 0) return ['network'];
  const networkDown = network.status === 'offline';
  const monitorDown = getMonitorsStatus(billboard) === 'offline';
  if (monitorDown && !networkDown) return ['monitors'];
  if (networkDown && !monitorDown) return ['network'];
  return ['network', 'monitors'];
}

export function getMonitorsStatus({ monitors }: Billboard): StatusState {
  const order: StatusState[] = ['offline', 'warning', 'unknown'];
  return order.find((status) => monitors.some((monitor) => monitor.status === status)) ?? 'online';
}
