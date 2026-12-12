// Procedural sound with the Web Audio API: no audio files, just oscillators and a noise buffer.
// The context is made on the first sound (a user gesture in a browser) and can be muted.

export function createAudio() {
  let context = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0.6;
      master.connect(context.destination);
    }
    if (context.state === 'suspended') context.resume();
    return context;
  }

  function tone(freq, duration, options = {}) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const { type = 'sine', gain = 0.05, slide = 0, delay = 0 } = options;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), start + duration);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp);
    amp.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function noise(duration, options = {}) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const { gain = 0.04, frequency = 900, delay = 0, sweep = 0 } = options;
    if (noiseBuffer === null) {
      noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(frequency, start);
    if (sweep !== 0) filter.frequency.exponentialRampToValueAtTime(Math.max(80, frequency + sweep), start + duration);
    filter.Q.value = 1.2;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(master);
    source.start(start);
    source.stop(start + duration);
  }

  function play(name) {
    switch (name) {
      case 'move':
        tone(190 + Math.random() * 30, 0.05, { type: 'triangle', gain: 0.018 });
        break;
      case 'bump':
        tone(85, 0.14, { type: 'square', gain: 0.045, slide: -30 });
        noise(0.08, { gain: 0.03, frequency: 220 });
        break;
      case 'relic':
        tone(660, 0.16, { type: 'sine', gain: 0.05 });
        tone(990, 0.2, { type: 'sine', gain: 0.04, delay: 0.08 });
        tone(1320, 0.26, { type: 'sine', gain: 0.03, delay: 0.16 });
        break;
      case 'pickup':
        tone(520, 0.1, { type: 'triangle', gain: 0.04 });
        tone(780, 0.14, { type: 'triangle', gain: 0.03, delay: 0.06 });
        break;
      case 'flare':
        noise(0.4, { gain: 0.05, frequency: 500, sweep: 2200 });
        tone(440, 0.3, { type: 'sine', gain: 0.02, slide: 220 });
        break;
      case 'breach':
        noise(0.25, { gain: 0.07, frequency: 300, sweep: -160 });
        tone(120, 0.2, { type: 'sawtooth', gain: 0.035, slide: -40 });
        break;
      case 'sealed':
        tone(150, 0.22, { type: 'square', gain: 0.035 });
        tone(120, 0.3, { type: 'square', gain: 0.025, delay: 0.1 });
        break;
      case 'hollow':
        tone(110, 0.22, { type: 'triangle', gain: 0.022, slide: -25 });
        break;
      case 'open':
        tone(440, 0.3, { type: 'sine', gain: 0.04 });
        tone(660, 0.4, { type: 'sine', gain: 0.035, delay: 0.1 });
        break;
      case 'clear':
        [523, 659, 784, 1046].forEach((freq, i) => tone(freq, 0.24, { type: 'triangle', gain: 0.04, delay: i * 0.09 }));
        break;
      case 'win':
        [392, 523, 659, 784, 1046, 1318].forEach((freq, i) => tone(freq, 0.36, { type: 'sine', gain: 0.04, delay: i * 0.12 }));
        break;
      case 'click':
        tone(420, 0.04, { type: 'triangle', gain: 0.025 });
        break;
      default:
        break;
    }
  }

  return {
    play,
    toggle() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
