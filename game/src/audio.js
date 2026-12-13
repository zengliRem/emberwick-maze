// Synthesised WebAudio sounds — no audio files, nothing to download.
export class SoundBank {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  play(event) {
    this.ensure();
    switch (event) {
      case 'key': this.tone(880, 0.16, 'triangle', 0.14); this.tone(1318, 0.22, 'triangle', 0.12, null, 0.09); break;
      case 'oil': this.tone(520, 0.14, 'sine', 0.1, 760); break;
      case 'brazier': this.tone(196, 0.5, 'triangle', 0.14, 392); this.tone(587, 0.4, 'sine', 0.08, null, 0.12); break;
      case 'locked': this.tone(140, 0.22, 'square', 0.06, 110); break;
      case 'caught': this.tone(660, 0.5, 'sawtooth', 0.08, 110); break;
      case 'chalk': this.tone(1200, 0.05, 'square', 0.03, 900); break;
      case 'gate': [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.13, null, i * 0.11)); break;
      case 'step': this.tone(90 + Math.random() * 30, 0.05, 'sine', 0.025); break;
      default: break;
    }
  }
}
