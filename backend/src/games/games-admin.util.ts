export function topPrize(ladder: number[]): number {
  return ladder[ladder.length - 1] ?? 0;
}
