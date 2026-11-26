// audio.js — every sound in Merpati Runway is synthesised live with the
// Web Audio API: no audio files, nothing to download. One job: engine hum,
// ring chimes, warnings and touchdown thuds, all behind a mute switch.
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    muted: false,
    unlocked: false,
  };
  return audio;
}

/** Create the context on the first user gesture (browsers demand it). */
export function unlockAudio(audio) {
  if (audio.unlocked) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = audio.muted ? 0 : 0.5;
    audio.master.connect(audio.ctx.destination);
    // Engine: two detuned saws through a low-pass, pitched by throttle.
    audio.engineOsc = audio.ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 62;
    const second = audio.ctx.createOscillator();
    second.type = 'sawtooth';
    second.frequency.value = 93;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    audio.engineGain = audio.ctx.createGain();
    audio.engineGain.gain.value = 0.0;
    audio.engineOsc.connect(filter);
    second.connect(filter);
    filter.connect(audio.engineGain);
    audio.engineGain.connect(audio.master);
    audio.engineOsc.start();
    second.start();
    audio._secondOsc = second;
    audio.unlocked = true;
  } catch (err) {
    // Headless or silent environment: the game flies quiet, never crashes.
    audio.unlocked = false;
  }
}

/** Keep the hum in step with throttle and speed; call every frame. */
export function updateEngineSound(audio, throttle, speedKt, flying) {
  if (!audio.unlocked || !audio.engineOsc) return;
  const target = flying ? 0.05 + throttle * 0.11 : 0.0;
  audio.engineGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.12);
  const freq = 58 + throttle * 66 + speedKt * 0.12;
  audio.engineOsc.frequency.setTargetAtTime(freq, audio.ctx.currentTime, 0.1);
  audio._secondOsc.frequency.setTargetAtTime(freq * 1.5, audio.ctx.currentTime, 0.1);
}

function blip(audio, freq, dur, type, vol, when = 0) {
  if (!audio.unlocked || !audio.ctx) return;
  const t = audio.ctx.currentTime + when;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playRingChime(audio, perfect) {
  blip(audio, 880, 0.18, 'sine', 0.5);
  blip(audio, 1318, 0.28, 'sine', 0.4, 0.07);
  if (perfect) blip(audio, 1760, 0.4, 'sine', 0.35, 0.15);
}

export function playWarning(audio) {
  blip(audio, 440, 0.12, 'square', 0.18);
  blip(audio, 440, 0.12, 'square', 0.18, 0.18);
}

export function playThud(audio) {
  blip(audio, 90, 0.35, 'triangle', 0.7);
  blip(audio, 55, 0.5, 'sine', 0.6, 0.05);
}

export function playClick(audio) {
  blip(audio, 660, 0.06, 'sine', 0.25);
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master && audio.ctx) {
    audio.master.gain.setTargetAtTime(muted ? 0 : 0.5, audio.ctx.currentTime, 0.05);
  }
}
