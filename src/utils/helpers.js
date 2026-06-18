import { cn } from "../lib/utils";

export { cn };

export const playSound = () => {
  if (typeof window === "undefined") return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.frequency.value = 800;
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.5);
  } catch (e) {
    console.error("Audio playback failed:", e);
  }
};

export const formatTimestamp = (timestamp) => {
  try {
    return new Date(timestamp || Date.now()).toLocaleTimeString("en-US", { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: true,
      timeZone: "Asia/Kolkata"
    });
  } catch (e) {
    return "";
  }
};
