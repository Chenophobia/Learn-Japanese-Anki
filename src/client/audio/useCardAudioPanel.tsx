import type { ReactNode } from "react";
import { recordingText } from "../../shared/card-audio.ts";
import type { CardFaces } from "../../shared/cards.ts";
import { PlaySoundButton } from "../components/PlaySoundButton.tsx";
import { VoiceCredit } from "../components/VoiceCredit.tsx";
import { useAudioManifest } from "./manifest.ts";
import { useCardAudio } from "./useCardAudio.ts";

export function useCardAudioPanel(item: CardFaces | null): {
  play: () => void;
  playButton: ReactNode;
  voiceCredit: ReactNode;
} {
  const manifest = useAudioManifest();
  const cardAudio = useCardAudio(manifest, item && recordingText(item));

  return {
    play: cardAudio.play,
    playButton: cardAudio.available ? <PlaySoundButton onPlay={cardAudio.play} /> : null,
    voiceCredit: <VoiceCredit voice={manifest?.voice ?? ""} />,
  };
}
