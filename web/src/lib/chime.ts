let context: AudioContext | undefined;

/** Browsers only allow sound after something was pressed, so this runs when the timer is started. */
export function unlockChime() {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
  } catch {
    // No sound on this device. The message on screen still comes.
  }
}

/** Three rising notes. */
export function playChime() {
  if (context?.state !== 'running') return;
  for (const [index, frequency] of [659.25, 880, 1318.5].entries()) {
    const at = context.currentTime + index * 0.22;
    const oscillator = new OscillatorNode(context, { frequency });
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.2, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + 1.1);
  }
}
