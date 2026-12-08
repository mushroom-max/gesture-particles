import type { ThemeId } from '../config';

export type AudioCue = 'chapter' | 'seal' | 'push' | 'swipe';

interface DroneNote {
  frequency: number;
  type: OscillatorType;
  gain: number;
}

interface DroneConfig {
  notes: readonly DroneNote[];
  cutoff: number;
  level: number;
}

const MUTE_STORAGE_KEY = 'gesture-particles:muted';
const MASTER_LEVEL = 0.55;

const DRONES: Record<ThemeId, DroneConfig> = {
  swords: {
    notes: [
      { frequency: 55, type: 'sine', gain: 0.7 },
      { frequency: 110, type: 'triangle', gain: 0.28 },
      { frequency: 164.81, type: 'sine', gain: 0.14 },
    ],
    cutoff: 440,
    level: 0.024,
  },
  revival: {
    notes: [
      { frequency: 196, type: 'sine', gain: 0.6 },
      { frequency: 293.66, type: 'triangle', gain: 0.3 },
      { frequency: 392, type: 'sine', gain: 0.18 },
    ],
    cutoff: 980,
    level: 0.018,
  },
  interstellar: {
    notes: [
      { frequency: 36.71, type: 'sine', gain: 0.75 },
      { frequency: 73.42, type: 'triangle', gain: 0.24 },
      { frequency: 110, type: 'sine', gain: 0.12 },
    ],
    cutoff: 280,
    level: 0.028,
  },
};

interface DroneVoice {
  gain: GainNode;
  oscillators: OscillatorNode[];
}

/**
 * 声音只做“空间与句读”，不做音乐表演：
 * 每一幕一条低频 drone，落印/前推/挥手给很短的提示音。
 * 全部懒加载，首次用户手势后才创建 AudioContext。
 */
export class AudioDirector {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private voice: DroneVoice | null = null;
  private act: ThemeId | null = null;
  private muted: boolean;

  constructor() {
    this.muted = readStoredMute();
  }

  get isMuted(): boolean {
    return this.muted;
  }

  /** 必须在用户手势里调用一次；之后 setAct 才会真正出声。 */
  unlock(): void {
    const context = this.ensureContext();

    if (!context) {
      return;
    }

    if (context.state === 'suspended') {
      void context.resume();
    }

    if (this.act && !this.voice) {
      this.startDrone(this.act);
    }
  }

  setAct(theme: ThemeId | null): void {
    this.act = theme;

    if (!this.context) {
      return;
    }

    this.stopDrone();
    if (theme) {
      this.startDrone(theme);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    writeStoredMute(muted);

    if (this.master && this.context) {
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(muted ? 0 : MASTER_LEVEL, now, 0.08);
    }
  }

  cue(cue: AudioCue): void {
    if (this.muted) {
      return;
    }

    const context = this.ensureContext();

    if (!context || !this.master) {
      return;
    }

    if (context.state === 'suspended') {
      void context.resume();
    }

    switch (cue) {
      case 'chapter':
        this.tone(220, 'sine', 0.018, 1.6);
        this.tone(660, 'sine', 0.008, 0.9, 0.06);
        break;
      case 'seal':
        this.tone(96, 'triangle', 0.05, 0.55);
        this.tone(192, 'square', 0.012, 0.24, 0.02);
        break;
      case 'push':
        this.tone(72, 'sine', 0.055, 0.4);
        break;
      case 'swipe':
        this.noise(0.26, 1200, 0.028);
        break;
    }
  }

  setSuspended(suspended: boolean): void {
    if (!this.context) {
      return;
    }

    if (suspended) {
      void this.context.suspend();
    } else {
      void this.context.resume();
    }
  }

  dispose(): void {
    this.stopDrone(0.05);

    if (this.context) {
      void this.context.close();
    }

    this.context = null;
    this.master = null;
  }

  private ensureContext(): AudioContext | null {
    if (this.context) {
      return this.context;
    }

    const Ctor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    if (!Ctor) {
      return null;
    }

    const context = new Ctor();
    const master = context.createGain();
    master.gain.value = this.muted ? 0 : MASTER_LEVEL;
    master.connect(context.destination);

    this.context = context;
    this.master = master;

    return context;
  }

  private startDrone(theme: ThemeId): void {
    const context = this.context;
    const master = this.master;

    if (!context || !master) {
      return;
    }

    const config = DRONES[theme];
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(config.level, now + 2.4);

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = config.cutoff;
    filter.Q.value = 0.5;

    gain.connect(filter);
    filter.connect(master);

    const oscillators: OscillatorNode[] = [];

    for (const note of config.notes) {
      const oscillator = context.createOscillator();
      const noteGain = context.createGain();
      oscillator.type = note.type;
      oscillator.frequency.value = note.frequency;
      noteGain.gain.value = note.gain;
      oscillator.connect(noteGain);
      noteGain.connect(gain);
      oscillator.start(now);
      oscillators.push(oscillator);
    }

    this.voice = { gain, oscillators };
  }

  private stopDrone(fadeSeconds = 0.7): void {
    const context = this.context;
    const voice = this.voice;

    if (!context || !voice) {
      return;
    }

    const now = context.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0.0001, now, fadeSeconds / 3);

    for (const oscillator of voice.oscillators) {
      oscillator.stop(now + fadeSeconds + 0.1);
    }

    this.voice = null;
  }

  private tone(
    frequency: number,
    type: OscillatorType,
    peak: number,
    duration: number,
    delay = 0,
  ): void {
    const context = this.context;
    const master = this.master;

    if (!context || !master) {
      return;
    }

    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.1);
  }

  private noise(duration: number, cutoff: number, peak: number): void {
    const context = this.context;
    const master = this.master;

    if (!context || !master) {
      return;
    }

    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i += 1) {
      const decay = 1 - i / length;
      data[i] = (Math.random() * 2 - 1) * decay * decay;
    }

    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const now = context.currentTime;

    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    filter.Q.value = 0.9;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + duration + 0.05);
  }
}

function readStoredMute(): boolean {
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredMute(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // 存不下就只影响本次会话。
  }
}
