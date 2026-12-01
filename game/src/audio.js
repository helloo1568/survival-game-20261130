// Synthesised sound effects, no audio files: every sound is a few oscillators
// through the Web Audio API, so the game stays a handful of static files.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ac = ensure();
    if (!ac || muted) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    chop() {
      tone(180, 0.08, 'square', 0.08, 90);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.1, 990);
    },
    eat() {
      tone(320, 0.12, 'sine', 0.1, 420);
      setTimeout(() => tone(420, 0.1, 'sine', 0.08, 560), 90);
    },
    build() {
      tone(220, 0.15, 'triangle', 0.12, 330);
      setTimeout(() => tone(330, 0.15, 'triangle', 0.1, 440), 120);
    },
    hurt() {
      tone(140, 0.2, 'sawtooth', 0.12, 60);
    },
    wolfDie() {
      tone(300, 0.35, 'sawtooth', 0.1, 70);
    },
    wolfHowl() {
      tone(420, 0.9, 'sine', 0.05, 640);
    },
    dawn() {
      tone(392, 0.25, 'sine', 0.07);
      setTimeout(() => tone(523, 0.3, 'sine', 0.07), 180);
    },
    gameOver() {
      tone(330, 0.4, 'triangle', 0.1, 220);
      setTimeout(() => tone(220, 0.6, 'triangle', 0.1, 110), 300);
    },
  };
}
