import type { GameState, LogEvent } from "@empire/game";

/**
 * All sounds are made in code with the Web Audio API, so there are no files to
 * load. A sound is a few short notes and knocks at given moments.
 */
type Note = {
  /** Seconds after the start of the sound. */
  at: number;
  duration: number;
  volume: number;
  /** Hz. A note without a wave is noise around this frequency. */
  pitch: number;
  wave?: OscillatorType;
  /** The pitch slides to this one. */
  slideTo?: number;
};

function knock(at: number, volume: number): Note[] {
  return [
    { at, duration: 0.05, volume, pitch: 2200 },
    { at, duration: 0.07, volume: volume * 0.6, pitch: 260, wave: "sine", slideTo: 120 },
  ];
}

function melody(pitches: number[], gap: number, duration: number, volume = 0.22): Note[] {
  return pitches.map((pitch, i) => ({ at: i * gap, duration, volume, pitch, wave: "triangle" }));
}

const SOUNDS = {
  // The knocks fall together with the bounces of the dice in globals.css.
  dice: [
    ...[0.04, 0.12, 0.19, 0.28, 0.36].flatMap((at) => knock(at, 0.15)),
    ...knock(0.54, 0.6),
    ...knock(0.63, 0.5),
    ...knock(0.98, 0.4),
    ...knock(1.07, 0.35),
    ...knock(1.2, 0.2),
  ],
  step: [{ at: 0, duration: 0.07, volume: 0.25, pitch: 620, wave: "sine", slideTo: 380 }],
  card: [
    { at: 0, duration: 0.16, volume: 0.3, pitch: 3500 },
    { at: 0.12, duration: 0.18, volume: 0.15, pitch: 880, wave: "triangle" },
  ],
  buy: melody([523, 659, 784], 0.08, 0.22),
  income: melody([988, 1319], 0.08, 0.3, 0.16),
  pay: melody([440, 330], 0.12, 0.2),
  build: [...knock(0, 0.5), ...knock(0.16, 0.5), ...knock(0.32, 0.6)],
  auction: [...knock(0, 0.6), ...knock(0.22, 0.6)],
  bid: melody([700], 0, 0.1, 0.18),
  message: melody([1175, 1568], 0.07, 0.12, 0.1),
  turn: melody([587, 784], 0.1, 0.18, 0.12),
  jail: [
    { at: 0, duration: 0.3, volume: 0.4, pitch: 900 },
    { at: 0, duration: 0.5, volume: 0.35, pitch: 196, wave: "triangle", slideTo: 98 },
  ],
  bankrupt: melody([392, 330, 262, 196], 0.18, 0.3),
  win: melody([523, 659, 784, 1047, 784, 1047], 0.14, 0.35),
  error: melody([220, 196], 0.09, 0.12, 0.16),
} satisfies Record<string, Note[]>;

export type Sound = keyof typeof SOUNDS;

const EVENT_SOUNDS: Partial<Record<LogEvent["type"], Sound>> = {
  passedStart: "income",
  bought: "buy",
  wonAuction: "buy",
  paid: "pay",
  drewCard: "card",
  wentToJail: "jail",
  usedJailCard: "income",
  built: "build",
  soldBuildings: "income",
  mortgaged: "income",
  unmortgaged: "pay",
  auctionStarted: "auction",
  wentBankrupt: "bankrupt",
  leftGame: "bankrupt",
  won: "win",
};

/** What should be heard when the game changes from one state to the next. */
export function getSounds(before: GameState, after: GameState): Sound[] {
  const last = before.log.at(-1);
  const events = after.log.slice(last ? after.log.lastIndexOf(last) + 1 : 0);
  const sounds = events.flatMap((event) => {
    if (event.type === "answeredTrade") return event.isAccepted ? ["buy" as const] : ["error" as const];
    return EVENT_SOUNDS[event.type] ?? [];
  });
  if (sounds.length > 0) return [...new Set(sounds)];

  if (after.auction && before.auction && after.auction.bid > before.auction.bid) return ["bid"];
  if (after.trade && !before.trade) return ["turn"];
  return after.current !== before.current ? ["turn"] : [];
}

let context: AudioContext | null = null;
let noise: AudioBuffer | null = null;

/** Browsers allow sound only after the player has touched the page. */
export function unlockSound() {
  // Very old browsers have no sound, and the game goes on without it.
  if (typeof AudioContext === "undefined") return;
  context ??= new AudioContext();
  // Phones also stop the sound during a call or in the background.
  if (context.state !== "running") void context.resume().catch(() => {});
}

function getNoise(audio: AudioContext) {
  if (!noise) {
    noise = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  return noise;
}

function playNote(audio: AudioContext, note: Note, start: number) {
  const end = start + note.duration;
  const gain = audio.createGain();
  // A quick start and a soft end, without clicks.
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(note.volume, start + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  gain.connect(audio.destination);

  if (note.wave) {
    const tone = audio.createOscillator();
    tone.type = note.wave;
    tone.frequency.setValueAtTime(note.pitch, start);
    if (note.slideTo) tone.frequency.exponentialRampToValueAtTime(note.slideTo, end);
    tone.connect(gain);
    tone.start(start);
    tone.stop(end);
  } else {
    const source = audio.createBufferSource();
    source.buffer = getNoise(audio);
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = note.pitch;
    source.connect(filter).connect(gain);
    source.start(start);
    source.stop(end);
  }
}

/**
 * Plays the sounds one after another. Silent until the first touch, because
 * only that creates the context. Notes wait while it is still starting.
 */
export function playSounds(...sounds: Sound[]) {
  if (!context) return;
  let start = context.currentTime + 0.01;
  for (const sound of sounds) {
    const notes: Note[] = SOUNDS[sound];
    for (const note of notes) playNote(context, note, start + note.at);
    start += Math.max(...notes.map((note) => note.at + note.duration));
  }
}
