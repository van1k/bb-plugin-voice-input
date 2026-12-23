const LOW_HZ = 320;
const HIGH_HZ = 760;
const CUE_SECONDS = 0.17;
const ATTACK_SECONDS = 0.006;
const RELEASE_SECONDS = 0.03;
const DECAY = 9;
const GAIN = 0.18;
// Silence before the drop, so a device waking up does not clip its first milliseconds.
const LEAD_SECONDS = 0.04;
const WAKE_TIMEOUT_MS = 200;
const PLAY_TIMEOUT_MS = 600;
const SUSPEND_AFTER_MS = 1_000;

let context: AudioContext | null = null;
let suspendTimer: ReturnType<typeof setTimeout> | undefined;
let playing: Promise<void> | null = null;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function drop(ctx: AudioContext, fromHz: number, toHz: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * CUE_SECONDS), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  let phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / ctx.sampleRate;
    phase += (2 * Math.PI * fromHz * (toHz / fromHz) ** (t / CUE_SECONDS)) / ctx.sampleRate;
    const edges = Math.min(1, t / ATTACK_SECONDS, (CUE_SECONDS - t) / RELEASE_SECONDS);
    samples[i] = Math.sin(phase) * Math.exp(-DECAY * t) * edges * GAIN;
  }
  return buffer;
}

async function wake(): Promise<AudioContext | null> {
  if (typeof AudioContext === "undefined") return null;
  clearTimeout(suspendTimer);
  const ctx = context ??= new AudioContext();
  // Without a finished gesture the browser may leave resume() pending forever.
  await Promise.race([ctx.resume().catch(() => {}), sleep(WAKE_TIMEOUT_MS)]);
  clearTimeout(suspendTimer);
  // A running context keeps the phone's audio hardware busy.
  suspendTimer = setTimeout(() => void ctx.suspend(), SUSPEND_AFTER_MS);
  return ctx.state === "running" ? ctx : null;
}

async function play(fromHz: number, toHz: number) {
  const ctx = await wake();
  if (!ctx) return;
  const source = ctx.createBufferSource();
  source.buffer = drop(ctx, fromHz, toHz);
  source.connect(ctx.destination);
  const ended = new Promise((resolve) => source.addEventListener("ended", resolve));
  source.start(ctx.currentTime + LEAD_SECONDS);
  await Promise.race([ended, sleep(PLAY_TIMEOUT_MS)]);
  await sleep(Math.min(ctx.outputLatency || 0, 0.2) * 1_000);
}

function cue(fromHz: number, toHz: number): Promise<void> | null {
  if (typeof AudioContext === "undefined") return null;
  const current = play(fromHz, toHz).finally(() => {
    if (playing === current) playing = null;
  });
  playing = current;
  return current;
}

/** Resolves once the sound is over: opening the microphone in the middle of it makes it stutter. */
export const playStartCue = () => cue(LOW_HZ, HIGH_HZ);

export const playEndCue = () => void cue(HIGH_HZ, LOW_HZ);

/** Closing the microphone also interrupts playback, so it waits for the sound. */
export function afterCue(action: () => void) {
  if (playing) void playing.finally(action);
  else action();
}

/** Phones allow sound only after a finished tap, while recording starts on the press itself. */
export function unlockCueOnFirstGesture(signal: AbortSignal) {
  if (typeof AudioContext === "undefined") return;
  const unlock = () => {
    for (const type of ["pointerup", "keydown"]) window.removeEventListener(type, unlock, true);
    void wake();
  };
  for (const type of ["pointerup", "keydown"]) window.addEventListener(type, unlock, { capture: true, signal });
}
