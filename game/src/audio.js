// Procedural sound with the Web Audio API: no audio files, just oscillators, a noise buffer and
// a quiet ambient bed. The context is made on the first sound (a user gesture in a browser);
// M mutes the master gain. The bed swells when the last relic opens the door.

const PENTATONIC = [0, 3, 5, 7, 10];

export function createAudio() {
  let context = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  let ambient = null;
  let step = 0;

  function ensure() {
    if (context === null) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.6;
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

  /** The quiet parchment hum under a run. Two low sines through a soft low-pass. */
  function startAmbient() {
    const ctx = ensure();
    if (ctx === null || ambient !== null) return;
    const gain = ctx.createGain();
    gain.gain.value = 0.012;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 280;
    const one = ctx.createOscillator();
    one.type = 'sine';
    one.frequency.value = 55;
    const two = ctx.createOscillator();
    two.type = 'sine';
    two.frequency.value = 82.4;
    const three = ctx.createOscillator();
    three.type = 'triangle';
    three.frequency.value = 110;
    const threeGain = ctx.createGain();
    threeGain.gain.value = 0.35;
    one.connect(filter);
    two.connect(filter);
    three.connect(threeGain);
    threeGain.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    one.start();
    two.start();
    three.start();
    ambient = { gain, filter };
  }

  /** 0 = calm, 1 = the door is open: the bed swells and brightens. */
  function setTension(amount) {
    if (ambient === null) startAmbient();
    if (ambient === null || context === null) return;
    const now = context.currentTime;
    ambient.gain.gain.cancelScheduledValues(now);
    ambient.gain.gain.linearRampToValueAtTime(0.012 + amount * 0.02, now + 1.2);
    ambient.filter.frequency.cancelScheduledValues(now);
    ambient.filter.frequency.linearRampToValueAtTime(280 + amount * 420, now + 1.2);
  }

  function play(name, data = {}) {
    switch (name) {
      case 'move': {
        const freq = 150 * 2 ** (PENTATONIC[step % PENTATONIC.length] / 12);
        step += 1;
        tone(freq, 0.05, { type: 'triangle', gain: 0.012 });
        noise(0.03, { gain: 0.007, frequency: 1700 });
        break;
      }
      case 'bump':
        tone(85, 0.14, { type: 'square', gain: 0.04, slide: -30 });
        noise(0.08, { gain: 0.028, frequency: 220 });
        break;
      case 'relic': {
        const index = Math.max(0, (data.relics ?? 1) - 1);
        const root = 523.25 * 2 ** ((index * 3) / 12);
        tone(root, 0.18, { gain: 0.045 });
        tone(root * 1.5, 0.22, { gain: 0.035, delay: 0.07 });
        tone(root * 2, 0.3, { gain: 0.026, delay: 0.14 });
        break;
      }
      case 'pickup':
        tone(520, 0.1, { type: 'triangle', gain: 0.035 });
        tone(780, 0.14, { type: 'triangle', gain: 0.028, delay: 0.06 });
        break;
      case 'flare':
        noise(0.45, { gain: 0.045, frequency: 500, sweep: 2400 });
        tone(880, 0.35, { gain: 0.02, slide: 240 });
        break;
      case 'breach':
        noise(0.28, { gain: 0.07, frequency: 1500, sweep: -1200 });
        noise(0.2, { gain: 0.04, frequency: 320, sweep: -180, delay: 0.04 });
        tone(120, 0.22, { type: 'sawtooth', gain: 0.035, slide: -40 });
        break;
      case 'sealed':
        tone(150, 0.22, { type: 'square', gain: 0.032 });
        tone(120, 0.3, { type: 'square', gain: 0.022, delay: 0.1 });
        break;
      case 'hollow':
        tone(110, 0.22, { type: 'triangle', gain: 0.02, slide: -25 });
        break;
      case 'fold':
        noise(0.3, { gain: 0.03, frequency: 600, sweep: 1600 });
        tone(660, 0.2, { gain: 0.025, slide: 220 });
        tone(990, 0.24, { gain: 0.018, delay: 0.06 });
        break;
      case 'wax':
        noise(0.12, { gain: 0.03, frequency: 420, sweep: -160 });
        tone(320, 0.16, { type: 'triangle', gain: 0.03, slide: -90 });
        tone(640, 0.2, { gain: 0.02, delay: 0.06 });
        break;
      case 'gate':
        tone(90, 0.3, { type: 'sawtooth', gain: 0.03, slide: -20 });
        noise(0.22, { gain: 0.02, frequency: 260 });
        break;
      case 'blot':
        tone(58, 0.3, { type: 'square', gain: 0.05, slide: -12 });
        noise(0.25, { gain: 0.05, frequency: 180, sweep: -60 });
        break;
      case 'pin':
        noise(0.025, { gain: 0.025, frequency: 3200 });
        tone(1400, 0.03, { type: 'triangle', gain: 0.012 });
        break;
      case 'open':
        [440, 660, 880].forEach((freq, i) => tone(freq, 0.5, { gain: 0.035, delay: i * 0.1 }));
        break;
      case 'clear':
        [523, 659, 784, 1046].forEach((freq, i) => tone(freq, 0.24, { type: 'triangle', gain: 0.04, delay: i * 0.09 }));
        break;
      case 'win':
        [392, 523, 659, 784, 1046, 1318].forEach((freq, i) => tone(freq, 0.36, { gain: 0.04, delay: i * 0.12 }));
        break;
      case 'click':
        tone(420, 0.04, { type: 'triangle', gain: 0.022 });
        break;
      default:
        break;
    }
  }

  return {
    play,
    startAmbient,
    setTension,
    toggle() {
      muted = !muted;
      if (master && context) {
        master.gain.cancelScheduledValues(context.currentTime);
        master.gain.linearRampToValueAtTime(muted ? 0 : 0.6, context.currentTime + 0.12);
      }
      return muted;
    },
    get muted() {
      return muted;
    },
  };
}
