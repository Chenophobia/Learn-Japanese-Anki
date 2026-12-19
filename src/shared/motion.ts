export function motionDuration(ms: number, reduced: boolean): number {
  return reduced ? 0 : ms;
}

export function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}
