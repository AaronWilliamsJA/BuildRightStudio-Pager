export const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "https://dispatch-cjus.onrender.com";

export const WS_URL = process.env.REACT_APP_WS_URL || 
  (BACKEND_URL.startsWith("https") 
    ? BACKEND_URL.replace("https://", "wss://") + "/ws" 
    : BACKEND_URL.replace("http://", "ws://") + "/ws");

export const SPONSORS = [
  { name: "Build Right Studios", style: "italic" },
  { name: "Unexpected E-Sports", style: "normal" },
  { name: "Altirova Hosting", style: "italic" },
];

export const STATUS_COLORS = {
  available: "bg-emerald-400",
  busy: "bg-amber-400",
  dnd: "bg-rose-500",
};
