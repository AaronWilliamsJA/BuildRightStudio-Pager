// Synthesised UI sounds (no audio assets to download). Browsers only allow audio
// after a user gesture, so the context is unlocked on the first click/tap.

let ctx = null;
const PREF_KEY = "brs_sound_prefs";

export function getSoundPrefs() {
  try {
    return { enabled: true, volume: 0.7, ...(JSON.parse(localStorage.getItem(PREF_KEY)) || {}) };
  } catch {
    return { enabled: true, volume: 0.7 };
  }
}

export function setSoundPrefs(prefs) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ ...getSoundPrefs(), ...prefs }));
  } catch {
    /* ignore */
  }
}

function context() {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

export function unlockAudio() {
  context();
}

if (typeof window !== "undefined") {
  const unlock = () => {
    unlockAudio();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

function tone(freq, start, duration, { type = "sine", gain = 0.25, endFreq } = {}) {
  const ac = context();
  const prefs = getSoundPrefs();
  if (!ac || !prefs.enabled) return;
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
  const peak = gain * prefs.volume;
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export const sounds = {
  message: () => tone(880, 0, 0.12, { gain: 0.12 }),
  dm: () => {
    tone(740, 0, 0.12, { gain: 0.16 });
    tone(988, 0.11, 0.18, { gain: 0.16 });
  },
  join: () => {
    tone(523, 0, 0.1, { gain: 0.14 });
    tone(784, 0.09, 0.16, { gain: 0.14 });
  },
  leave: () => {
    tone(784, 0, 0.1, { gain: 0.14 });
    tone(523, 0.09, 0.16, { gain: 0.14 });
  },
  mute: () => tone(440, 0, 0.08, { gain: 0.12, type: "triangle" }),
  unmute: () => tone(660, 0, 0.08, { gain: 0.12, type: "triangle" }),
  ack: () => {
    tone(660, 0, 0.1, { gain: 0.16 });
    tone(990, 0.1, 0.22, { gain: 0.16 });
  },
};

let ringTimer = null;

/** Loop an urgent two-tone pager alarm until stopRinging() is called. */
export function startRinging(kind = "emergency") {
  stopRinging();
  const cycle = () => {
    if (kind === "broadcast") {
      tone(698, 0, 0.25, { type: "triangle", gain: 0.3 });
      tone(880, 0.3, 0.35, { type: "triangle", gain: 0.3 });
    } else {
      for (let i = 0; i < 3; i += 1) {
        tone(960, i * 0.36, 0.16, { type: "square", gain: 0.18 });
        tone(720, i * 0.36 + 0.17, 0.16, { type: "square", gain: 0.18 });
      }
    }
  };
  cycle();
  ringTimer = setInterval(cycle, kind === "broadcast" ? 2600 : 2000);
}

export function stopRinging() {
  if (ringTimer) clearInterval(ringTimer);
  ringTimer = null;
}
