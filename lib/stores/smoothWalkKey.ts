/** A separate, timeline-compatible copy of Nuttime's walk. Cuts get a new key. */
export function smoothWalkKey(key: string, revision?: number | null): string | null {
  if (!/^scenes\/store-nuttime\/walk-[\w-]+\.mp4$/.test(key)) return null;
  return key.replace(/\.mp4$/, `-smooth50-r${revision ?? 0}.mp4`);
}
