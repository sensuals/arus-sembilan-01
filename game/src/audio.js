// Synthesised sound: thrust rumble, a scan ping that answers, discovery
// chime, low-fuel alarm and a quiet drift ambience. No audio files, all WebAudio.

/** Create the synth. Safe to call before any user gesture; starts on first note. */
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let thrustNodes = null;
  let lastAlarm = 0;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      startAmbience();
      return true;
    } catch {
      return false;
    }
  }

  function startAmbience() {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 55;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    osc.connect(gain);
    gain.connect(master);
    osc.start();
  }

  function tone(freq, seconds, type = 'sine', volume = 0.16, slideTo = null, delay = 0) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  return {
    /** Continuous thrust rumble while burning. */
    setThrust(on, boost) {
      if (muted || !ensure()) return;
      if (on && !thrustNodes) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = boost ? 82 : 64;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        const gain = ctx.createGain();
        gain.gain.value = 0.07;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        osc.start();
        thrustNodes = { osc, gain };
      } else if (!on && thrustNodes) {
        thrustNodes.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
        thrustNodes.osc.stop(ctx.currentTime + 0.15);
        thrustNodes = null;
      }
    },
    scanPing() { tone(880, 0.5, 'sine', 0.14, 1320); },
    discovery() { tone(660, 0.22, 'triangle', 0.16); tone(990, 0.3, 'triangle', 0.14, null, 0.09); tone(1320, 0.42, 'sine', 0.1, null, 0.18); },
    emptyScan() { tone(320, 0.3, 'sine', 0.1, 210); },
    assist() { tone(520, 0.35, 'sine', 0.12, 1040); },
    cache() { tone(440, 0.16, 'square', 0.08); tone(660, 0.24, 'square', 0.07, null, 0.08); },
    buy() { tone(520, 0.14, 'triangle', 0.14); tone(780, 0.2, 'triangle', 0.12, null, 0.07); },
    gather() { tone(340, 0.12, 'square', 0.09, 520); },
    relic() { [660, 880, 1100, 1320].forEach((f, i) => tone(f, 0.3, 'sine', 0.13, null, i * 0.09)); },
    descend() { tone(300, 0.5, 'sine', 0.12, 140); },
    alarm(now) {
      if (now - lastAlarm < 1.6) return;
      lastAlarm = now;
      tone(196, 0.22, 'square', 0.07);
    },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.14, null, i * 0.12)); },
    lose() { tone(220, 0.9, 'sawtooth', 0.08, 82); },
    toggleMute() { muted = !muted; if (muted) this.setThrust(false, false); return muted; },
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
  };
}
