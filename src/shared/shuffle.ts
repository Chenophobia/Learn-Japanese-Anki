function at<T>(items: readonly T[], index: number): T {
  const value = items[index];
  if (value === undefined) throw new Error(`expected an item at index ${index}`);
  return value;
}

export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = at(result, i);
    const b = at(result, j);
    result[i] = b;
    result[j] = a;
  }
  return result;
}
