// Sound, synthesized live with WebAudio: no audio files, nothing fetched.
// A cannon is filtered noise with a low thump, a splash is noise through a
// band-pass, gold is two bright plucks. Everything is quiet until the player
// first interacts, as browsers require.

let ctx = null;
let muted = false;
let master = null;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

/** Build the audio context on the first user gesture. Safe to call often. */
export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

function noiseBuffer(seconds) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function playNoise({ duration, filterType, frequency, q, gain, when }) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + (when || 0);
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(duration + 0.1);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = frequency;
  filter.Q.value = q || 1;
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(gain, t);
  envelope.gain.exponentialRampToValueAtTime(0.001, t + duration);
  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(master);
  source.start(t);
  source.stop(t + duration + 0.05);
}

function playTone({ frequency, endFrequency, duration, type, gain, when }) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + (when || 0);
  const osc = ctx.createOscillator();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(frequency, t);
  if (endFrequency) osc.frequency.exponentialRampToValueAtTime(endFrequency, t + duration);
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(gain, t);
  envelope.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(envelope);
  envelope.connect(master);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

/** The broadside: a deep boom, then the balls whistling away. */
export function playCannon() {
  playNoise({ duration: 0.5, filterType: 'lowpass', frequency: 320, gain: 0.9 });
  playTone({ frequency: 90, endFrequency: 38, duration: 0.4, type: 'sine', gain: 0.7 });
}

/** An enemy's guns, heard fainter across the water. */
export function playDistantCannon() {
  playNoise({ duration: 0.4, filterType: 'lowpass', frequency: 220, gain: 0.35 });
}

/** A ball striking home: wood splitting. */
export function playHit() {
  playNoise({ duration: 0.16, filterType: 'bandpass', frequency: 900, q: 1.4, gain: 0.5 });
  playTone({ frequency: 160, endFrequency: 70, duration: 0.14, type: 'triangle', gain: 0.4 });
}

/** A ball missing into the sea. */
export function playSplash() {
  playNoise({ duration: 0.35, filterType: 'bandpass', frequency: 700, q: 0.8, gain: 0.3 });
}

/** Gold changing hands: two bright plucks. */
export function playCoin() {
  playTone({ frequency: 1180, duration: 0.12, type: 'triangle', gain: 0.35 });
  playTone({ frequency: 1560, duration: 0.18, type: 'triangle', gain: 0.3, when: 0.07 });
}

/** A ship going down: a long groan of timber and water. */
export function playSink() {
  playNoise({ duration: 1.1, filterType: 'lowpass', frequency: 180, gain: 0.6 });
  playTone({ frequency: 120, endFrequency: 40, duration: 1.0, type: 'sawtooth', gain: 0.16 });
}

/** The harbour bell when a ship ties up. */
export function playDock() {
  playTone({ frequency: 660, duration: 0.5, type: 'sine', gain: 0.3 });
  playTone({ frequency: 880, duration: 0.6, type: 'sine', gain: 0.25, when: 0.15 });
}

/** A short creak of rigging, now and then, so the sea never feels silent. */
export function playCreak() {
  playTone({ frequency: 210, endFrequency: 150, duration: 0.5, type: 'sawtooth', gain: 0.05 });
}
