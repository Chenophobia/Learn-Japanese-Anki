export type PracticeDeckState = { currentId: number; queue: number[] };

function headAndRest(items: readonly number[]): { head: number; rest: number[] } {
  const [head] = items;
  if (head === undefined) throw new Error("expected at least one card");
  return { head, rest: items.slice(1) };
}

function shuffle(items: readonly number[], rng: () => number): number[] {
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

function at(items: readonly number[], index: number): number {
  const value = items[index];
  if (value === undefined) throw new Error(`expected a card at index ${index}`);
  return value;
}

export function startPracticeDeck(
  cardIds: readonly number[],
  rng: () => number,
): PracticeDeckState {
  const { head, rest } = headAndRest(shuffle(cardIds, rng));
  return { currentId: head, queue: rest };
}

export function nextPracticeCard(
  state: PracticeDeckState,
  cardIds: readonly number[],
  rng: () => number,
): PracticeDeckState {
  if (state.queue.length > 0) {
    const { head, rest } = headAndRest(state.queue);
    return { currentId: head, queue: rest };
  }

  const order = shuffle(cardIds, rng);
  if (order.length > 1 && at(order, 0) === state.currentId) {
    const swapAt = 1 + Math.floor(rng() * (order.length - 1));
    const first = at(order, 0);
    const other = at(order, swapAt);
    order[0] = other;
    order[swapAt] = first;
  }
  const { head, rest } = headAndRest(order);
  return { currentId: head, queue: rest };
}

export function deferPracticeCard(state: PracticeDeckState, rng: () => number): PracticeDeckState {
  const needed = 4 + Math.floor(rng() * 3);
  const pos = Math.min(needed - 1, state.queue.length);
  return {
    currentId: state.currentId,
    queue: [...state.queue.slice(0, pos), state.currentId, ...state.queue.slice(pos)],
  };
}
