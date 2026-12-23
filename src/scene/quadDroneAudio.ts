import {
  computeExplosionAudioGain,
  computeSoundDelaySec,
} from './desertOutpostMath';

/**
 * Procedural Web Audio API synthesizer for the Quadcopter Attack Drone & realistic distance-delayed explosions.
 * Zero external audio files required; unlocks on first user gesture.
 */
export class QuadDroneAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private rotorOsc1: OscillatorNode | null = null;
  private rotorOsc2: OscillatorNode | null = null;
  private rotorFilter: BiquadFilterNode | null = null;
  private rotorGain: GainNode | null = null;
  private staticSource: AudioBufferSourceNode | null = null;
  private staticGain: GainNode | null = null;
  private enabled = true;
  private volume = 0.8;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? this.volume : 0;
        this.masterGain.connect(this.ctx.destination);
        this.createNoiseBuffer();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public setEnabled(enabled: boolean, volume = this.volume): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.enabled ? this.volume : 0,
        this.ctx.currentTime,
        0.04
      );
    }
    if (!this.enabled) {
      this.stopRotorBuzz();
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  /**
   * Short electronic confirmation chirp when launching the quadcopter drone.
   */
  public playLaunchBeep(): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.setValueAtTime(990, now + 0.06);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  /**
   * Continuous quadcopter rotor hum: two sawtooth oscillators (85Hz & 170Hz)
   * through a Lowpass filter modulated by flight speed.
   */
  public updateRotorBuzz(active: boolean, speedNorm: number, staticLevel = 0): void {
    if (!active || !this.enabled) {
      this.stopRotorBuzz();
      return;
    }
    this.unlock();
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    if (!this.rotorOsc1 || !this.rotorOsc2 || !this.rotorFilter || !this.rotorGain) {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc1.type = 'sawtooth';
      osc1.frequency.value = 85;
      osc2.type = 'sawtooth';
      osc2.frequency.value = 170;

      filter.type = 'lowpass';
      filter.frequency.value = 380;
      filter.Q.value = 1.6;

      gain.gain.value = 0.0001;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc1.start();
      osc2.start();

      this.rotorOsc1 = osc1;
      this.rotorOsc2 = osc2;
      this.rotorFilter = filter;
      this.rotorGain = gain;
    }

    const s = Math.max(0, Math.min(1, speedNorm));
    const now = this.ctx.currentTime;
    this.rotorOsc1.frequency.setTargetAtTime(85 + s * 68, now, 0.05);
    this.rotorOsc2.frequency.setTargetAtTime(170 + s * 136, now, 0.05);
    this.rotorFilter.frequency.setTargetAtTime(340 + s * 620, now, 0.06);
    this.rotorGain.gain.setTargetAtTime(0.055 + s * 0.065, now, 0.05);

    // Subtle radio static hiss when signal drops below 25%
    if (staticLevel > 0.02 && this.noiseBuffer) {
      if (!this.staticSource || !this.staticGain) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2400;
        bp.Q.value = 0.9;
        const sGain = this.ctx.createGain();
        sGain.gain.value = 0.0001;
        src.connect(bp);
        bp.connect(sGain);
        sGain.connect(this.masterGain);
        src.start();
        this.staticSource = src;
        this.staticGain = sGain;
      }
      this.staticGain.gain.setTargetAtTime(staticLevel * 0.06, now, 0.06);
    } else if (this.staticGain) {
      this.staticGain.gain.setTargetAtTime(0.0001, now, 0.06);
    }
  }

  public stopRotorBuzz(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.rotorGain) {
      try {
        this.rotorGain.gain.setTargetAtTime(0.0001, now, 0.03);
      } catch {
        // Ignore teardown edge cases
      }
    }
    if (this.staticGain) {
      try {
        this.staticGain.gain.setTargetAtTime(0.0001, now, 0.03);
      } catch {
        // Ignore teardown edge cases
      }
    }
  }

  /**
   * Realistic explosion: white noise filtered 750Hz -> 35Hz + deep 55Hz sine sub-bass,
   * delayed by speed of sound (distance / 343) and attenuated by distance from soldier.
   */
  public playExplosion(distanceMeters: number, intensity = 1): void {
    if (!this.enabled) return;
    this.unlock();
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.noiseBuffer ||
      this.ctx.state !== 'running'
    ) {
      return;
    }

    const delaySec = computeSoundDelaySec(distanceMeters);
    const atten = computeExplosionAudioGain(distanceMeters) * Math.max(0.3, intensity);
    const startAt = this.ctx.currentTime + delaySec;

    // 1. Noise roar sweeping Lowpass 750Hz -> 35Hz
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, startAt);
    filter.frequency.exponentialRampToValueAtTime(35, startAt + 1.35);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, startAt);
    nGain.gain.linearRampToValueAtTime(0.75 * atten, startAt + 0.025);
    nGain.gain.exponentialRampToValueAtTime(0.001, startAt + 1.45);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(startAt);
    src.stop(startAt + 1.5);

    // 2. Deep 55Hz sine sub-bass chest thump
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(55, startAt);
    sub.frequency.exponentialRampToValueAtTime(28, startAt + 0.65);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, startAt);
    sGain.gain.linearRampToValueAtTime(0.8 * atten, startAt + 0.02);
    sGain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.78);
    sub.connect(sGain);
    sGain.connect(this.masterGain);
    sub.start(startAt);
    sub.stop(startAt + 0.85);
  }

  public dispose(): void {
    this.stopRotorBuzz();
    try {
      this.rotorOsc1?.stop();
      this.rotorOsc2?.stop();
      this.staticSource?.stop();
    } catch {
      // Ignore
    }
    this.rotorOsc1 = null;
    this.rotorOsc2 = null;
    this.rotorFilter = null;
    this.rotorGain = null;
    this.staticSource = null;
    this.staticGain = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
