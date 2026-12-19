export type SlidePhase = "enter" | "idle" | "leave";

type Slide<Item> = { cardId: number; item: Item; revealed: boolean; phase: SlidePhase };

type SlidesState<Item> = { current: Slide<Item>; outgoing: Slide<Item> | null };

type Identified = { cardId: number };

export function initSlides<Item extends Identified>(
  item: Item,
  revealed: boolean,
): SlidesState<Item> {
  return { current: { cardId: item.cardId, item, revealed, phase: "idle" }, outgoing: null };
}

export function advanceSlides<Item extends Identified>(
  state: SlidesState<Item>,
  item: Item,
  instant: boolean,
): SlidesState<Item> {
  if (item.cardId === state.current.cardId) {
    return { ...state, current: { ...state.current, item } };
  }
  if (instant) {
    return {
      current: { cardId: item.cardId, item, revealed: false, phase: "idle" },
      outgoing: null,
    };
  }
  return {
    current: { cardId: item.cardId, item, revealed: false, phase: "enter" },
    outgoing: { ...state.current, phase: "leave" },
  };
}

export function settleEnter<Item>(state: SlidesState<Item>): SlidesState<Item> {
  return { ...state, current: { ...state.current, phase: "idle" } };
}

export function clearOutgoing<Item>(state: SlidesState<Item>): SlidesState<Item> {
  return { ...state, outgoing: null };
}

export function syncRevealed<Item extends Identified>(
  state: SlidesState<Item>,
  cardId: number,
  revealed: boolean,
): SlidesState<Item> {
  return state.current.cardId === cardId
    ? { ...state, current: { ...state.current, revealed } }
    : state;
}

export function slidesOf<Item>(state: SlidesState<Item>): Slide<Item>[] {
  return state.outgoing ? [state.current, state.outgoing] : [state.current];
}
