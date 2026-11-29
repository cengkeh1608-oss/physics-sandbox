// TIMBERFALL — audio. One job: synthesized WebAudio sound effects, no audio files.
// Everything is generated: thuds, snaps, creaks, booms, win arpeggio. Silent until the
// first user gesture creates the AudioContext (browsers require it).

export class AudioFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, dur, type, vol, slideTo) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  noise(dur, vol, lowpass) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start();
  }

  play(kind, power = 1) {
    if (!this.ensure()) return;
    switch (kind) {
      case 'place':
        this.tone(520, 0.07, 'triangle', 0.12);
        this.tone(780, 0.09, 'triangle', 0.08);
        break;
      case 'snap':
        this.noise(0.12, 0.25 * power, 3200);
        this.tone(180, 0.1, 'square', 0.1, 60);
        break;
      case 'thud':
        this.tone(70, 0.16, 'sine', 0.22 * power, 40);
        this.noise(0.08, 0.1 * power, 500);
        break;
      case 'boom':
        this.noise(0.5, 0.4, 900);
        this.tone(55, 0.5, 'sine', 0.35, 28);
        break;
      case 'creak':
        this.tone(140 + Math.random() * 80, 0.22, 'sawtooth', 0.04, 90);
        break;
      case 'deny':
        this.tone(160, 0.12, 'square', 0.1, 110);
        break;
      case 'erase':
        this.noise(0.09, 0.14, 2400);
        break;
      case 'wind':
        this.noise(0.4, 0.16, 1200);
        break;
      case 'quake':
        this.noise(0.5, 0.22, 300);
        this.tone(45, 0.5, 'sine', 0.25, 30);
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => {
          setTimeout(() => this.tone(f, 0.22, 'triangle', 0.16), i * 110);
        });
        break;
      case 'fail':
        [330, 262, 196].forEach((f, i) => {
          setTimeout(() => this.tone(f, 0.25, 'triangle', 0.14), i * 140);
        });
        break;
      default:
        break;
    }
  }
}
