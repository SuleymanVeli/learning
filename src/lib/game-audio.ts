// Oyun səsləri: Web Audio API ilə kodda yaradılan orijinal musiqi və effektlər.
// Heç bir audio faylı yüklənmir. Brauzerlər səsi yalnız istifadəçi toxunuşundan
// sonra açmağa icazə verir; buna görə ilk klikdə kontekst "oyandırılır".

export type MusicTrack = "lobby" | "question";
export type SfxName =
  | "select"
  | "submit"
  | "tick"
  | "tickUrgent"
  | "timeUp"
  | "reveal"
  | "correct"
  | "incorrect"
  | "whoosh"
  | "fanfare"
  | "pop";

export interface SoundSettings {
  music: boolean;
  sfx: boolean;
  /** Brauzer səsi hələ açmayıb (istifadəçi toxunuşu gözlənilir). */
  blocked: boolean;
}

const STORAGE_KEY = "bebras-game-sound";
const DEFAULT_SETTINGS: SoundSettings = { music: true, sfx: true, blocked: true };
const UNLOCK_EVENTS = ["pointerdown", "pointerup", "click", "touchend", "keydown"] as const;

const midiToFreq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private settings: SoundSettings = DEFAULT_SETTINGS;
  private listeners = new Set<() => void>();
  private loaded = false;

  // Musiqi sekvensoru
  private track: MusicTrack | null = null;
  private urgent = false;
  private step = 0;
  private nextStepTime = 0;
  private schedulerId: number | null = null;

  /* ------------------------------------------------------------ settings */

  getSettings = (): SoundSettings => {
    this.loadSettings();
    return this.settings;
  };

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private notify() {
    this.listeners.forEach((listener) => listener());
  }

  private setBlocked(blocked: boolean) {
    if (this.settings.blocked === blocked) return;
    this.settings = { ...this.settings, blocked };
    this.notify();
  }

  setSettings(next: Partial<Omit<SoundSettings, "blocked">>) {
    this.loadSettings();
    this.settings = { ...this.settings, ...next };
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ music: this.settings.music, sfx: this.settings.sfx }),
      );
    } catch {
      // localStorage əlçatan deyilsə, seçim yalnız bu səhifədə qalır.
    }
    this.applyVolumes();
    this.notify();
    this.unlock();
  }

  private loadSettings() {
    if (this.loaded || typeof window === "undefined") return;
    this.loaded = true;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<SoundSettings>;
        this.settings = {
          ...DEFAULT_SETTINGS,
          music: saved.music !== false,
          sfx: saved.sfx !== false,
        };
      }
    } catch {
      this.settings = DEFAULT_SETTINGS;
    }
  }

  /* ------------------------------------------------------------ context */

  private ensureContext() {
    if (typeof window === "undefined") return null;
    if (this.ctx) return this.ctx;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    this.loadSettings();
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);

    // Musiqi bir az yumşaq səslənsin deyə alçaq tezlik filtrindən keçir.
    const musicFilter = ctx.createBiquadFilter();
    musicFilter.type = "lowpass";
    musicFilter.frequency.value = 2600;
    musicFilter.connect(master);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(musicFilter);

    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(master);

    const length = ctx.sampleRate;
    this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;

    this.ctx = ctx;
    this.applyVolumes();

    ctx.onstatechange = () => this.setBlocked(ctx.state !== "running");
    this.setBlocked(ctx.state !== "running");
    const unlock = () => this.unlock();
    UNLOCK_EVENTS.forEach((event) =>
      window.addEventListener(event, unlock, { passive: true }),
    );
    return ctx;
  }

  /** İstifadəçi toxunuşu zamanı çağırılır ki, brauzer səsi açsın. */
  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // iPhone: səssiz rejim düyməsində də səs çalınsın.
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) {
      try {
        nav.audioSession.type = "playback";
      } catch {
        // dəstəklənmir
      }
    }
    if (ctx.state === "running") return;
    // iOS Safari üçün: jest zamanı səssiz bufer başlatmaq konteksti "oyadır".
    try {
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      silent.connect(ctx.destination);
      silent.start(0);
    } catch {
      // əhəmiyyətsiz
    }
    void ctx.resume().then(() => this.setBlocked(ctx.state !== "running"));
  }

  private applyVolumes() {
    if (!this.ctx || !this.musicBus || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(this.settings.music ? 0.55 : 0, now, 0.15);
    this.sfxBus.gain.setTargetAtTime(this.settings.sfx ? 1 : 0, now, 0.05);
  }

  /* ------------------------------------------------------------ primitives */

  private tone(
    bus: GainNode,
    freq: number,
    start: number,
    duration: number,
    {
      type = "triangle",
      gain = 0.2,
      attack = 0.005,
      endFreq,
    }: { type?: OscillatorType; gain?: number; attack?: number; endFreq?: number } = {},
  ) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env).connect(bus);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  private noise(
    bus: GainNode,
    start: number,
    duration: number,
    {
      gain = 0.1,
      filter = "highpass",
      freq = 6000,
      endFreq,
      fadeIn = false,
    }: {
      gain?: number;
      filter?: BiquadFilterType;
      freq?: number;
      endFreq?: number;
      fadeIn?: boolean;
    } = {},
  ) {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const biquad = ctx.createBiquadFilter();
    biquad.type = filter;
    biquad.frequency.setValueAtTime(freq, start);
    if (endFreq) biquad.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    const env = ctx.createGain();
    if (fadeIn) {
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(gain, start + duration * 0.9);
      env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    } else {
      env.gain.setValueAtTime(gain, start);
      env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    }
    source.connect(biquad).connect(env).connect(bus);
    source.start(start);
    source.stop(start + duration + 0.05);
  }

  private kick(bus: GainNode, start: number, gain = 0.5) {
    this.tone(bus, 150, start, 0.22, { type: "sine", gain, endFreq: 42 });
  }

  /* ------------------------------------------------------------ sfx */

  play(name: SfxName) {
    this.loadSettings();
    if (!this.settings.sfx) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    if (ctx.state !== "running") {
      // Kontekst asinxron açılır: açılan kimi effekti çalırıq (atmırıq).
      void ctx.resume().then(() => {
        if (ctx.state === "running") this.render(name);
      });
      return;
    }
    this.render(name);
  }

  private render(name: SfxName) {
    const ctx = this.ctx!;
    const bus = this.sfxBus!;
    const t = ctx.currentTime + 0.01;

    switch (name) {
      case "select":
        this.tone(bus, 880, t, 0.07, { type: "sine", gain: 0.15 });
        break;
      case "pop":
        this.tone(bus, 520, t, 0.09, { type: "sine", gain: 0.18, endFreq: 900 });
        break;
      case "submit":
        this.tone(bus, 523.25, t, 0.1, { type: "triangle", gain: 0.2 });
        this.tone(bus, 783.99, t + 0.08, 0.16, { type: "triangle", gain: 0.2 });
        break;
      case "tick":
        this.tone(bus, 1250, t, 0.05, { type: "sine", gain: 0.18 });
        break;
      case "tickUrgent":
        this.tone(bus, 1650, t, 0.07, { type: "square", gain: 0.12 });
        break;
      case "timeUp":
        this.tone(bus, 110, t, 1.6, { type: "sine", gain: 0.45 });
        this.tone(bus, 220.5, t, 1.2, { type: "sine", gain: 0.2 });
        this.tone(bus, 331, t, 0.8, { type: "triangle", gain: 0.08 });
        break;
      case "reveal":
        this.noise(bus, t, 0.9, { gain: 0.25, filter: "bandpass", freq: 1800, fadeIn: true });
        for (let hit = 0; hit < 12; hit += 1) {
          this.tone(bus, 180, t + hit * 0.07, 0.06, { type: "triangle", gain: 0.05 + hit * 0.01 });
        }
        this.kick(bus, t + 0.9, 0.6);
        this.noise(bus, t + 0.9, 1.2, { gain: 0.22, filter: "highpass", freq: 5000 });
        break;
      case "correct":
        [72, 76, 79, 84].forEach((midi, index) =>
          this.tone(bus, midiToFreq(midi), t + index * 0.08, 0.35, {
            type: "triangle",
            gain: 0.22,
          }),
        );
        break;
      case "incorrect":
        this.tone(bus, 311.13, t, 0.22, { type: "square", gain: 0.1 });
        this.tone(bus, 233.08, t + 0.2, 0.4, { type: "square", gain: 0.1, endFreq: 200 });
        break;
      case "whoosh":
        this.noise(bus, t, 0.6, { gain: 0.25, filter: "bandpass", freq: 400, endFreq: 6000 });
        break;
      case "fanfare": {
        const notes: [number, number, number][] = [
          [67, 0, 0.14],
          [67, 0.15, 0.14],
          [67, 0.3, 0.14],
          [72, 0.45, 0.5],
          [76, 0.98, 0.18],
          [79, 1.18, 0.9],
        ];
        notes.forEach(([midi, offset, duration]) => {
          this.tone(bus, midiToFreq(midi), t + offset, duration, { type: "sawtooth", gain: 0.09 });
          this.tone(bus, midiToFreq(midi - 12), t + offset, duration, { type: "triangle", gain: 0.12 });
        });
        [60, 64, 67, 72].forEach((midi) =>
          this.tone(bus, midiToFreq(midi), t + 1.18, 1.6, { type: "triangle", gain: 0.08 }),
        );
        this.kick(bus, t + 0.45);
        this.kick(bus, t + 1.18);
        this.noise(bus, t + 1.18, 1.4, { gain: 0.15, freq: 6000 });
        break;
      }
    }
  }

  /* ------------------------------------------------------------ music */

  setMusic(track: MusicTrack | null, urgent = false) {
    this.urgent = urgent;
    if (track === this.track) return;
    this.track = track;
    if (!track) {
      this.stopScheduler();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.step = 0;
    this.nextStepTime = ctx.currentTime + 0.1;
    if (this.schedulerId === null) {
      this.schedulerId = window.setInterval(() => this.schedule(), 25);
    }
  }

  private stopScheduler() {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.track) return;
    if (ctx.state !== "running") {
      // Səs hələ açılmayıb: vaxtı irəli çəkirik ki, açılanda notlar yığılıb gəlməsin.
      this.nextStepTime = ctx.currentTime + 0.1;
      return;
    }
    const bpm = this.track === "lobby" ? 98 : this.urgent ? 164 : 132;
    const stepLength = 60 / bpm / 4;
    while (this.nextStepTime < ctx.currentTime + 0.12) {
      if (this.track === "lobby") this.lobbyStep(this.step, this.nextStepTime, stepLength);
      else this.questionStep(this.step, this.nextStepTime, stepLength);
      this.nextStepTime += stepLength;
      this.step = (this.step + 1) % 64;
    }
  }

  /** Sakit gözləmə musiqisi: C – Am – F – G arpecio. */
  private lobbyStep(step: number, t: number, len: number) {
    const bus = this.musicBus!;
    const bar = Math.floor(step / 16);
    const pos = step % 16;
    const chords = [
      { root: 48, third: 4 },
      { root: 45, third: 3 },
      { root: 41, third: 4 },
      { root: 43, third: 4 },
    ];
    const { root, third } = chords[bar];
    if (pos === 0 || pos === 8) {
      this.tone(bus, midiToFreq(root - 12), t, len * 7, { type: "triangle", gain: 0.22 });
    }
    if (pos % 2 === 0) {
      const pattern = [0, third, 7, 12, 7, third, 12, 7 + 12];
      const interval = pattern[(pos / 2) % pattern.length];
      this.tone(bus, midiToFreq(root + 24 + interval), t, len * 2.4, {
        type: "sine",
        gain: 0.09,
      });
    }
    if (pos === 4 || pos === 12) this.noise(bus, t, 0.05, { gain: 0.025, freq: 8000 });
    if (pos === 14 && bar === 3) {
      this.tone(bus, midiToFreq(root + 36 + 7), t, len * 2, { type: "sine", gain: 0.05 });
    }
  }

  /** Sual zamanı ritmik musiqi: Am – F – C – G, son saniyələrdə sürətlənir. */
  private questionStep(step: number, t: number, len: number) {
    const bus = this.musicBus!;
    const bar = Math.floor(step / 16);
    const pos = step % 16;
    const chords = [
      { root: 45, third: 3 },
      { root: 41, third: 4 },
      { root: 48, third: 4 },
      { root: 43, third: 4 },
    ];
    const { root, third } = chords[bar];
    const lift = this.urgent ? 2 : 0;

    if (pos % 4 === 0) this.kick(bus, t, 0.42);
    if (pos === 4 || pos === 12) {
      this.noise(bus, t, 0.12, { gain: 0.1, filter: "bandpass", freq: 1800 });
    }
    if (pos % 2 === 1 || this.urgent) this.noise(bus, t, 0.03, { gain: 0.035, freq: 9000 });
    if (pos % 2 === 0) {
      this.tone(bus, midiToFreq(root - 12 + lift), t, len * 1.6, { type: "triangle", gain: 0.24 });
    }
    const arp = [0, third, 7, 12];
    this.tone(bus, midiToFreq(root + 12 + lift + arp[pos % 4]), t, len * 0.9, {
      type: "square",
      gain: 0.035,
    });
    if (pos === 0 || pos === 6 || pos === 10) {
      this.tone(bus, midiToFreq(root + 24 + lift + arp[(bar + pos) % 4]), t, len * 3, {
        type: "triangle",
        gain: 0.07,
      });
    }
  }
}

export const gameAudio = new GameAudioEngine();
