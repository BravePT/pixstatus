/** Slow lines keep one decimal, so light traffic never reads as zero. */
export function formatMbps(mbps: number): string {
  if (mbps >= 10_000) return `${Math.round(mbps / 1000)} Gbps`;
  const value = mbps > 0 && mbps < 9.95 ? Math.max(0.1, mbps).toFixed(1) : String(Math.round(mbps));
  return `${value} Mbps`;
}
