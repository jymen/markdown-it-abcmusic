import { loadEngine, loadModules, loadVendorScript, pageWindow } from "./browserEngine.js";
import type { Abc2svgTune } from "./engine/types.js";
import type { ResolvedOptions } from "./options.js";
import { blockText, blockTunes, moduleScanText } from "./render.js";
import { SOUND_FILES } from "./soundFiles.js";
import { DEFAULT_PROGRAM_LINE, useShippedPrograms } from "./tradInstruments.js";

/**
 * Play, through abc2svg's own player: `snd-1.js` (its `ToAudio` play data and its `Audio5` Web Audio output) with its
 * default sound font, `Scc1t2`, one file per instrument, fetched through `abc2svg.loadjs` as the music needs them.
 * Only the instruments of traditional music are shipped (`tradInstruments.ts`): a voice that names none, or another,
 * plays the default one, set by a `%%MIDI program` line put before the block's text for Play only.
 * Loaded by interactive.ts the first time Play is pressed. abc2svg's MIDI output and its port prompt (`AbcPlay`) are
 * not used, nor the player's settings in `localStorage`, nor a score's `%%soundfont` address: the music plays on the
 * vendored font only. One block plays at a time.
 */

/** What `snd-1.js` defines on the page, as far as the player uses it. */
interface Audio5Conf {
  ac?: AudioContext;
  sfu: string;
  speed: number;
  gain: number;
  onnote?: (offset: number, on: boolean) => void;
  onend?: (repeat: number) => void;
  errmsg?: (message: string) => void;
}
interface Audio5 {
  play: (start: unknown, end: unknown, repeat?: number) => void;
  stop: () => void;
}
interface SoundPage {
  ToAudio?: () => { add: (first: unknown, voices: unknown, format: unknown) => void };
  Audio5?: (conf: Audio5Conf) => Audio5;
}

export interface PlayRequest {
  /** The block: its note boxes are lit while their notes sound. */
  readonly root: HTMLElement;
  readonly abc: string;
  readonly options: ResolvedOptions;
  /** The page's audio context, made or resumed in the click that asked for sound. */
  readonly context: AudioContext;
  readonly onStart: () => void;
  /** Called once, when the music ends, is stopped, or could not start. */
  readonly onEnd: () => void;
  readonly onError: (message: string) => void;
}

/** abc2svg's player: one `Audio5` per page, which keeps the instruments it loaded. */
const conf: Audio5Conf = { sfu: "Scc1t2", speed: 1, gain: 0.7 };
let audio: Audio5 | null = null;

/** The request playing or loading now; any other is stale. */
let current: { readonly request: PlayRequest; started: boolean } | null = null;

const NOTE_ON = "abc-music__note--on";

/** Loads abc2svg, then its player, once per page. */
async function loadPlayer(options: ResolvedOptions): Promise<Audio5> {
  await loadEngine(options);
  await loadVendorScript("snd-1.js", SOUND_FILES);
  const page = pageWindow() as unknown as SoundPage;
  if (!(page.ToAudio && page.Audio5)) {
    throw new Error("snd-1.js defined no player");
  }
  audio ??= page.Audio5(conf);
  return audio;
}

/** Ends `entry`: its notes put out, its block told once. */
function finish(entry: NonNullable<typeof current>): void {
  if (current !== entry) {
    return;
  }
  current = null;
  for (const note of entry.request.root.querySelectorAll(`.${NOTE_ON}`)) {
    note.classList.remove(NOTE_ON);
  }
  entry.request.onEnd();
}

/** Stops what plays (only if it is `root`'s, when given). */
export function stop(root?: HTMLElement): void {
  const entry = current;
  if (!entry || (root && entry.request.root !== root)) {
    return;
  }
  finish(entry);
  if (entry.started) {
    audio?.stop();
  }
}

/** Plays `request`'s music, every tune of it in turn, after stopping any other block. */
export async function play(request: PlayRequest): Promise<void> {
  stop();
  const entry: { readonly request: PlayRequest; started: boolean } = { request, started: false };
  current = entry;
  let tunes: readonly Abc2svgTune[];
  let player: Audio5;
  let page: SoundPage;
  try {
    player = await loadPlayer(request.options);
    const engine = await loadEngine(request.options);
    const drawn = blockText(request.abc, request.options);
    const text = { ...drawn, text: `${DEFAULT_PROGRAM_LINE}${drawn.text}` };
    await loadModules(engine, moduleScanText(text));
    tunes = blockTunes(engine, text, request.options);
    page = pageWindow() as unknown as SoundPage;
  } catch {
    if (current === entry) {
      request.onError("load");
    }
    finish(entry);
    return;
  }
  if (current !== entry) {
    return;
  }
  if (tunes.length === 0) {
    request.onError("empty");
    finish(entry);
    return;
  }
  const toAudio = (page.ToAudio as NonNullable<SoundPage["ToAudio"]>)();
  for (const [first, voices, , format] of tunes) {
    useShippedPrograms(first);
    toAudio.add(first, voices, format);
  }
  let tune = 0;
  conf.ac = request.context;
  conf.errmsg = (message) => {
    if (current === entry) {
      request.onError(message);
    }
  };
  conf.onnote = (offset, on) => {
    if (current !== entry) {
      return;
    }
    // The player counts in the text it read, which starts with the default program line the drawing has not.
    const drawnOffset = offset - DEFAULT_PROGRAM_LINE.length;
    for (const note of request.root.querySelectorAll(`[data-abc-music-note="${drawnOffset}"]`)) {
      note.classList.toggle(NOTE_ON, on);
    }
  };
  conf.onend = () => {
    if (current !== entry) {
      return;
    }
    tune += 1;
    if (tune < tunes.length) {
      player.play(tunes[tune]?.[0], null);
    } else {
      finish(entry);
    }
  };
  entry.started = true;
  player.play(tunes[0]?.[0], null);
  request.onStart();
}
