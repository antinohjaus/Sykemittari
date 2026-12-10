class AudioAlertEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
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

  /**
   * Call inside a user interaction handler (button click) to unlock mobile AudioContext.
   */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  private playTone(
    freq: number,
    startTimeOffset: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.28
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startTimeOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /**
   * Heart rate below target zone: two bright ascending notes ("speed up").
   */
  public playTooLow(): void {
    this.playTone(587.33, 0, 0.13, 'sine', 0.26); // D5
    this.playTone(880.0, 0.16, 0.18, 'sine', 0.3); // A5
  }

  /**
   * Heart rate above target zone: urgent double high-to-low warning beep ("slow down").
   */
  public playTooHigh(): void {
    this.playTone(1046.5, 0, 0.12, 'square', 0.16); // C6
    this.playTone(783.99, 0.14, 0.12, 'square', 0.16); // G5
    this.playTone(1046.5, 0.3, 0.16, 'square', 0.18); // C6
  }

  /**
   * Short confirmation chime when enabling sound or testing audio.
   */
  public playConfirm(): void {
    this.playTone(783.99, 0, 0.09, 'sine', 0.2);
    this.playTone(1046.5, 0.1, 0.12, 'sine', 0.22);
  }
}

export const audioAlert = new AudioAlertEngine();
