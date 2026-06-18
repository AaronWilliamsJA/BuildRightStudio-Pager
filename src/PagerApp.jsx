import React, { useState, useEffect, useRef, useCallback } from "react";
import { useGoogleLogin } from '@react-oauth/google';
import { motion } from "framer-motion";
import { Bell, Phone, LogOut, Users, Eye, EyeOff, ArrowRight, Home, BookOpen, Shield } from "lucide-react";
import { cn } from "./lib/utils";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "./components/ui/alert-1";
import { AnimatedInput, BoxReveal, LoginRipple, DispatchOrbitDisplay, BottomGradient } from "./components/AnimatedLogin";
import { List } from "react-window";

import { 
  RiAlertFill, 
  RiMessage3Line, 
  RiUserAddLine, 
  RiUserSharedLine, 
  RiVolumeUpLine 
} from "@remixicon/react";





/* -----------------------------------------------------------------------------
 * SPONSOR / SUPPORTER NAMES
 * -------------------------------------------------------------------------- */

const SPONSORS = [
  { name: "Build Right Studios", style: "italic" },
  { name: "Unexpected E-Sports", style: "normal" },
  { name: "Altirova Hosting", style: "italic" },
];

const SponsorItem = ({ name, style }) => (
  <span
    className="select-none whitespace-nowrap text-sm sm:text-base font-serif tracking-wide opacity-50 hover:opacity-90 transition-opacity duration-300 text-white"
    style={{
      fontStyle: style,
      letterSpacing: "0.04em",
    }}
  >
    {name}
  </span>
);


/* -----------------------------------------------------------------------------
 * CANVAS STAGGERED PHYSICS ENGINE
 * -------------------------------------------------------------------------- */

function createPixel(
  ctx,
  canvas,
  x,
  y,
  color,
  baseSpeed,
  delay
) {
  const rand = (min, max) => Math.random() * (max - min) + min;

  const p = {
    x, y, color, ctx,
    speed: rand(0.08, 0.4) * baseSpeed,
    size: 0,
    sizeStep: rand(0.12, 0.28),
    minSize: 0.5,
    maxSizeInt: 2,
    maxSize: rand(0.5, 2),
    delay,
    counter: 0,
    counterStep: rand(1.8, 3.2) + (canvas.width + canvas.height) * 0.008,
    isIdle: false,
    isReverse: false,
    isShimmer: false,
    draw() {
      const offset = p.maxSizeInt * 0.5 - p.size * 0.5;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x + offset, p.y + offset, p.size, p.size);
    },
    appear() {
      p.isIdle = false;
      if (p.counter <= p.delay) {
        p.counter += p.counterStep;
        return;
      }
      if (p.size >= p.maxSize) p.isShimmer = true;
      if (p.isShimmer) p.shimmer();
      else p.size += p.sizeStep;
      p.draw();
    },
    disappear() {
      p.isShimmer = false;
      p.counter = 0;
      if (p.size <= 0) {
        p.isIdle = true;
        return;
      }
      p.size -= 0.1;
      p.draw();
    },
    shimmer() {
      if (p.size >= p.maxSize) p.isReverse = true;
      else if (p.size <= p.minSize) p.isReverse = false;
      if (p.isReverse) p.size -= p.speed;
      else p.size += p.speed;
    },
  };

  return p;
}

function PixelCanvas({ colors, gap = 5, speed = 30 }) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const pixelsRef = useRef([]);
  const animationRef = useRef(0);
  const lastFrameRef = useRef(performance.now());
  const reducedMotionRef = useRef(false);

  const init = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap || colors.length === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = wrap.getBoundingClientRect();
    const w = Math.floor(width);
    const h = Math.floor(height);
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const effectiveSpeed = reducedMotionRef.current ? 0 : Math.min(speed, 100) * 0.001;
    const pixels = [];

    for (let x = 0; x < w; x += gap) {
      for (let y = 0; y < h; y += gap) {
        const color = colors[Math.floor(Math.random() * colors.length)];
        const dx = x - w / 2;
        const dy = y - h / 2;
        const delay = reducedMotionRef.current ? 0 : Math.sqrt(dx * dx + dy * dy) * 0.65;
        pixels.push(createPixel(ctx, canvas, x, y, color, effectiveSpeed, delay));
      }
    }

    pixelsRef.current = pixels;
  }, [colors, gap, speed]);

  const animate = useCallback((mode) => {
    cancelAnimationFrame(animationRef.current);
    const frameInterval = 1000 / 60;

    const loop = () => {
      animationRef.current = requestAnimationFrame(loop);

      const now = performance.now();
      const elapsed = now - lastFrameRef.current;
      if (elapsed < frameInterval) return;
      lastFrameRef.current = now - (elapsed % frameInterval);

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const pixels = pixelsRef.current;
      for (const pixel of pixels) pixel[mode]();

      if (pixels.every((p) => p.isIdle)) {
        cancelAnimationFrame(animationRef.current);
      }
    };

    animationRef.current = requestAnimationFrame(loop);
  }, []);

  useEffect(() => {
    reducedMotionRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    init();

    const resizeObserver = new ResizeObserver(() => init());
    if (wrapRef.current) resizeObserver.observe(wrapRef.current);

    animate("appear");

    return () => {
      resizeObserver.disconnect();
      cancelAnimationFrame(animationRef.current);
    };
  }, [init, animate]);

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}

function PixelHero({
  word1 = "Build Right",
  word2 = "Studios.",
  description = "Interfaces with refined motion. Real-time dispatcher page system and team emergency alerts.",
  primaryCta = "Go to Login",
  primaryCtaMobile = "Login",
  onPrimaryClick,
  onDocsClick,
  onAboutClick,
}) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [themeColors, setThemeColors] = useState([]);

  useEffect(() => {
    if (typeof document === "undefined") return;

    // Default theme colors for nice dark contrast background
    setThemeColors(["#1e293b", "#334155", "#475569", "#0f172a", "#3b82f6"]);

    const loadTimer = setTimeout(() => setIsLoaded(true), 50);
    return () => clearTimeout(loadTimer);
  }, []);

  return (
    <div className="relative w-full min-h-[100dvh] bg-slate-950 flex flex-col justify-between md:justify-center md:gap-6 py-8 px-2 sm:px-6 overflow-y-auto select-none isolate text-white">
      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        .animate-marquee {
          animation: marquee 25s linear infinite;
        }
        .tahoe-glass-text {
            color: transparent;
            background: linear-gradient(135deg, rgba(255, 255, 255, 1) 0%, rgba(255, 255, 255, 0.4) 25%, rgba(255, 255, 255, 0.1) 45%, rgba(255, 255, 255, 0.9) 55%, rgba(255, 255, 255, 0.2) 75%, rgba(255, 255, 255, 1) 100%);
            background-size: 200% auto;
            -webkit-background-clip: text;
            background-clip: text;
            -webkit-text-stroke: 1.5px rgba(255, 255, 255, 0.3);
            filter: drop-shadow(0 15px 35px rgba(0,0,0,0.4)) drop-shadow(0 5px 10px rgba(0,0,0,0.2));
            animation: shimmer 8s linear infinite;
        }
        @keyframes shimmer {
            0% { background-position: 200% center; }
            100% { background-position: 0% center; }
        }
      `}</style>


      {/* Permanent canvas background */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        {themeColors.length > 0 && <PixelCanvas colors={themeColors} gap={6} speed={30} />}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,rgba(2,6,23,0.85)_100%)] pointer-events-none" />
      </div>

      {/* Top Container: Tahoe Glass Header */}
      <div className="flex flex-col items-center justify-center text-center order-1 md:order-1 mt-20 sm:mt-28 pointer-events-none w-full">
        <h1 className="tahoe-glass-text flex flex-row items-center justify-center gap-1.5 sm:gap-4 lg:gap-6 px-1 w-full flex-wrap text-[2.8rem] xs:text-[3.2rem] sm:text-6xl md:text-8xl lg:text-9xl leading-tight pb-6 pt-2">
          <span className="font-serif italic font-medium">{word1}</span>
          <span className="font-sans font-extrabold tracking-tighter">{word2}</span>
        </h1>
      </div>

      {/* Center Container: Description & Mobile Vector Marquee */}
      <div className="flex flex-col items-center justify-center text-center my-auto md:my-0 order-2 md:order-2 px-1 w-full pointer-events-none">
        <p className="text-sm sm:text-lg md:text-xl font-light text-slate-300 max-w-[95%] sm:max-w-md md:max-w-xl px-1 leading-relaxed">
          {description}
        </p>

        <div className="block md:hidden w-full mt-14 pointer-events-auto">
          <div className="text-[10px] uppercase tracking-[0.3em] text-slate-500 font-medium mb-5">
            Supported By
          </div>
          <div className="relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,white_15%,white_85%,transparent)]">
            <div className="flex w-max gap-10 py-1 animate-marquee">
              <div className="flex gap-10 items-center">
                {SPONSORS.map((s, i) => (
                  <span key={i} className="flex items-center gap-3">
                    <SponsorItem {...s} />
                    <span className="text-slate-700 text-xs">✦</span>
                  </span>
                ))}
              </div>
              <div className="flex gap-10 items-center" aria-hidden="true">
                {SPONSORS.map((s, i) => (
                  <span key={`c-${i}`} className="flex items-center gap-3">
                    <SponsorItem {...s} />
                    <span className="text-slate-700 text-xs">✦</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Container: CTA Row */}
      <div
        className={cn("pointer-events-auto flex flex-row items-center justify-center gap-3 mt-4 md:mt-10 mb-4 md:mb-0 order-4 md:order-3 transition-all duration-1000 transform px-1", isLoaded ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8")}
        style={{ transitionDelay: "450ms" }}
      >
        <button onClick={onPrimaryClick} className="relative inline-flex h-10 md:h-12 items-center justify-center gap-1.5 md:gap-2 rounded-xl bg-gradient-to-b from-blue-600/90 to-blue-600 px-4 md:px-8 text-xs md:text-sm font-semibold text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_2px_4px_rgba(0,0,0,0.15),0_12px_24px_rgba(0,0,0,0.15)] ring-1 ring-blue-500/20 transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer">
          <span className="inline md:hidden">{primaryCtaMobile}</span>
          <span className="hidden md:inline">{primaryCta}</span>
          <ArrowRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
        </button>
      </div>

      <div
        className={cn("hidden md:flex mt-12 w-full z-10 pointer-events-auto flex-col items-center justify-center gap-4 transition-all duration-1000 transform order-3 md:order-4", isLoaded ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8")}
        style={{ transitionDelay: "600ms" }}
      >
        <span className="text-[10px] uppercase tracking-[0.3em] text-slate-500 font-medium select-none">
          Supported By
        </span>
        <div className="relative w-full max-w-3xl overflow-hidden [mask-image:linear-gradient(to_right,transparent,white_15%,white_85%,transparent)]">
          <div className="flex w-max gap-14 py-3 animate-marquee">
            <div className="flex gap-14 items-center">
              {SPONSORS.map((s, i) => (
                <span key={i} className="flex items-center gap-4">
                  <SponsorItem {...s} />
                  <span className="text-slate-700 text-sm">✦</span>
                </span>
              ))}
            </div>
            <div className="flex gap-14 items-center" aria-hidden="true">
              {SPONSORS.map((s, i) => (
                <span key={`c-${i}`} className="flex items-center gap-4">
                  <SponsorItem {...s} />
                  <span className="text-slate-700 text-sm">✦</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function NavBar({ items, activeTab, onTabChange, className }) {
  return (
    <div
      className={cn(
        "fixed top-6 left-1/2 -translate-x-1/2 z-50 pointer-events-auto",
        className,
      )}
    >
      <div className="flex items-center gap-1 sm:gap-3 bg-slate-950/40 border border-white/10 backdrop-blur-lg py-1.5 px-2 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.view;

          return (
            <button
              key={item.name}
              onClick={() => onTabChange(item.view)}
              className={cn(
                "relative cursor-pointer text-xs sm:text-sm font-semibold px-4 sm:px-6 py-2 rounded-full transition-colors focus:outline-none border-none bg-transparent outline-none select-none",
                "text-slate-400 hover:text-white",
                isActive && "text-cyan-300",
              )}
            >
              <span className="hidden md:inline">{item.name}</span>
              <span className="md:hidden">
                <Icon size={18} strokeWidth={2.5} />
              </span>
              {isActive && (
                <motion.div
                  layoutId="lamp"
                  className="absolute inset-0 w-full bg-cyan-400/5 rounded-full -z-10"
                  initial={false}
                  transition={{
                    type: "spring",
                    stiffness: 300,
                    damping: 30,
                  }}
                >
                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-8 h-1 bg-cyan-400 rounded-t-full">
                    <div className="absolute w-12 h-6 bg-cyan-400/20 rounded-full blur-md -top-2 -left-2" />
                    <div className="absolute w-8 h-6 bg-cyan-400/20 rounded-full blur-md -top-1" />
                    <div className="absolute w-4 h-4 bg-cyan-400/20 rounded-full blur-sm top-0 left-2" />
                  </div>
                </motion.div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const STATUS_COLORS = {
  available: "bg-emerald-400",
  busy: "bg-amber-400",
  dnd: "bg-rose-500",
};

// Hook for dynamic element resizing observer using callback ref
function useResize() {
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [element, setElement] = useState(null);

  const ref = useCallback((node) => {
    if (node !== null) {
      setElement(node);
    }
  }, []);

  useEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return;
      const { width, height } = entries[0].contentRect;
      setDimensions({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return [ref, dimensions];
}

// Static memoized Row renderer component for message feed virtualization
const Row = React.memo(({ index, style, messages, username, setSelectedUser, ws }) => {
  const message = messages[index];
  if (!message) return null;
  const isSelf = message.sender === username || message.caller === username;
  const timestampStr = new Date(message.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // 1. User Join/Left Events
  if (message.type === "user_join" || message.type === "user_left") {
    const isJoin = message.type === "user_join";
    return (
      <div style={style} className="flex justify-center py-2">
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-slate-400">
          {isJoin ? <RiUserAddLine className="h-3 w-3 text-emerald-400" /> : <RiUserSharedLine className="h-3 w-3 text-rose-400" />}
          {message.username} {isJoin ? "joined" : "left"}
          <span className="opacity-50 ml-1">{timestampStr}</span>
        </span>
      </div>
    );
  }

  // 2. Broadcast / Call Events
  if (message.type === "broadcast" || message.type === "call_initiated" || message.type === "call_alert") {
    const isCall = message.type !== "broadcast";
    const colorClass = isCall ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-amber-500/30 bg-amber-500/10 text-amber-300";
    const Icon = isCall ? RiVolumeUpLine : RiAlertFill;
    const title = isCall ? "EMERGENCY CALL" : "BROADCAST ALERT";
    const caller = message.caller || message.sender;

    return (
      <div style={style} className="px-2 py-2">
        <div className={`w-full max-w-3xl mx-auto rounded-2xl border ${colorClass} p-4 backdrop-blur-sm`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Icon className="h-4 w-4" /> {title}
            </div>
            <span className="text-xs opacity-60">{timestampStr}</span>
          </div>
          <p className="text-sm font-medium text-white mb-3">
            {isCall ? `${caller} triggered a voice alert` : message.content}
          </p>
          <div className="flex items-center justify-between mt-3">
            <span className="text-xs opacity-70">From: {message.sender || caller}</span>
            <button className="px-4 py-1.5 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/20 transition">
              Acknowledge
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Normal / DM Messages
  const isDm = message.type === "dm" || message.type === "dm_sent";
  const role = message.role || "Field Responder";

  return (
    <div style={style} className="px-2 py-2">
      <div className={`flex flex-col ${isSelf ? "items-end" : "items-start"} max-w-3xl mx-auto w-full`}>
        <div className="flex items-center gap-2 mb-1 px-1">
          <span className="text-xs font-medium text-slate-300">{message.sender}</span>
          {!isSelf && <span className="text-[10px] uppercase tracking-wider text-slate-500">{role}</span>}
          <span className="text-[10px] text-slate-600 ml-1">{timestampStr}</span>
        </div>
        <div className={`px-5 py-3.5 rounded-[20px] max-w-[85%] sm:max-w-[75%] text-[15px] leading-relaxed ${
          isDm 
            ? (isSelf ? "bg-sky-600 text-white rounded-br-sm" : "bg-sky-950/50 border border-sky-500/30 text-sky-50 rounded-bl-sm")
            : (isSelf ? "bg-white/10 text-white rounded-br-sm border border-white/5" : "bg-white/5 border border-white/10 text-slate-200 rounded-bl-sm")
        }`}>
          {message.content}
        </div>
        {!isSelf && (
          <div className="flex gap-3 mt-1.5 px-2 opacity-0 hover:opacity-100 transition-opacity">
            <button onClick={() => setSelectedUser(message.sender)} className="text-[11px] text-slate-500 hover:text-indigo-400 font-medium">Reply</button>
            <button onClick={() => {
                setSelectedUser(message.sender);
                setTimeout(() => {
                  if (ws) ws.send(JSON.stringify({ type: "call_alert", targets: [message.sender], content: `Calling ${message.sender}` }));
                }, 50);
              }} className="text-[11px] text-slate-500 hover:text-rose-400 font-medium">
              Call
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

Row.displayName = "MessageRow";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "https://dispatch-cjus.onrender.com";
const WS_URL = process.env.REACT_APP_WS_URL || (BACKEND_URL.startsWith("https") ? BACKEND_URL.replace("https://", "wss://") + "/ws" : BACKEND_URL.replace("http://", "ws://") + "/ws");

export default function PagerApp() {

  const [auth, setAuth] = useState(null);
  const [messages, setMessages] = useState([]);
  // eslint-disable-next-line no-unused-vars
  const [users, setUsers] = useState([]);
  const [input, setInput] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [ws, setWs] = useState(null);
  const [loginData, setLoginData] = useState({ username: "", password: "", role: "Field Responder", admin_code: "" });
  const [isRegistering, setIsRegistering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [registrationPending, setRegistrationPending] = useState(false);
  const [registrationUsername, setRegistrationUsername] = useState(null);
  const [activeUsers, setActiveUsers] = useState([]);
  const listRef = useRef(null);
  const [containerRef, { width, height }] = useResize();
  const [view, setView] = useState("home");
  const [toasts, setToasts] = useState([]);
  const wsRef = useRef(null);
  const [myStatus, setMyStatus] = useState("available");
  const [typingUsers, setTypingUsers] = useState({});
  const [isTypingSent, setIsTypingSent] = useState(false);
  const typingTimeoutRef = useRef(null);
  const lastSentTimesRef = useRef([]);
  const [callCooldown, setCallCooldown] = useState(0);
  const [broadcastCooldown, setBroadcastCooldown] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCallCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setBroadcastCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const loginWithGoogle = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      try {
        const res = await fetch(`${BACKEND_URL}/auth/google`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: tokenResponse.access_token }),
        });
        const data = await res.json();
        if (res.ok) {
          setAuth(data);
          connectWebSocket(data.access_token, data.username);
        } else {
          addToast("error", "Google Login Failed", data.detail || "Authentication error");
        }
      } catch (e) {
        addToast("error", "Network Error", "Could not reach server");
      }
    },
  });

  const addToast = (type, title, description, iconName = "RiAlertFill", duration = 5000) => {
    const id = Date.now() + Math.random().toString();
    setToasts((prev) => [...prev, { id, type, title, description, iconName }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  };

  useEffect(() => {
    fetch(`${BACKEND_URL}/users`)
      .then((r) => r.json())
      .then((data) => setUsers(data.users || []))
      .catch((e) => console.error("Failed to fetch users:", e));
  }, []);

  const getRowHeight = useCallback((index, rowProps) => {
    const { messages } = rowProps;
    const message = messages[index];
    if (!message) return 80;
    if (message.type === "user_join" || message.type === "user_left") {
      return 55;
    }
    if (message.type === "broadcast" || message.type === "call_initiated" || message.type === "call_alert") {
      return 180;
    }
    const text = message.content || "";
    const lines = Math.ceil(text.length / 55) || 1;
    return 65 + lines * 22;
  }, []);

  useEffect(() => {
    if (messages.length > 0 && listRef.current) {
      listRef.current.scrollToRow({ index: messages.length - 1, align: "end" });
    }
  }, [messages]);

  const handleLogin = async (e) => {
    e.preventDefault();
    const endpoint = isRegistering ? "/register" : "/login";

    if (isRegistering) {
      if (!loginData.email) {
        addToast("error", "Validation Error", "Email is required for registration.");
        return;
      }
      if (loginData.password !== loginData.confirmPassword) {
        addToast("error", "Validation Error", "Passwords do not match.");
        return;
      }
      const score = 0 + (loginData.password.length >= 8 ? 1 : 0) + (/[A-Z]/.test(loginData.password) ? 1 : 0) + (/\d/.test(loginData.password) ? 1 : 0) + (/[!@#$%^&*(),.?":{}|<>]/.test(loginData.password) ? 1 : 0);
      if (score < 4) {
        addToast("error", "Weak Password", "Password must be at least 8 characters, with 1 uppercase, 1 number, and 1 special character.");
        return;
      }
    }

    try {
      const res = await fetch(`${BACKEND_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        const errText = errData?.detail || await res.text().catch(() => null);
        addToast("error", "Request failed", errText || res.statusText);
        return;
      }

      const data = await res.json();
      if (isRegistering) {
        // registration flow: show verification step instead of auto-auth
        setRegistrationUsername(data.username || loginData.username);
        setRegistrationPending(true);
      } else {
        setAuth(data);
        connectWebSocket(data.access_token, data.username);
      }
    } catch (e) {
      addToast("error", "Network Error", e.message);
    }
  };

  const connectWebSocket = (token, currentUsername) => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch (e) {
        console.error("Error closing old socket:", e);
      }
    }

    const wsUrl = WS_URL;
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      socket.send(JSON.stringify({ token }));
    };

    socket.onmessage = (event) => {
      const msg = JSON.parse(event.data);

      if (msg.type === "active_users") {
        setActiveUsers(msg.users);
      } else if (msg.type === "user_join" || msg.type === "user_left") {
        setMessages((prev) => [...prev, msg]);
        if (msg.type === "user_join") {
          addToast("success", "User Joined", `${msg.username} has joined dispatch`, "RiUserAddLine");
          setActiveUsers((prev) => {
            const username = msg.username;
            const exists = prev.some((u) => (typeof u === "string" ? u : u.username) === username);
            if (exists) {
              return prev.map((u) => {
                const uName = typeof u === "string" ? u : u.username;
                if (uName === username) {
                  return { username, role: msg.role || "Field Responder", status: msg.status || "available" };
                }
                return u;
              });
            }
            return [...prev, { username, role: msg.role || "Field Responder", status: msg.status || "available" }];
          });
        } else {
          addToast("destructive", "User Left", `${msg.username} has left dispatch`, "RiUserSharedLine");
          setActiveUsers((prev) => prev.filter((u) => (typeof u === "string" ? u : u.username) !== msg.username));
          setTypingUsers((prev) => {
            const next = { ...prev };
            delete next[msg.username];
            return next;
          });
        }
      } else if (msg.type === "status_update") {
        setActiveUsers((prev) => {
          return prev.map((u) => {
            const username = typeof u === "string" ? u : u.username;
            if (username === msg.username) {
              return typeof u === "string"
                ? { username, role: "Field Responder", status: msg.status }
                : { ...u, status: msg.status };
            }
            return u;
          });
        });
      } else if (msg.type === "typing") {
        setTypingUsers((prev) => ({
          ...prev,
          [msg.username]: msg.typing,
        }));
      } else if (msg.type === "call_alert" || msg.type === "call_initiated") {
        playSound();
        setMessages((prev) => [...prev, msg]);
        const caller = msg.caller || msg.sender;
        addToast("destructive", "🚨 Emergency Call", `Emergency voice alert triggered by ${caller}`, "RiVolumeUpLine");
      } else if (msg.type === "broadcast") {
        playSound();
        setMessages((prev) => [...prev, msg]);
        addToast("warning", "📢 Broadcast Alert", msg.content, "RiAlertFill");
      } else if (msg.type === "dm") {
        playSound();
        setMessages((prev) => [...prev, msg]);
        if (msg.sender !== currentUsername) {
          addToast("info", `💬 DM from ${msg.sender}`, msg.content, "RiMessage3Line");
        }
      } else {
        setMessages((prev) => [...prev, msg]);
        if (msg.type === "channel_msg" && msg.sender !== currentUsername) {
          addToast("primary", `Message from ${msg.sender}`, msg.content, "RiMessage3Line");
        }
      }
    };

    socket.onerror = () => addToast("error", "Connection Error", "WebSocket error occurred");
    socket.onclose = () => console.log("WebSocket closed");

    setWs(socket);
  };

  const playSound = () => {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.frequency.value = 800;
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.5);
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setInput(val);
    if (!ws) return;

    if (val.trim() === "") {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      ws.send(JSON.stringify({ type: "typing", typing: false }));
      setIsTypingSent(false);
      return;
    }

    if (!isTypingSent) {
      setIsTypingSent(true);
      ws.send(JSON.stringify({ type: "typing", typing: true }));
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      ws.send(JSON.stringify({ type: "typing", typing: false }));
      setIsTypingSent(false);
    }, 1500);
  };

  const handleStatusChange = (e) => {
    const val = e.target.value;
    setMyStatus(val);
    if (ws) {
      ws.send(JSON.stringify({ type: "status_update", status: val }));
    }
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!input.trim() || !ws) return;

    // Rate-limiting check: max 4 messages per 3 seconds
    const now = Date.now();
    lastSentTimesRef.current = lastSentTimesRef.current.filter((t) => now - t < 3000);
    if (lastSentTimesRef.current.length >= 4) {
      addToast("warning", "Rate Limit Exceeded", "You are sending messages too fast. Please slow down.", "RiAlertFill");
      return;
    }
    lastSentTimesRef.current.push(now);

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (isTypingSent && ws) {
      ws.send(JSON.stringify({ type: "typing", typing: false }));
    }
    setIsTypingSent(false);

    const msg = {
      type: selectedUser ? "dm" : "channel_msg",
      content: input,
      target: selectedUser,
    };

    ws.send(JSON.stringify(msg));
    setInput("");
  };

  const handleCallAlert = () => {
    if (!ws) return;
    if (callCooldown > 0) {
      addToast("warning", "Cooldown Active", `Please wait ${callCooldown}s before triggering another voice call alert.`, "RiAlertFill");
      return;
    }

    setCallCooldown(5);

    const targets = selectedUser ? [selectedUser] : [];

    const msg = {
      type: "call_alert",
      targets,
      content: selectedUser
        ? `Calling ${selectedUser}`
        : "General call alert",
    };

    ws.send(JSON.stringify(msg));
  };

  const handleBroadcast = () => {
    if (!ws) return;
    if (broadcastCooldown > 0) {
      addToast("warning", "Cooldown Active", `Please wait ${broadcastCooldown}s before triggering another broadcast alert.`, "RiAlertFill");
      return;
    }

    setBroadcastCooldown(5);

    const msg = {
      type: "broadcast",
      content: "ALERT: Broadcast message from " + auth.username,
    };

    ws.send(JSON.stringify(msg));
  };

  const handleLogout = () => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch (e) {}
      wsRef.current = null;
    }
    setAuth(null);
    setMessages([]);
    setSelectedUser(null);
    setView("home");
    setMyStatus("available");
    setTypingUsers({});
    setIsTypingSent(false);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
  };

  if (!auth) {
    const navItems = [
      { name: "Home", view: "home", icon: Home },
      { name: "Docs", view: "docs", icon: BookOpen },
      { name: "About Us", view: "about", icon: Users }
    ];

    let content = null;

    if (view === "home") {
      content = (
        <PixelHero
          word1="Build Right Studios"
          word2="- Pager"
          description="Interfaces with refined motion. Real-time dispatcher page system and team emergency alerts."
          primaryCta="Go to Login"
          primaryCtaMobile="Login"
          onPrimaryClick={() => setView("login")}
          onDocsClick={() => setView("docs")}
          onAboutClick={() => setView("about")}
        />
      );
    } else if (view === "docs") {
      content = (
        <div
          className="min-h-screen flex items-center justify-center font-light relative overflow-hidden w-full px-4 py-24 sm:py-32 bg-slate-950"
          style={{ background: "radial-gradient(ellipse at top left, rgba(56,189,248,0.07) 0%, transparent 50%), radial-gradient(ellipse at bottom right, rgba(168,85,247,0.07) 0%, transparent 50%), #020617" }}
        >
          <div className="mx-auto max-w-4xl w-full z-10 my-12">
            <div className="rounded-[32px] p-8 md:p-12 w-full h-full text-white bg-slate-900/80 border border-slate-800 backdrop-blur-sm">
              <div className="space-y-8">
                <div>
                  <span className="text-xs uppercase tracking-[0.25em] text-cyan-400 font-semibold">Documentation</span>
                  <h1 className="text-4xl font-extrabold mt-2">Dispatch System Operations</h1>
                  <p className="text-slate-400 mt-2">Complete operating instructions, radio protocols, schema specifications and incident workflows.</p>
                </div>

                <div className="border-t border-white/10 pt-6 space-y-8 text-sm leading-relaxed text-slate-300">
                  <section className="space-y-3">
                    <h2 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>1. System Architecture & Core Objectives</span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">System</span>
                    </h2>
                    <p>
                      The Build Right Studios Dispatch Dashboard is engineered for low-latency operational sync across squad crews. It coordinates real-time emergency events, voice dispatch requests, and direct messaging channels.
                    </p>
                    <p>
                      Using synchronous WebSocket pipelines, the application updates status states, active responder registries, and text alerts instantly. The visual presentation leverages GPU-accelerated WebGL noise rendering loops behind frosted glass filters to ensure high readability under demanding operations.
                    </p>
                  </section>

                  <section className="space-y-3">
                    <h2 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>2. Operational Role Responsibilities</span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-purple-500/20 text-purple-400 border border-purple-500/30">Registry</span>
                    </h2>
                    <p>
                      All active accounts select a specific operational role during registry. Roles dictate command permissions and response protocols:
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                      <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                        <strong className="text-purple-300 flex items-center gap-1">Supervisor 🟣</strong>
                        <p className="text-xs text-slate-400">Maintains complete operational oversight. Coordinates high-level emergency alerts and performs regular response logging.</p>
                      </div>
                      <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                        <strong className="text-emerald-300 flex items-center gap-1">Radio Operator 🟢</strong>
                        <p className="text-xs text-slate-400">Responsible for active radio channel routing, call queue tracking, and live communications backup.</p>
                      </div>
                      <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                        <strong className="text-blue-300 flex items-center gap-1">Field Responder 🔵</strong>
                        <p className="text-xs text-slate-400">Active crews deployed on the ground. Updates location updates, status states, and triggers voice assist alerts.</p>
                      </div>
                      <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                        <strong className="text-red-300 flex items-center gap-1">Command Staff 🔴</strong>
                        <p className="text-xs text-slate-400">Directs incident command centers. Authorized to issue high-priority system-wide broadcast alerts.</p>
                      </div>
                    </div>
                  </section>

                  <section className="space-y-3">
                    <h2 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>3. Emergency Alert & Voice Protocol (SOP)</span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">SOP</span>
                    </h2>
                    <p>
                      To ensure order during incidents, dispatchers must adhere to standard emergency trigger rules:
                    </p>
                    <ul className="list-decimal pl-5 space-y-2 mt-2">
                      <li>
                        <strong>Triggering General Alerts</strong>: Press the <span className="text-rose-400">Call Alert</span> or <span className="text-amber-400">Broadcast Alert</span> button in the sidebar. This triggers high-volume system tones and updates all screens.
                      </li>
                      <li>
                        <strong>Targeted Dispatch Calls</strong>: Highlight a specific user in the Online Users sidebar. The call alert action will change to target that user specifically.
                      </li>
                      <li>
                        <strong>Acknowledging Alerts</strong>: Click the acknowledge button inside the broadcast or voice call card immediately upon receipt.
                      </li>
                    </ul>
                  </section>

                  <section className="space-y-3">
                    <h2 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>4. WebSocket JSON Schema Specs</span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">Developer</span>
                    </h2>
                    <p>
                      Developers looking to integrate tactical terminals can hook into the WebSocket server directly. Every message payload is structured as a JSON frame:
                    </p>
                    <pre className="bg-black/40 border border-white/5 rounded-2xl p-4 font-mono text-xs overflow-x-auto text-cyan-300 space-y-2 leading-normal">
{`// 1. Broadcast Emergency Alerts
{
  "type": "broadcast",
  "content": "CRITICAL UPDATE: Evacuation ordered for Sector-4"
}

// 2. Transmit Live Typing States
{
  "type": "typing",
  "typing": true
}

// 3. Update Status
{
  "type": "status_update",
  "status": "busy" // available, busy, or dnd
}`}
                    </pre>
                  </section>

                  <section className="space-y-3">
                    <h2 className="text-xl font-bold text-white flex items-center gap-2">
                      <span>5. Presence Synchronization</span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Sync</span>
                    </h2>
                    <p>
                      Active terminals monitor socket heartbeats. If a user changes their status from the dropdown menu, the status state triggers a database update and re-syncs the active users list on all dispatch screens within ~15ms.
                    </p>
                  </section>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    } else if (view === "about") {
      content = (
        <div
          className="min-h-screen flex items-center justify-center font-light relative overflow-hidden w-full px-4 py-24 sm:py-32"
          style={{ background: "radial-gradient(ellipse at top right, rgba(56,189,248,0.07) 0%, transparent 50%), radial-gradient(ellipse at bottom left, rgba(168,85,247,0.07) 0%, transparent 50%), #020617" }}
        >
          <div className="mx-auto max-w-4xl w-full z-10 my-12">
            <div className="rounded-[32px] p-8 md:p-12 w-full h-full text-white text-center bg-slate-900/80 border border-slate-800 backdrop-blur-sm">
              <div className="space-y-8">
                <div className="flex flex-col items-center justify-center">
                  <span className="text-xs uppercase tracking-[0.25em] text-cyan-400 font-semibold mb-2">Our Mission</span>
                  <h1 className="text-4xl font-extrabold">Build Right Studios</h1>
                  <p className="text-slate-300 mt-4 max-w-xl leading-relaxed text-sm md:text-base">
                    We engineer premium high-fidelity software platforms, leveraging glassmorphism designs, GPU-accelerated graphics loops, and low-latency synchronization channels for tactical operations.
                  </p>
                </div>

                <div className="border-t border-white/10 pt-8 grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-2">
                    <div className="text-lg font-bold text-white">Visual Excellence</div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Custom WebGL shaders, math physics animation grids, and frosted glass layer properties are tailored to avoid standard browser aesthetics.
                    </p>
                  </div>
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-2">
                    <div className="text-lg font-bold text-white">Low-Latency Core</div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Powered by lightweight WebSocket broadcast servers that eliminate duplicate connection loops and ensure messages arrive instantly.
                    </p>
                  </div>
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-2">
                    <div className="text-lg font-bold text-white">Mission-Ready</div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Designed explicitly to withstand critical emergency dispatch room demands, featuring clear operational badges and typing status indicators.
                    </p>
                  </div>
                </div>

                <div className="border-t border-white/10 pt-8 text-left space-y-4">
                  <h3 className="text-lg font-bold text-white">Our Engineering Teams</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-400">
                    <div className="space-y-1">
                      <strong className="text-slate-200">Creative Direction & Shaders</strong>
                      <p>Designs WebGL particle layers, fluid backgrounds, and interactive framer-motion UI micro-interactions.</p>
                    </div>
                    <div className="space-y-1">
                      <strong className="text-slate-200">Real-Time Core Infra</strong>
                      <p>Maintains high-performance Python FastAPI websocket logic, connection registry maps, and state management.</p>
                    </div>
                  </div>
                </div>

                <div className="border-t border-white/10 pt-6 text-xs text-slate-400">
                  Copyright &copy; {new Date().getFullYear()} Build Right Studios. Built with precision and care.
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    } else if (view === "login") {
      const loginLabel = isRegistering ? "Create account" : "Welcome back";
      const loginSubLabel = isRegistering ? "Finish signup and join Dispatch" : "Sign in to your account";

      content = (
        <div
          className="min-h-screen flex font-light relative w-full"
          style={{ background: "radial-gradient(ellipse at top left, rgba(56,189,248,0.06) 0%, transparent 45%), radial-gradient(ellipse at bottom right, rgba(99,102,241,0.08) 0%, transparent 50%), #020617" }}
        >
          <section className="flex w-full max-lg:justify-center min-h-screen">
            {/* Left Side – Orbit Animation (hidden on mobile / tablet) */}
            <span className="flex flex-col justify-center w-1/2 max-lg:hidden relative overflow-hidden">
              <LoginRipple mainCircleSize={100} />
              <DispatchOrbitDisplay />
            </span>

            {/* Right Side – Login Form */}
            <span className="w-1/2 min-h-screen flex flex-col justify-center items-center max-lg:w-full max-lg:px-[8%] pt-24 pb-12 px-8">
              <div className="flex flex-col gap-3 w-full max-w-sm mx-auto">
                {/* Header */}
                <BoxReveal boxColor="#1e293b" duration={0.3}>
                  <p className="text-xs uppercase tracking-[0.25em] text-cyan-400/80 font-semibold">Dispatch Login</p>
                </BoxReveal>
                <BoxReveal boxColor="#1e293b" duration={0.3}>
                  <h2 className="font-bold text-3xl text-white">{loginLabel}</h2>
                </BoxReveal>
                <BoxReveal boxColor="#1e293b" duration={0.3} className="pb-2">
                  <p className="text-slate-400 text-sm max-w-sm">{loginSubLabel}</p>
                </BoxReveal>

                {registrationPending ? (
                  <BoxReveal boxColor="#1e293b" duration={0.3} overflow="visible" width="100%">
                    <div className="space-y-6 rounded-2xl border border-white/10 bg-white/5 p-8 text-center">
                      <p className="text-sm uppercase tracking-[0.3em] text-cyan-300">Check Your Email</p>
                      <p className="text-slate-300">Registration succeeded for <span className="font-semibold text-white">{registrationUsername}</span>.</p>
                      <p className="text-sm text-slate-400 mt-2 font-medium">A verification link has been sent to your email address.</p>
                      <p className="text-xs text-slate-500 mt-1">Please click the link to activate your account before logging in.</p>
                      <button
                        onClick={() => {
                          setRegistrationPending(false);
                          setIsRegistering(false);
                        }}
                        className="relative group/btn mt-5 inline-flex w-full items-center justify-center rounded-md bg-gradient-to-br from-zinc-900 to-zinc-900 px-5 py-3 text-sm font-semibold text-white shadow-[0px_1px_0px_0px_#3f3f46_inset,0px_-1px_0px_0px_#3f3f46_inset] outline-none hover:cursor-pointer"
                      >
                        {"Return to Login \u2192"}
                        <BottomGradient />
                      </button>
                    </div>
                  </BoxReveal>
                ) : (
                  <>
                    {/* Google Login Button */}
                    {!isRegistering && (
                      <>
                        <BoxReveal boxColor="#1e293b" duration={0.3} overflow="visible" width="100%">
                          <button
                            className="relative group/btn bg-transparent w-full rounded-md border border-white/20 h-10 font-medium outline-none hover:cursor-pointer text-white text-sm"
                            type="button"
                            onClick={() => loginWithGoogle()}
                          >
                            <span className="flex items-center justify-center w-full h-full gap-3">
                              <img
                                src="https://cdn1.iconfinder.com/data/icons/google-s-logo/150/Google_Icons-09-512.png"
                                width={22}
                                height={22}
                                alt="Google"
                                style={{ objectFit: "contain" }}
                              />
                              Login with Google
                            </span>
                            <BottomGradient />
                          </button>
                        </BoxReveal>

                        <BoxReveal boxColor="#1e293b" duration={0.3} width="100%">
                          <div className="flex items-center gap-4 my-1">
                            <div className="flex-1 border-t border-dashed border-slate-700" />
                            <p className="text-slate-500 text-xs font-medium">or</p>
                            <div className="flex-1 border-t border-dashed border-slate-700" />
                          </div>
                        </BoxReveal>
                      </>
                    )}

                    {/* Login / Register Form */}
                    <form onSubmit={handleLogin} className="flex flex-col gap-1">
                      {/* Username */}
                      <BoxReveal boxColor="#1e293b" duration={0.3}>
                        <label className="text-sm font-medium text-slate-200 leading-none">
                          Username <span className="text-red-500">*</span>
                        </label>
                      </BoxReveal>
                      <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                        <AnimatedInput
                          type="text"
                          placeholder="Enter your username"
                          value={loginData.username}
                          onChange={(e) => setLoginData({ ...loginData, username: e.target.value })}
                        />
                      </BoxReveal>

                      {/* Email (Register only) */}
                      {isRegistering && (
                        <>
                          <BoxReveal boxColor="#1e293b" duration={0.3}>
                            <label className="text-sm font-medium text-slate-200 leading-none">
                              Email <span className="text-red-500">*</span>
                            </label>
                          </BoxReveal>
                          <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                            <AnimatedInput
                              type="email"
                              placeholder="you@company.com"
                              value={loginData.email || ""}
                              onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                            />
                          </BoxReveal>
                        </>
                      )}

                      {/* Operational Role (Register only) */}
                      {isRegistering && (
                        <>
                          <BoxReveal boxColor="#1e293b" duration={0.3}>
                            <label className="text-sm font-medium text-slate-200 leading-none">
                              Operational Role <span className="text-red-500">*</span>
                            </label>
                          </BoxReveal>
                          <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                            <select
                              value={loginData.role || "Field Responder"}
                              onChange={(e) => setLoginData({ ...loginData, role: e.target.value })}
                              className="flex h-10 w-full rounded-md border-none bg-zinc-800 px-3 py-2 text-sm text-white shadow-[0px_0px_1px_1px_#404040] focus-visible:ring-[2px] focus-visible:ring-neutral-600 focus-visible:outline-none"
                            >
                              <option value="Supervisor">Supervisor (Admin)</option>
                              <option value="Radio Operator">Radio Operator (Admin)</option>
                              <option value="Field Responder">Field Responder</option>
                              <option value="Command Staff">Command Staff (Admin)</option>
                            </select>
                          </BoxReveal>
                          
                          {/* Admin Passcode (Appears only if an admin role is selected) */}
                          {loginData.role !== "Field Responder" && (
                            <>
                              <BoxReveal boxColor="#1e293b" duration={0.3}>
                                <label className="text-sm font-medium text-slate-200 leading-none">
                                  Admin Passcode <span className="text-red-500">*</span>
                                </label>
                              </BoxReveal>
                              <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                                <AnimatedInput
                                  type="password"
                                  placeholder="Enter secret passcode"
                                  value={loginData.admin_code || ""}
                                  onChange={(e) => setLoginData({ ...loginData, admin_code: e.target.value })}
                                />
                              </BoxReveal>
                            </>
                          )}
                        </>
                      )}

                      {/* Password */}
                      <BoxReveal boxColor="#1e293b" duration={0.3}>
                        <label className="text-sm font-medium text-slate-200 leading-none">
                          Password <span className="text-red-500">*</span>
                        </label>
                      </BoxReveal>
                      <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                        <div className="relative">
                          <AnimatedInput
                            type={showPassword ? "text" : "password"}
                            placeholder="Enter your password"
                            value={loginData.password}
                            onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition z-10"
                          >
                            {showPassword ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                          </button>
                        </div>
                        {isRegistering && (() => {
                          const pwd = loginData.password || "";
                          const score = 0 + (pwd.length >= 8 ? 1 : 0) + (/[A-Z]/.test(pwd) ? 1 : 0) + (/\d/.test(pwd) ? 1 : 0) + (/[!@#$%^&*(),.?":{}|<>]/.test(pwd) ? 1 : 0);
                          const labels = ["Very Weak", "Weak", "Fair", "Good", "Strong"];
                          const colors = ["bg-red-500", "bg-red-400", "bg-orange-400", "bg-yellow-400", "bg-green-500"];
                          const percentage = Math.max(10, (score / 4) * 100);
                          return (
                            <div className="mt-2 w-full">
                              <div className="h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full transition-all duration-300 ease-out ${colors[score]}`}
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                              <p className="text-xs mt-1 text-slate-400 text-right">{labels[score]}</p>
                            </div>
                          );
                        })()}
                      </BoxReveal>

                      {/* Confirm Password (Register only) */}
                      {isRegistering && (
                        <>
                          <BoxReveal boxColor="#1e293b" duration={0.3}>
                            <label className="text-sm font-medium text-slate-200 leading-none">
                              Confirm Password <span className="text-red-500">*</span>
                            </label>
                          </BoxReveal>
                          <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} className="w-full mb-2">
                            <AnimatedInput
                              type={showPassword ? "text" : "password"}
                              placeholder="Confirm your password"
                              value={loginData.confirmPassword || ""}
                              onChange={(e) => setLoginData({ ...loginData, confirmPassword: e.target.value })}
                            />
                          </BoxReveal>
                        </>
                      )}

                      {/* Submit Button */}
                      <BoxReveal width="100%" boxColor="#1e293b" duration={0.3} overflow="visible">
                        <button
                          className="relative group/btn bg-gradient-to-br from-zinc-900 to-zinc-900 block w-full text-white rounded-md h-10 font-medium shadow-[0px_1px_0px_0px_#3f3f46_inset,0px_-1px_0px_0px_#3f3f46_inset] outline-none hover:cursor-pointer mt-1"
                          type="submit"
                        >
                          {isRegistering ? "Create Account" : "Sign in"} {"\u2192"}
                          <BottomGradient />
                        </button>
                      </BoxReveal>
                    </form>

                    {/* Toggle Login / Register & Forgot Password */}
                    <BoxReveal boxColor="#1e293b" duration={0.3}>
                      <div className="mt-2 flex flex-col gap-3 text-sm text-slate-300 sm:flex-row sm:items-center sm:justify-between">
                        <button
                          onClick={() => {
                            setIsRegistering(!isRegistering);
                            setLoginData({ username: "", password: "", confirmPassword: "", email: "", role: "Field Responder", admin_code: "" });
                            setRegistrationPending(false);
                          }}
                          className="font-medium text-cyan-300 hover:text-cyan-200 outline-none"
                        >
                          {isRegistering ? "Already have an account? Login" : "Don't have an account? Create one"}
                        </button>
                        {!isRegistering && <span className="text-slate-500 cursor-pointer hover:text-slate-300 transition">Forgot password?</span>}
                      </div>
                    </BoxReveal>
                  </>
                )}
              </div>
            </span>
          </section>
        </div>
      );
    }


    return (
      <div className="relative min-h-screen w-full bg-slate-950">
        <NavBar items={navItems} activeTab={view} onTabChange={setView} />
        {content}
      </div>
    );
  }

  const typingUsernames = Object.keys(typingUsers).filter(
    (username) => typingUsers[username] && username !== auth?.username
  );

  return (
    <div className="relative min-h-screen bg-slate-950 text-white">
      {/* Toast Notifications Container */}
      <div className="fixed top-6 right-6 z-[9999] w-full max-w-[360px] flex flex-col gap-3 pointer-events-none">
        {toasts.map((toast) => {
          let IconComp = RiAlertFill;
          if (toast.iconName === "RiUserAddLine") IconComp = RiUserAddLine;
          if (toast.iconName === "RiUserSharedLine") IconComp = RiUserSharedLine;
          if (toast.iconName === "RiVolumeUpLine") IconComp = RiVolumeUpLine;
          if (toast.iconName === "RiMessage3Line") IconComp = RiMessage3Line;

          return (
            <Alert
              key={toast.id}
              variant={toast.type}
              appearance={toast.type === "warning" ? "solid" : "light"}
              size="md"
              close={true}
              onClose={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="pointer-events-auto shadow-2xl border border-slate-800/80 backdrop-blur-lg animate-in fade-in slide-in-from-top-4 duration-300"
            >
              <AlertIcon>
                <IconComp className={cn("h-5 w-5", toast.type === "warning" ? "text-slate-950" : "")} />
              </AlertIcon>
              <AlertContent className="w-full">
                <AlertTitle className={cn("font-bold text-sm", toast.type === "warning" ? "text-slate-950" : "")}>
                  {toast.title}
                </AlertTitle>
                <AlertDescription className={cn("text-xs mt-0.5", toast.type === "warning" ? "text-slate-900 font-semibold" : "text-slate-300")}>
                  {toast.description}
                </AlertDescription>
              </AlertContent>
            </Alert>
          );
        })}
      </div>

      <div className="flex flex-col h-[calc(100vh-2rem)] max-w-5xl mx-auto px-4 pt-4 pb-2">
        {/* Minimal Header */}
        <header className="flex items-center justify-between mb-2 pb-4 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-indigo-500/20 flex items-center justify-center border border-indigo-500/30">
              <Shield className="h-4 w-4 text-indigo-400" />
            </div>
            <h1 className="text-lg font-semibold tracking-tight">Dispatch Hub</h1>
          </div>
          <div className="flex items-center gap-4">
            <div className="relative flex items-center gap-2 bg-white/5 border border-white/10 rounded-full px-3 py-1.5 hover:bg-white/10 transition focus-within:ring-2 focus-within:ring-emerald-500/50">
              <span className={cn("h-2 w-2 rounded-full", STATUS_COLORS[myStatus] || "bg-emerald-400")} />
              <select
                value={myStatus}
                onChange={handleStatusChange}
                className="bg-transparent text-xs text-white focus:outline-none cursor-pointer border-none font-medium pr-2 outline-none"
              >
                <option value="available" className="bg-slate-900 text-white">Available</option>
                <option value="busy" className="bg-slate-900 text-white">Busy</option>
                <option value="dnd" className="bg-slate-900 text-white">Do Not Disturb</option>
              </select>
            </div>
            <button
              onClick={handleLogout}
              className="text-slate-400 hover:text-white transition"
              title="Logout"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>

        {/* Chat Area */}
        <main className="flex-1 flex flex-col relative overflow-hidden">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4 animate-in fade-in duration-1000">
              <h2 className="text-3xl font-medium tracking-tight text-white mb-3">How can I help today?</h2>
              <p className="text-slate-400">Type a message, select a user, or trigger an alert to begin.</p>
            </div>
          ) : (
            <div ref={containerRef} className="flex-1 w-full h-full min-h-0 relative px-2 py-6 pr-4">
              {height > 0 && (
                <List
                  listRef={listRef}
                  style={{ height: height - 48, width }}
                  rowCount={messages.length}
                  rowHeight={getRowHeight}
                  rowComponent={Row}
                  rowProps={{
                    messages,
                    username: auth.username,
                    setSelectedUser,
                    ws,
                  }}
                  className="custom-scrollbar"
                />
              )}
            </div>
          )}
        </main>

        {/* Bottom Input Area */}
        <div className="w-full max-w-3xl mx-auto pt-2">
          <div className="h-5 flex items-center justify-center mb-1">
            {typingUsernames.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span>{typingUsernames.join(", ")} is typing</span>
                <span className="flex gap-0.5">
                  <span className="h-1 w-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="h-1 w-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="h-1 w-1 rounded-full bg-slate-500 animate-bounce" style={{ animationDelay: '300ms' }} />
                </span>
              </div>
            )}
          </div>

          <form onSubmit={handleSendMessage} className="relative group">
            <div className="absolute inset-0 bg-gradient-to-b from-indigo-500/20 to-purple-500/20 rounded-[24px] blur-xl opacity-0 group-focus-within:opacity-100 transition duration-500" />
            <div className="relative flex items-center bg-[#09090b] border border-white/10 rounded-[24px] px-2 py-2 shadow-2xl focus-within:border-white/20 transition-colors">
              <div className="pl-3 pr-2">
                <button type="button" className="text-slate-400 hover:text-white transition">
                  <BookOpen className="h-5 w-5" />
                </button>
              </div>
              <input
                value={input}
                onChange={handleInputChange}
                placeholder={selectedUser ? `Reply privately to ${selectedUser}...` : "Message the global channel..."}
                className="flex-1 bg-transparent py-3 px-2 text-[15px] text-white placeholder-slate-500 outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim()}
                className="flex items-center justify-center h-10 w-10 rounded-full bg-white text-black disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-200 transition"
              >
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </form>

          {/* Action Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4 text-xs">
            <button
              onClick={() => setSelectedUser("")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition ${!selectedUser ? "bg-indigo-500/20 border-indigo-500/30 text-indigo-300" : "bg-white/5 border-white/5 text-slate-400 hover:text-white hover:bg-white/10"}`}
            >
              <Users className="h-3.5 w-3.5" /> Global Chat
            </button>
            <button
              onClick={handleCallAlert}
              disabled={callCooldown > 0}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition",
                callCooldown > 0
                  ? "bg-rose-500/10 border-rose-500/20 text-rose-400/50 cursor-not-allowed opacity-50"
                  : "border-white/5 bg-white/5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/20"
              )}
            >
              <Phone className="h-3.5 w-3.5" /> {callCooldown > 0 ? `Emergency Call (${callCooldown}s)` : "Emergency Call"}
            </button>
            <button
              onClick={handleBroadcast}
              disabled={broadcastCooldown > 0}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition",
                broadcastCooldown > 0
                  ? "bg-amber-500/10 border-amber-500/20 text-amber-400/50 cursor-not-allowed opacity-50"
                  : "border-white/5 bg-white/5 text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 hover:border-amber-500/20"
              )}
            >
              <Bell className="h-3.5 w-3.5" /> {broadcastCooldown > 0 ? `Broadcast (${broadcastCooldown}s)` : "Broadcast"}
            </button>
            <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/5 bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> {activeUsers.length} Online
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
