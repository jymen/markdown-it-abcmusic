import { drawBlockHtml, pageWindow } from "./browserEngine.js";
import { buttonHtml } from "./interactiveMarkup.js";
import { type MarkdownItAbcMusicOptions, type ResolvedOptions, resolveOptions, WORDS } from "./options.js";

/**
 * Live mode and Play in the browser, loaded by `activate` only when the page holds such a block. Works on the static
 * markup of interactiveMarkup.ts, whoever wrote it (Node or this page's `md.render`): no `eval`, no inline event
 * attribute, listeners only. The player itself (sound.ts) is loaded the first time Play is pressed.
 */

type Sound = typeof import("./sound.js");
let soundModule: Promise<Sound> | null = null;
const loadSound = (): Promise<Sound> => {
  soundModule ??= import("./sound.js");
  soundModule.catch(() => {
    soundModule = null;
  });
  return soundModule;
};

let audioContext: AudioContext | null = null;

/**
 * The page's audio context, made (or resumed) inside the click that asked for sound, and a silent sample started at
 * once: browsers that wait for a user gesture (Safari, iOS) then let the music start later, once loaded. Null when
 * the browser has no Web Audio.
 */
function unlockAudio(): AudioContext | null {
  const page = pageWindow() as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Context = page.AudioContext ?? page.webkitAudioContext;
  if (!Context) {
    return null;
  }
  try {
    audioContext ??= new Context();
    if (audioContext.state === "suspended") {
      void audioContext.resume();
    }
    const source = audioContext.createBufferSource();
    source.buffer = audioContext.createBuffer(1, 1, 22050);
    source.connect(audioContext.destination);
    source.start(0);
  } catch {
    // A context that cannot start a sample still plays once resumed.
  }
  return audioContext;
}

let editors = 0;
const REDRAW_DELAY = 250;

/** One live or Play block. */
class InteractiveBlock {
  private text: string;
  private drawn: boolean;
  private editor: HTMLElement | null = null;
  private textarea: HTMLTextAreaElement | null = null;
  private resetButton: HTMLButtonElement | null = null;
  private status: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private drawing = 0;
  private sound: "idle" | "loading" | "playing" = "idle";

  constructor(
    private readonly root: HTMLElement,
    private readonly original: string,
    private readonly options: ResolvedOptions,
  ) {
    this.text = original;
    this.drawn = this.view()?.classList.contains("abc-music--error") === false;
  }

  private get words() {
    return WORDS[this.options.lang];
  }

  private view(): HTMLElement | null {
    return this.root.querySelector<HTMLElement>(":scope > .abc-music");
  }

  private button(action: string): HTMLButtonElement | null {
    return this.root.querySelector<HTMLButtonElement>(
      `:scope > .abc-music__controls > [data-abc-music-action="${action}"]`,
    );
  }

  attach(): void {
    const controls = this.root.querySelector<HTMLElement>(":scope > .abc-music__controls");
    if (!controls) {
      return;
    }
    this.button("play")?.addEventListener("click", () => this.togglePlay());
    this.button("edit")?.addEventListener("click", () => this.toggleEditor());
    if (this.options.live) {
      this.root.classList.add("abc-music-block--live");
      // A mouse convenience; the Edit button is the way in for keyboards and screen readers.
      this.root.addEventListener("click", (event) => this.clickedDrawing(event));
    }
    controls.hidden = false;
  }

  private clickedDrawing(event: MouseEvent): void {
    const target = event.target as Element | null;
    const view = this.view();
    if (!(target && view?.contains(target)) || target.closest("a, button, textarea")) {
      return;
    }
    const selection = pageWindow().getSelection();
    if (selection && !selection.isCollapsed) {
      return;
    }
    this.openEditor();
  }

  // --- live mode ---

  private toggleEditor(): void {
    if (this.editor && !this.editor.hidden) {
      this.closeEditor();
    } else {
      this.openEditor();
    }
  }

  private openEditor(): void {
    const edit = this.button("edit");
    if (!this.editor) {
      this.editor = this.buildEditor();
      this.root.append(this.editor);
    }
    this.editor.hidden = false;
    edit?.setAttribute("aria-expanded", "true");
    this.textarea?.focus();
  }

  private closeEditor(): void {
    if (!this.editor) {
      return;
    }
    const hadFocus = this.editor.contains(document.activeElement);
    this.editor.hidden = true;
    const edit = this.button("edit");
    edit?.setAttribute("aria-expanded", "false");
    if (hadFocus) {
      edit?.focus();
    }
  }

  private buildEditor(): HTMLElement {
    editors += 1;
    const id = `abc-music-editor-${editors}`;
    const editor = document.createElement("div");
    editor.className = "abc-music__editor";
    editor.id = id;
    const label = document.createElement("label");
    label.htmlFor = `${id}-abc`;
    label.textContent = this.words.abcLabel;
    const textarea = document.createElement("textarea");
    textarea.id = `${id}-abc`;
    textarea.spellcheck = false;
    textarea.setAttribute("autocapitalize", "off");
    textarea.setAttribute("autocomplete", "off");
    textarea.setAttribute("aria-describedby", `${id}-hint`);
    textarea.rows = Math.min(16, Math.max(4, this.text.split("\n").length + 1));
    textarea.value = this.text;
    textarea.addEventListener("input", () => this.edited());
    textarea.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        this.closeEditor();
      }
    });
    const hint = document.createElement("p");
    hint.className = "abc-music__hint";
    hint.id = `${id}-hint`;
    hint.textContent = this.words.editHint;
    const actions = document.createElement("div");
    actions.className = "abc-music__controls";
    actions.innerHTML = buttonHtml("reset", this.words.reset, " disabled");
    const reset = actions.querySelector("button") as HTMLButtonElement;
    reset.addEventListener("click", () => this.reset());
    const status = document.createElement("p");
    status.className = "abc-music__status";
    status.setAttribute("role", "status");
    editor.append(label, textarea, hint, actions, status);
    this.button("edit")?.setAttribute("aria-controls", id);
    this.textarea = textarea;
    this.resetButton = reset;
    this.status = status;
    return editor;
  }

  private edited(): void {
    this.text = this.textarea?.value ?? this.original;
    if (this.resetButton) {
      this.resetButton.disabled = this.text === this.original;
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.redraw(), REDRAW_DELAY);
  }

  private reset(): void {
    if (this.textarea) {
      this.textarea.value = this.original;
      this.textarea.focus();
    }
    this.text = this.original;
    if (this.resetButton) {
      this.resetButton.disabled = true;
    }
    clearTimeout(this.timer);
    void this.redraw();
  }

  /** Draws the text as it stands into the block; a later call wins over one still drawing. */
  async redraw(): Promise<void> {
    this.drawing += 1;
    const drawing = this.drawing;
    await this.stopSound();
    const { html, drawn } = await drawBlockHtml(this.text, this.options, false);
    const view = this.view();
    if (drawing !== this.drawing || !view) {
      return;
    }
    view.outerHTML = html;
    if (drawn !== this.drawn && this.status) {
      this.status.textContent = drawn ? this.words.redrawn : this.words.failedHeading;
    }
    this.drawn = drawn;
    const play = this.button("play");
    if (play) {
      play.disabled = !drawn;
    }
  }

  // --- Play ---

  private setSound(state: "idle" | "loading" | "playing"): void {
    this.sound = state;
    const play = this.button("play");
    if (!play) {
      return;
    }
    const words = this.words;
    play.textContent = state === "idle" ? words.play : state === "loading" ? words.loading : words.stop;
    if (state === "loading") {
      play.setAttribute("aria-busy", "true");
    } else {
      play.removeAttribute("aria-busy");
    }
    play.disabled = state === "idle" && !this.drawn;
    if (state === "idle") {
      for (const note of this.root.querySelectorAll(".abc-music__note--on")) {
        note.classList.remove("abc-music__note--on");
      }
    }
  }

  /** Stops this block's music, or its loading: the button is back to Play at once. */
  private async stopSound(): Promise<void> {
    if (this.sound === "idle") {
      return;
    }
    this.setSound("idle");
    if (soundModule) {
      (await soundModule).stop(this.root);
    }
  }

  private togglePlay(): void {
    if (this.sound !== "idle") {
      void this.stopSound();
      return;
    }
    const context = unlockAudio();
    if (!context) {
      this.say(this.words.noSound);
      return;
    }
    this.setSound("loading");
    loadSound().then(
      (sound) => {
        // Stopped while the player loaded.
        if (this.sound !== "loading") {
          return;
        }
        return sound.play({
          root: this.root,
          abc: this.text,
          options: this.options,
          context,
          onStart: () => this.setSound("playing"),
          onEnd: () => this.setSound("idle"),
          onError: () => this.say(this.words.soundFailed),
        });
      },
      () => {
        this.setSound("idle");
        this.say(this.words.soundFailed);
      },
    );
  }

  /** A message in the block: in the editor's status line when it is open, else under the buttons. */
  private say(message: string): void {
    let status = this.status;
    if (!status || this.editor?.hidden !== false) {
      status = this.root.querySelector<HTMLElement>(":scope > .abc-music__status");
      if (!status) {
        status = document.createElement("p");
        status.className = "abc-music__status";
        status.setAttribute("role", "status");
        this.root.querySelector(":scope > .abc-music__controls")?.after(status);
      }
    }
    status.textContent = message;
  }
}

/** The options a block's data attribute may carry: drawing only, never a script address. */
const DRAWING_OPTION_KEYS = ["staffWidth", "scale", "fonts", "transpose", "lang", "openInApp", "live", "play"] as const;

/**
 * Activates one block written by interactiveMarkup.ts: reads its ABC and options back, shows its buttons and gives
 * them their behaviour. False when the block is already active or its data cannot be read.
 */
export function attachBlock(root: HTMLElement, abc2svgUrl: string | null): boolean {
  if (root.dataset.abcMusicActive !== undefined) {
    return false;
  }
  let options: ResolvedOptions;
  try {
    // Only drawing options come from the page: where abc2svg's scripts load from is the host's own argument, never
    // a data attribute, which markdown with raw HTML could forge (automated review, 2026-12-27).
    const given = JSON.parse(root.dataset.abcMusicOptions ?? "{}") as Record<string, unknown>;
    const drawing: MarkdownItAbcMusicOptions = {};
    for (const key of DRAWING_OPTION_KEYS) {
      if (key in given) {
        Object.assign(drawing, { [key]: given[key] });
      }
    }
    options = resolveOptions({ ...drawing, ...(abc2svgUrl ? { abc2svgUrl } : {}) });
  } catch {
    return false;
  }
  root.dataset.abcMusicActive = "";
  new InteractiveBlock(root, root.dataset.abcMusicAbc ?? "", options).attach();
  return true;
}
