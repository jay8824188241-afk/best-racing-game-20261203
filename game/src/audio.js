// Sound, synthesised live with WebAudio — no audio files. A little two-oscillator
// engine whose pitch follows road speed, countdown beeps, a lap chime, tyre scrape
// and a finish fanfare. Audio only starts after the first user gesture, as
// browsers require; the game is fully playable silent.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let noiseGain = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 28;
    engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();

    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 2400;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start();
    return true;
  }

  function tone(freq, seconds, type = 'sine', volume = 0.16, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  return {
    unlock() { ensure(); },
    /** speedFrac 0..1, throttle 0..1, drifting bool — called every frame. */
    engine(speedFrac, throttle, drifting, running) {
      if (!ctx || !engineOsc) return;
      const t = ctx.currentTime;
      const base = 52 + speedFrac * 165 + throttle * 14;
      engineOsc.frequency.setTargetAtTime(base, t, 0.05);
      engineOsc2.frequency.setTargetAtTime(base * 0.5 + 3, t, 0.05);
      engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.035 : 0, t, 0.08);
      noiseGain.gain.setTargetAtTime(drifting && running ? 0.05 : 0, t, 0.06);
    },
    beep() { tone(440, 0.14, 'square', 0.12); },
    go() { tone(880, 0.32, 'square', 0.14); },
    lap() { tone(660, 0.12, 'sine', 0.15); tone(990, 0.18, 'sine', 0.15, 0.1); },
    scrape() { tone(190, 0.07, 'sawtooth', 0.05); },
    thud() { tone(90, 0.12, 'sine', 0.2); },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.24, 'triangle', 0.16, i * 0.13));
    },
    play(name) {
      if (name === 'beep') this.beep();
      else if (name === 'go') this.go();
      else if (name === 'lap') this.lap();
      else if (name === 'scrape') this.scrape();
      else if (name === 'thud') this.thud();
      else if (name === 'finish') this.finish();
    },
  };
}
