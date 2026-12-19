type RevalidateInput = {
  restoredFromBfcache: boolean;

  wasHidden: boolean;

  ratingInFlight: boolean;

  answerRevealed: boolean;
};

export function shouldRevalidate({
  restoredFromBfcache,
  wasHidden,
  ratingInFlight,
  answerRevealed,
}: RevalidateInput): boolean {
  if (ratingInFlight) return false;

  if (answerRevealed) return false;
  return restoredFromBfcache || wasHidden;
}
