const LOW_HZ = 320;
const HIGH_HZ = 760;
const CUE_SECONDS = 0.17;
const ATTACK_SECONDS = 0.006;
const RELEASE_SECONDS = 0.03;
const DECAY = 9;
const GAIN = 0.18;

let context: AudioContext | null = null;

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

function play(ctx: AudioContext, fromHz: number, toHz: number) {
  const source = ctx.createBufferSource();
  source.buffer = drop(ctx, fromHz, toHz);
  source.connect(ctx.destination);
  // iOS refuses to start audio from a touch press; the cue then waits for unlockCue().
  void ctx.resume().then(() => source.start()).catch(() => {});
}

export function playStartCue() {
  closeCue();
  if (typeof AudioContext === "undefined") return;
  context = new AudioContext();
  play(context, LOW_HZ, HIGH_HZ);
}

/** Safari allows sound without a gesture while the microphone is capturing. */
export function unlockCue() {
  void context?.resume().catch(() => {});
}

export function playStopCue() {
  if (typeof AudioContext === "undefined") return;
  const ctx = context ?? new AudioContext();
  context = null;
  play(ctx, HIGH_HZ, LOW_HZ);
  // An open context keeps the phone's audio session busy and other apps' music paused.
  setTimeout(() => void ctx.close(), 1_000);
}

export function closeCue() {
  void context?.close();
  context = null;
}
