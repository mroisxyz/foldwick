// The game's whole sound, synthesized: no audio file is loaded, every note is an oscillator or a
// burst of noise shaped by an envelope. The context starts on the first gesture (a browser
// refuses sound before one), and each moment of the game has its own voice: a step, a seal, a
// hit, the gate, the ink trail, a cleared floor and the final fanfare.

/**
 * The sound engine: one AudioContext, a quiet master gain and a helper for each sound. Every
 * method is safe to call before the context exists (it does nothing then) and in a browser
 * without WebAudio.
 */
export function createAudio() {
  let ctx = null;
  let master = null;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
  }

  /** One shaped note: a frequency glide with a fast attack and an exponential decay. */
  function tone({ freq, endFreq = freq, dur = 0.15, type = 'sine', gain = 0.3, when = 0, attack = 0.005 }) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** A short filtered noise burst, for footsteps and ink. */
  function hiss({ dur = 0.05, gain = 0.15, freq = 900, when = 0 }) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    src.connect(filter).connect(amp).connect(master);
    src.start(t0);
  }

  return {
    unlock,
    /** A paw on paper: a soft tick, a little higher and lower by turns. */
    step(alternate) {
      hiss({ dur: 0.035, gain: 0.08, freq: alternate ? 1500 : 1100 });
    },
    /** A wax seal pressed: three rising notes. */
    seal() {
      tone({ freq: 523, dur: 0.09, type: 'triangle', gain: 0.22 });
      tone({ freq: 659, dur: 0.09, type: 'triangle', gain: 0.22, when: 0.07 });
      tone({ freq: 784, dur: 0.16, type: 'triangle', gain: 0.24, when: 0.14 });
    },
    /** An ink blot lands: a low falling thud and a wet hiss. */
    hit() {
      tone({ freq: 160, endFreq: 50, dur: 0.22, type: 'sawtooth', gain: 0.3 });
      hiss({ dur: 0.12, gain: 0.2, freq: 500 });
    },
    /** The gate unlocks: a warm chord opening upward. */
    gate() {
      tone({ freq: 392, dur: 0.5, type: 'triangle', gain: 0.16 });
      tone({ freq: 494, dur: 0.55, type: 'triangle', gain: 0.14, when: 0.06 });
      tone({ freq: 587, dur: 0.6, type: 'triangle', gain: 0.13, when: 0.12 });
    },
    /** The ink trail: a quick shimmer up. */
    hint() {
      tone({ freq: 880, endFreq: 1760, dur: 0.14, type: 'sine', gain: 0.12 });
      hiss({ dur: 0.1, gain: 0.06, freq: 2400 });
    },
    /** A floor cleared: a short four-note lift. */
    clear() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => tone({ freq, dur: 0.18, type: 'triangle', gain: 0.2, when: i * 0.09 }));
    },
    /** The run won: the same lift, longer, with a bass under it. */
    win() {
      const notes = [523, 659, 784, 1047, 1319];
      notes.forEach((freq, i) => tone({ freq, dur: 0.25, type: 'triangle', gain: 0.18, when: i * 0.12 }));
      tone({ freq: 262, dur: 0.9, type: 'sine', gain: 0.16, when: 0.1 });
      tone({ freq: 330, dur: 0.8, type: 'sine', gain: 0.12, when: 0.35 });
    },
    /** A menu blip. */
    ui() {
      tone({ freq: 660, dur: 0.05, type: 'square', gain: 0.06 });
    },
    /** A hedge stops the fox: a dull knock. */
    bump() {
      tone({ freq: 120, endFreq: 90, dur: 0.06, type: 'square', gain: 0.05 });
    },
    /** The sealed gate refuses: two low notes. */
    locked() {
      tone({ freq: 196, dur: 0.12, type: 'square', gain: 0.1 });
      tone({ freq: 147, dur: 0.18, type: 'square', gain: 0.1, when: 0.1 });
    },
  };
}
