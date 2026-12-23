import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { ListenerApp } from '@sbos/providers';
import { Ears, SENSITIVITY, toWav, type Heard, type Sensitivity, type WakeBackground, type WakeEvent } from '@sbos/types';

/** After two claps you have this long to say the words. */
const CLAPS_COUNT_MS = 6_000;
/** Longer than in the page: the dashboard may still have to open. */
const QUESTION_MS = 15_000;
/** The dashboard picks up what was said within this time, or never. */
const FRESH_MS = 20_000;
const LOST_MS = 15_000;

interface Deps {
  hear(wav: Buffer, question: boolean, clapped: boolean): Promise<Heard>;
  paused(): boolean;
  openDashboard(): Promise<unknown>;
  /** The apps that may be shown full screen. */
  dashboardIds?(): Promise<string[]>;
  /** Absent in tests and on other computers. */
  app?: ListenerApp;
  /** Remembers that you switched it on. */
  file?: string;
}

/** Listens while the dashboard is closed. The sound comes from the menu bar app; only the current sentence is held, in memory. */
export class WakeListener {
  private on = false;
  private sensitivity: Sensitivity = 'normal';
  private clapsOnly = true;
  private fullscreen = true;
  private allowed = false;
  private ids: string[] = [];
  private ears?: Ears;
  private rate = 0;
  private clapsAt = 0;
  private openedAt = 0;
  private questionUntil = 0;
  private mic = 'asking';
  private seenAt = 0;
  private error?: string;
  private last?: string;
  private ding = false;
  private events: WakeEvent[] = [];
  private waiting = new Set<() => void>();
  private timer?: NodeJS.Timeout;

  constructor(private readonly deps: Deps) {
    if (!deps.app) return;
    if (deps.file && existsSync(deps.file)) {
      try {
        const saved = JSON.parse(readFileSync(deps.file, 'utf8')) as { sensitivity?: Sensitivity; clapsOnly?: boolean; fullscreen?: boolean };
        this.clapsOnly = saved.clapsOnly ?? true;
        this.fullscreen = saved.fullscreen ?? true;
        this.sensitivity = saved.sensitivity && saved.sensitivity in SENSITIVITY ? saved.sensitivity : 'normal';
        this.on = true;
      } catch {
        /* unreadable: stay off */
      }
    }
    // Starts it after a reboot, and again if it ever stops by itself.
    this.timer = setInterval(() => this.on && Date.now() - this.seenAt > LOST_MS && this.mic !== 'building' && void this.launch(), LOST_MS);
    this.timer.unref();
    if (this.on) void this.launch();
  }

  status(): WakeBackground {
    const seen = Date.now() - this.seenAt < LOST_MS;
    const state = !this.on ? 'off' : this.deps.paused() ? 'paused' : !seen || this.mic === 'asking' ? 'starting' : this.mic === 'denied' ? 'denied' : 'listening';
    return { possible: !!this.deps.app, state, sensitivity: this.sensitivity, clapsOnly: this.clapsOnly, fullscreen: this.fullscreen, allowed: this.allowed, last: this.on ? this.last : undefined, error: this.on ? this.error : undefined };
  }

  set(on: boolean, sensitivity?: Sensitivity, clapsOnly = this.clapsOnly, fullscreen = this.fullscreen): WakeBackground {
    if (on && !this.deps.app) throw Object.assign(new Error('Dit werkt alleen als Second Brain OS op een Mac draait.'), { status: 409 });
    if (sensitivity) this.sensitivity = sensitivity;
    this.clapsOnly = clapsOnly;
    this.fullscreen = fullscreen;
    if (this.ears) this.ears.sensitivity = this.sensitivity;
    const was = this.on;
    this.on = on;
    this.error = this.last = undefined;
    if (this.deps.file) {
      if (on) writeFileSync(this.deps.file, JSON.stringify({ sensitivity: this.sensitivity, clapsOnly, fullscreen }) + '\n');
      else rmSync(this.deps.file, { force: true });
    }
    if (on && !was) void this.launch();
    if (!on) this.forget();
    return this.status();
  }

  private async launch(): Promise<void> {
    this.mic = 'building';
    try {
      void this.deps.dashboardIds?.().then((ids) => (this.ids = ids));
      await this.deps.app!.open();
      this.error = undefined;
    } catch {
      this.error = 'Het luisterprogramma kon niet starten. Hiervoor zijn macOS 26 of nieuwer en de Command Line Tools van Apple nodig.';
    }
    if (this.mic === 'building') this.mic = 'asking';
  }

  private forget(): void {
    this.ears = undefined;
    this.clapsAt = this.questionUntil = 0;
  }

  /** A quarter of a second of sound from the menu bar app; the answer tells it what to do next. */
  stream(pcm: Buffer, rate: number, mic: string, version: string, allowed = false): { state: 'off' | 'paused' | 'listening' | 'question'; sound?: boolean; full?: string[] } {
    // An older build stops itself; the new one is then started.
    if (!this.on || version !== this.deps.app?.version) return { state: 'off' };
    this.seenAt = Date.now();
    this.allowed = allowed;
    const full = this.fullscreen && this.ids.length ? this.ids : undefined;
    this.mic = mic === 'ok' || mic === 'denied' ? mic : 'asking';
    if (this.deps.paused()) {
      this.forget();
      return { state: 'paused', full };
    }
    if (pcm.length > 1 && rate >= 8_000 && rate <= 192_000) {
      if (!this.ears || this.rate !== rate) {
        this.rate = rate;
        this.ears = new Ears(rate, { clap: () => (this.last = 'Eén klap gehoord.'), claps: () => this.clapped(), pair: () => this.pair(), speech: (s) => void this.sentence(s, rate) }, this.sensitivity);
      }
      const asking = Date.now() < this.questionUntil;
      this.ears.patience = asking ? 120 : 70;
      const sound = new Float32Array(pcm.length >> 1);
      for (let i = 0; i < sound.length; i++) sound[i] = pcm.readInt16LE(i * 2) / 32768;
      this.ears.push(sound);
    }
    const sound = this.ding || undefined;
    this.ding = false;
    return { state: Date.now() < this.questionUntil ? 'question' : 'listening', sound, full };
  }

  private pair(): void {
    if (!this.clapsOnly) return;
    this.openedAt = Date.now();
    this.last = 'Twee klappen gehoord.';
    this.tell({ target: 'claps' });
  }

  private clapped(): void {
    this.clapsAt = Date.now();
    this.last = 'Twee klappen gehoord. Zeg nu “Wake up Jarvis”.';
  }

  private async sentence(sound: Float32Array, rate: number): Promise<void> {
    const began = Date.now() - (sound.length / rate) * 1000;
    const asked = began < this.questionUntil;
    const clapped = this.clapsAt > 0 && began - this.clapsAt < CLAPS_COUNT_MS;
    try {
      const heard = await this.deps.hear(Buffer.from(await toWav(sound, rate).arrayBuffer()), asked, clapped);
      this.error = undefined;
      if (!this.on || this.deps.paused()) return;
      if (clapped && heard.wake === 'wakeup') {
        this.clapsAt = 0;
        this.last = '“Wake up Jarvis” gehoord.';
        return this.tell({ target: 'dashboard' });
      }
      // The claps already opened it.
      if (heard.wake === 'wakeup' && Date.now() - this.openedAt < 10_000) return;
      if (heard.wake === 'wakeup') return void (this.last = 'Ik hoorde “Wake up Jarvis”, maar geen twee klappen ervoor.');
      if (heard.wake === 'hey') this.last = '“Hey Jarvis” gehoord.';
      if (heard.text) {
        this.questionUntil = 0;
        return this.tell({ target: 'copilot', text: heard.text });
      }
      if (heard.wake === 'hey') {
        this.questionUntil = Date.now() + QUESTION_MS;
        this.ding = true;
        this.tell({ target: 'copilot' });
      }
    } catch (e) {
      this.error = (e as Error).message;
    }
  }

  private tell(event: Omit<WakeEvent, 'id'>): void {
    const id = Math.max(Date.now(), (this.events.at(-1)?.id ?? 0) + 1);
    this.events = [...this.events, { id, ...event }].slice(-5);
    this.release();
    void this.deps.openDashboard().catch(() => undefined);
  }

  private release(): void {
    for (const go of this.waiting) go();
    this.waiting.clear();
  }

  /** What was said after `after`. Waits until there is something, so the dashboard reacts at once. */
  async next(after: number, waitMs = 20_000): Promise<{ events: WakeEvent[]; background: WakeBackground }> {
    const fresh = () => this.events.filter((e) => e.id > after && Date.now() - e.id < FRESH_MS);
    if (!fresh().length && waitMs)
      await new Promise<void>((go) => {
        const t = setTimeout(go, waitMs);
        t.unref();
        this.waiting.add(() => (clearTimeout(t), go()));
      });
    return { events: fresh(), background: this.status() };
  }

  close(): void {
    clearInterval(this.timer);
    this.release();
  }
}
