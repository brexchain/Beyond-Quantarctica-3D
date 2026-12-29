/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Lightweight Web Audio synthesizer for kid-friendly arcade feedback:
 * coin combo plinks, laser pews, rainbow missile whooshes, cartoon pops,
 * upgrades, and Rainbow Crown restoration fanfare. Zero external audio assets.
 */
class AdventureAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private coinStreak = 0;
  private lastCoinTs = 0;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playCoin(): void {
    const now = performance.now();
    if (now - this.lastCoinTs < 1400) {
      this.coinStreak = Math.min(8, this.coinStreak + 1);
    } else {
      this.coinStreak = 0;
    }
    this.lastCoinTs = now;
    const base = 780 + this.coinStreak * 55;
    this.tone(base, base * 1.32, 0.11, 'sine', 0.09);
  }

  public playGem(): void {
    this.tone(660, 880, 0.12, 'triangle', 0.09, 0);
    this.tone(990, 1320, 0.16, 'sine', 0.09, 0.06);
  }

  public playShard(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => this.tone(f, f * 1.01, 0.24, 'triangle', 0.1, i * 0.07));
  }

  public playLaser(): void {
    this.tone(920, 260, 0.1, 'sawtooth', 0.045);
    this.tone(620, 190, 0.08, 'triangle', 0.04, 0.01);
  }

  public playMissile(): void {
    this.tone(240, 680, 0.22, 'triangle', 0.075);
    this.tone(540, 1120, 0.24, 'sine', 0.055, 0.05);
  }

  public playLock(): void {
    this.tone(1180, 1480, 0.06, 'sine', 0.04);
  }

  public playEnemyPop(): void {
    this.tone(420, 110, 0.16, 'square', 0.06);
    this.tone(680, 960, 0.12, 'sine', 0.07, 0.06);
  }

  public playPlayerHit(): void {
    this.tone(180, 85, 0.2, 'sawtooth', 0.09);
  }

  public playHeal(): void {
    this.tone(440, 660, 0.14, 'sine', 0.08);
    this.tone(660, 880, 0.16, 'sine', 0.08, 0.08);
  }

  public playUpgrade(): void {
    this.tone(523.25, 659.25, 0.12, 'triangle', 0.09, 0);
    this.tone(659.25, 783.99, 0.12, 'triangle', 0.09, 0.07);
    this.tone(1046.5, 1046.5, 0.24, 'sine', 0.1, 0.14);
  }

  public playBossVictory(): void {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => this.tone(f, f * 1.015, 0.3, 'triangle', 0.11, i * 0.08));
  }

  public playCrownFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, i) => this.tone(f, f, 0.35, 'triangle', 0.12, i * 0.095));
  }
}

export const adventureAudio = new AdventureAudioEngine();
