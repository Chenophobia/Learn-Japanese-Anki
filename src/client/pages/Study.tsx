import { useCallback, useEffect, useRef, useState } from "react";
import { errorSchema, type StudyData, type StudyItem, studyDataSchema } from "../../shared/api.ts";
import { useAutoPlaySound } from "../audio/useAutoPlaySound.ts";
import { useCardAudioPanel } from "../audio/useCardAudioPanel.tsx";
import { AutoPlayToggle } from "../components/AutoPlayToggle.tsx";
import { BottomActionBar } from "../components/BottomActionBar.tsx";
import { CardStack } from "../components/CardStack.tsx";
import { RollingNumber } from "../components/RollingNumber.tsx";
import { ShowAnswerButton } from "../components/ShowAnswerButton.tsx";
import { readJson } from "../shell/readJson.ts";
import { revalidationFlags } from "../shell/revalidation-flags.ts";
import { navigateOnClick } from "../shell/router.ts";
import { useCardReveal } from "../shell/useCardReveal.ts";
import { useRevalidate } from "../shell/useRevalidate.ts";

const RATING_BG: Record<1 | 2 | 3 | 4, string> = {
  1: "bg-again",
  2: "bg-hard",
  3: "bg-good",
  4: "bg-accent",
};

function EmptyState({ data }: { data: StudyData }) {
  const nextCardTime = data.laterToday
    ? new Date(data.laterToday).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : null;

  let heading: string;
  let body: string;
  if (data.curriculumFinished) {
    heading = "Every card, learned";
    body =
      "You've worked through the whole curriculum. Reviews will keep resurfacing on schedule — check back as they come due.";
  } else if (nextCardTime) {
    heading = `Next card at ${nextCardTime}`;
    body = `Nothing's due right now and today's new cards are finished, but a card you already studied comes due again at ${nextCardTime}. Check back then.`;
  } else {
    heading = "Done for now";
    body = "Nothing's due and today's new cards are finished. Come back tomorrow for more.";
  }

  return (
    <div className="border-hairline bg-surface flex flex-col items-center gap-3 rounded-2xl border p-10 text-center">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="text-good h-10 w-10"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="m8.5 12.5 2.5 2.5 4.5-5" />
      </svg>
      <p className="text-ink text-xl font-semibold">{heading}</p>
      <p className="text-ink-muted max-w-sm text-sm">{body}</p>
      <a
        href="/"
        onClick={(event) => navigateOnClick(event, "/")}
        className="text-accent focus-visible:ring-accent mt-2 rounded-sm text-sm font-medium underline underline-offset-2 hover:opacity-80 focus-visible:ring-2 focus-visible:outline-none"
      >
        Back to the map
      </a>
    </div>
  );
}

export function Study() {
  const [data, setData] = useState<StudyData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rateButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const submittingRef = useRef(false);
  const [autoPlaySound, toggleAutoPlaySound] = useAutoPlaySound();
  const { play, playButton, voiceCredit } = useCardAudioPanel(data?.item ?? null);

  const load = useCallback(() => {
    void fetch("/api/study").then((res) => {
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      void readJson(res, studyDataSchema).then(setData);
    });
  }, []);

  useEffect(load, [load]);
  useRevalidate(load);

  const handleRatingKey = useCallback(
    (event: KeyboardEvent) => {
      if (submitting || !/^[1-4]$/.test(event.key)) return;
      event.preventDefault();
      rateButtons.current[Number(event.key) - 1]?.click();
    },
    [submitting],
  );

  const { revealed, reveal } = useCardReveal(data?.item?.cardId ?? null, {
    active: data?.item != null,
    autoPlaySound,
    play,
    onAfterReveal: handleRatingKey,
  });

  useEffect(() => {
    revalidationFlags.answerRevealed = revealed;
    return () => {
      revalidationFlags.answerRevealed = false;
    };
  }, [revealed]);

  const rate = useCallback(
    async (item: StudyItem, rating: number) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setError(null);
      revalidationFlags.ratingInFlight = true;
      try {
        const res = await fetch("/api/study/rate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ cardId: item.cardId, rating }),
        });
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        if (!res.ok) {
          setError((await readJson(res, errorSchema)).error);
        }
        load();
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
        revalidationFlags.ratingInFlight = false;
      }
    },
    [load],
  );

  if (!data) return <p className="text-ink-muted text-sm">Loading…</p>;

  if (!data.item) return <EmptyState data={data} />;

  const { item } = data;

  return (
    <>
      <p className="text-ink-muted mb-3 flex items-baseline justify-between gap-3 text-sm">
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="truncate">{item.unitTitle}</span>
          {item.isNew && (
            <span className="bg-accent/10 text-accent shrink-0 rounded-full px-2 py-0.5 text-xs font-medium">
              New
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
          <RollingNumber value={data.counts.due} /> due ·{" "}
          <RollingNumber value={data.counts.newAvailable} /> new
          <AutoPlayToggle on={autoPlaySound} onToggle={toggleAutoPlaySound} />
        </span>
      </p>

      {error && (
        <p className="mb-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      <div data-testid="card-area" className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col">
          <CardStack item={item} revealed={revealed} onReveal={reveal} audio={playButton} />
        </div>
        {voiceCredit}
      </div>

      <BottomActionBar>
        {revealed ? (
          <div className="grid grid-cols-4 gap-2">
            {item.previews.map((preview, i) => (
              <button
                key={preview.rating}
                type="button"
                ref={(el) => {
                  rateButtons.current[i] = el;
                }}
                disabled={submitting}
                onClick={() => void rate(item, preview.rating)}
                className={`text-paper focus-visible:ring-accent focus-visible:ring-offset-paper flex flex-col items-center gap-0.5 rounded-lg py-3 font-semibold transition-[opacity,transform] hover:opacity-90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-[0.97] disabled:opacity-60 ${RATING_BG[preview.rating]}`}
              >
                <span className="text-sm sm:text-base">{preview.label}</span>
                <span className="text-xs font-normal opacity-90 sm:text-sm">
                  {preview.interval}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <ShowAnswerButton onReveal={reveal} />
        )}
      </BottomActionBar>
    </>
  );
}
