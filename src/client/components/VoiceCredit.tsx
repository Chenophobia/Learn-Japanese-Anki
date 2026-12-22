export function VoiceCredit({ voice }: { voice: string }) {
  if (!voice) return null;
  return (
    <p className="text-ink-muted short:hidden mt-2 text-center text-xs opacity-70">
      Voice: VOICEVOX — {voice}
    </p>
  );
}
