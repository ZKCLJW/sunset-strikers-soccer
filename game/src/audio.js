// All sound is synthesised live with WebAudio: a kicked-ball thump, a referee's whistle and a
// short goal cheer. No audio files, no network, and nothing plays until the player first
// interacts with the page.
export function createAudio() {
  let context = null;
  let master = null;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** The first click or keypress unlocks the audio context. */
  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(freq, start, duration, type, volume, slideTo) {
    if (!ensure()) return;
    const now = context.currentTime + start;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  /** A short burst of filtered noise: the whistle's breath and the crowd's swell. */
  function noise(start, duration, volume, freq) {
    if (!ensure()) return;
    const now = context.currentTime + start;
    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.2;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + duration);
  }

  return {
    unlock,
    /** Low thump when a foot meets the ball. */
    kick() {
      tone(150, 0, 0.12, 'sine', 0.9, 55);
      noise(0, 0.05, 0.25, 900);
    },
    /** A soft tap for a pass. */
    pass() {
      tone(210, 0, 0.08, 'sine', 0.5, 90);
    },
    /** One peep for kickoff, three for full time. */
    whistle(fullTime) {
      const peeps = fullTime ? [0, 0.35, 0.7] : [0];
      for (const at of peeps) {
        tone(2350, at, 0.28, 'square', 0.16);
        tone(2480, at, 0.28, 'square', 0.1);
      }
    },
    /** A rising four-note cheer when a goal goes in. */
    cheer() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => tone(freq, i * 0.09, 0.22, 'triangle', 0.5));
      noise(0, 0.9, 0.12, 1400);
    },
  };
}
