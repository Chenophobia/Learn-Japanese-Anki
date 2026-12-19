export function first<T>(rows: readonly T[]): T {
  const [row] = rows;
  if (row === undefined) throw new Error("expected at least one row");
  return row;
}

export function at<T>(rows: { readonly [index: number]: T }, index: number): T {
  const row = rows[index];
  if (row === undefined) throw new Error(`expected a row at index ${index}`);
  return row;
}
