class SoundEngine2D {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume = 0.14,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio context autoplay limits gracefully
    }
  }

  public playJump() {
    this.playTone(220, 560, 0.14, 'square', 0.09);
  }

  public playCoin() {
    this.playTone(680, 920, 0.08, 'sine', 0.13, 0);
    this.playTone(980, 1340, 0.14, 'sine', 0.12, 0.06);
  }

  public playBounce() {
    this.playTone(180, 740, 0.2, 'triangle', 0.15);
  }

  public playShoot() {
    this.playTone(540, 160, 0.09, 'sawtooth', 0.08);
  }

  public playHit() {
    this.playTone(190, 65, 0.22, 'sawtooth', 0.16);
  }

  public playBreak() {
    this.playTone(320, 95, 0.12, 'square', 0.11);
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.16, 'triangle', 0.14, idx * 0.09);
    });
  }

  public playGameOver() {
    const notes = [360, 310, 260, 180];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 0.94, 0.18, 'sawtooth', 0.11, idx * 0.11);
    });
  }
}

export const soundEngine = new SoundEngine2D();
