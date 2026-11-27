import type { AudioMetrics, AudioSourceType } from '../types/stage';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private objectUrl: string | null = null;

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;

  private synthTimer: number | null = null;
  private synthStep = 0;
  private currentBpm = 128;

  private source: AudioSourceType = 'none';
  private isPlaying = false;
  private trackName = '';

  // Smoothed metrics
  private smoothBass = 0;
  private smoothMid = 0;
  private smoothHigh = 0;
  private beatPulse = 0;
  private prevBass = 0;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.72;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setBpm(bpm: number) {
    this.currentBpm = Math.max(60, Math.min(180, bpm));
    if (this.source === 'synth' && this.isPlaying) {
      this.restartSynthScheduler();
    }
  }

  public stopAll() {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }

    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }

    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }

    if (this.masterGain && this.ctx && this.analyser) {
      try {
        this.analyser.disconnect();
        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
      } catch {
        // ignore reconnect errors
      }
    }

    this.source = 'none';
    this.isPlaying = false;
    this.trackName = '';
  }

  public startSynthBeat(bpm = 128) {
    this.stopAll();
    this.ensureContext();
    this.currentBpm = bpm;
    this.source = 'synth';
    this.isPlaying = true;
    this.trackName = 'Built-in Festival Synth Beat';
    this.synthStep = 0;
    this.restartSynthScheduler();
  }

  private restartSynthScheduler() {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
    }
    const stepMs = (60 / this.currentBpm / 4) * 1000; // 16th notes
    this.triggerSynthStep();
    this.synthTimer = window.setInterval(() => {
      if (this.isPlaying && this.source === 'synth') {
        this.triggerSynthStep();
      }
    }, stepMs);
  }

  private triggerSynthStep() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const step = this.synthStep % 16;
    this.synthStep++;

    // 1. Punchy 4-on-the-floor Kick (steps 0, 4, 8, 12)
    if (step % 4 === 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      gain.gain.setValueAtTime(0.95, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    }

    // 2. Rolling Off-beat Acid Bassline
    const bassNotes = [55, 55, 65.41, 55, 73.42, 55, 82.41, 61.74];
    if (step % 2 === 1 || step === 2 || step === 10) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const freq = bassNotes[Math.floor(step / 2) % bassNotes.length];
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.Q.value = 5.5;
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.14);

      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    // 3. Crisp Hi-Hat (offbeats + 16th ghost)
    if (step % 4 === 2 || step === 7 || step === 15) {
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.06);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6500;

      const gain = this.ctx.createGain();
      const amp = step % 4 === 2 ? 0.24 : 0.11;
      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      noise.connect(hp);
      hp.connect(gain);
      gain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.06);
    }

    // 4. Trance/Festival Arp Stab on select steps
    const arpScale = [220, 261.63, 329.63, 392.0, 440, 523.25];
    if (step === 0 || step === 3 || step === 6 || step === 10 || step === 12 || step === 14) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const note = arpScale[(step + Math.floor(this.synthStep / 16)) % arpScale.length];
      osc.frequency.setValueAtTime(note, now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  public async loadAudioFile(file: File): Promise<string> {
    this.stopAll();
    this.ensureContext();
    if (!this.ctx || !this.masterGain) throw new Error('AudioContext unavailable');

    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }

    this.objectUrl = URL.createObjectURL(file);

    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.loop = true;
      this.audioEl.crossOrigin = 'anonymous';
      this.mediaSource = this.ctx.createMediaElementSource(this.audioEl);
      this.mediaSource.connect(this.masterGain);
    }

    this.audioEl.src = this.objectUrl;
    await this.audioEl.play();

    this.source = 'file';
    this.isPlaying = true;
    this.trackName = file.name;
    return file.name;
  }

  public async startMicrophone(): Promise<void> {
    this.stopAll();
    this.ensureContext();
    if (!this.ctx || !this.analyser) throw new Error('AudioContext unavailable');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Microphone API is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: true,
      },
    });

    this.micStream = stream;
    this.micSource = this.ctx.createMediaStreamSource(stream);

    // Disconnect destination so mic does not feed back through speakers
    try {
      this.analyser.disconnect();
    } catch {
      // ignore
    }
    this.micSource.connect(this.analyser);

    this.source = 'mic';
    this.isPlaying = true;
    this.trackName = 'Live Microphone Input';
  }

  public togglePlayPause(): boolean {
    if (this.source === 'none') {
      this.startSynthBeat(this.currentBpm);
      return true;
    }

    if (this.source === 'synth') {
      this.isPlaying = !this.isPlaying;
      if (this.isPlaying) {
        this.ensureContext();
        this.restartSynthScheduler();
      } else if (this.synthTimer !== null) {
        window.clearInterval(this.synthTimer);
        this.synthTimer = null;
      }
      return this.isPlaying;
    }

    if (this.source === 'file' && this.audioEl) {
      if (this.isPlaying) {
        this.audioEl.pause();
        this.isPlaying = false;
      } else {
        this.ensureContext();
        void this.audioEl.play();
        this.isPlaying = true;
      }
      return this.isPlaying;
    }

    if (this.source === 'mic') {
      this.stopAll();
      return false;
    }

    return this.isPlaying;
  }

  public getSource(): AudioSourceType {
    return this.source;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getTrackName(): string {
    return this.trackName;
  }

  public getMetrics(delta: number): AudioMetrics {
    if (!this.analyser || !this.freqData || !this.isPlaying || this.source === 'none') {
      const decay = Math.exp(-8 * delta);
      this.smoothBass *= decay;
      this.smoothMid *= decay;
      this.smoothHigh *= decay;
      this.beatPulse *= decay;
      return {
        bass: this.smoothBass,
        mid: this.smoothMid,
        high: this.smoothHigh,
        energy: 0,
        beatPulse: this.beatPulse,
      };
    }

    this.analyser.getByteFrequencyData(this.freqData);
    const len = this.freqData.length; // 256 bins

    // Bass: bins 0..6 (~20Hz - 550Hz), weighted towards sub-bass
    let bassSum = 0;
    for (let i = 0; i < 6; i++) bassSum += this.freqData[i];
    const rawBass = Math.min(1, (bassSum / (6 * 255)) * 1.35);

    // Mid: bins 6..32
    let midSum = 0;
    for (let i = 6; i < 32; i++) midSum += this.freqData[i];
    const rawMid = Math.min(1, (midSum / (26 * 255)) * 1.5);

    // High: bins 32..110
    let highSum = 0;
    for (let i = 32; i < Math.min(110, len); i++) highSum += this.freqData[i];
    const rawHigh = Math.min(1, (highSum / (78 * 255)) * 2.1);

    const alphaUp = 1 - Math.exp(-26 * delta);
    const alphaDown = 1 - Math.exp(-10 * delta);

    this.smoothBass += (rawBass - this.smoothBass) * (rawBass > this.smoothBass ? alphaUp : alphaDown);
    this.smoothMid += (rawMid - this.smoothMid) * (rawMid > this.smoothMid ? alphaUp : alphaDown);
    this.smoothHigh += (rawHigh - this.smoothHigh) * (rawHigh > this.smoothHigh ? alphaUp : alphaDown);

    // Transient beat detection on bass rise
    if (rawBass - this.prevBass > 0.12 && rawBass > 0.42) {
      this.beatPulse = Math.max(this.beatPulse, Math.min(1, rawBass * 1.15));
    } else {
      this.beatPulse *= Math.exp(-9 * delta);
    }
    this.prevBass = rawBass;

    const energy = this.smoothBass * 0.5 + this.smoothMid * 0.3 + this.smoothHigh * 0.2;

    return {
      bass: this.smoothBass,
      mid: this.smoothMid,
      high: this.smoothHigh,
      energy,
      beatPulse: this.beatPulse,
    };
  }

  public dispose() {
    this.stopAll();
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
