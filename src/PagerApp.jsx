import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { Bell, Send, Phone, LogOut, Users, Eye, EyeOff, ArrowRight, Home, BookOpen, LogIn } from "lucide-react";
import { cn } from "./lib/utils";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "./components/ui/alert-1";
import { Button } from "./components/ui/button-1";
import { 
  RiAlertFill, 
  RiMessage3Line, 
  RiPhoneLine, 
  RiUserAddLine, 
  RiUserSharedLine, 
  RiVolumeUpLine 
} from "@remixicon/react";


// Glass Effect Wrapper Component
const GlassEffect = ({
  children,
  className = "",
  style = {},
  onClick,
}) => {
  const glassStyle = {
    boxShadow: "0 6px 6px rgba(0, 0, 0, 0.2), 0 0 20px rgba(0, 0, 0, 0.1)",
    transitionTimingFunction: "cubic-bezier(0.175, 0.885, 0.32, 2.2)",
    ...style,
  };

  return (
    <div
      onClick={onClick}
      className={`relative flex flex-col font-semibold overflow-hidden text-black transition-all duration-700 ${className}`}
      style={glassStyle}
    >
      {/* Glass Layers */}
      <div
        className="absolute inset-0 z-0 overflow-hidden rounded-inherit rounded-3xl"
        style={{
          backdropFilter: "blur(3px)",
          filter: "url(#glass-distortion)",
          isolation: "isolate",
        }}
      />
      <div
        className="absolute inset-0 z-10 rounded-inherit"
        style={{ background: "rgba(255, 255, 255, 0.25)" }}
      />
      <div
        className="absolute inset-0 z-20 rounded-inherit rounded-3xl overflow-hidden"
        style={{
          boxShadow:
            "inset 2px 2px 1px 0 rgba(255, 255, 255, 0.5), inset -1px -1px 1px 1px rgba(255, 255, 255, 0.5)",
        }}
      />

      {/* Content */}
      <div className="relative z-30 w-full h-full flex flex-col">{children}</div>
    </div>
  );
};

// SVG Filter Component
const GlassFilter = () => (
  <svg style={{ display: "none" }}>
    <filter
      id="glass-distortion"
      x="0%"
      y="0%"
      width="100%"
      height="100%"
      filterUnits="objectBoundingBox"
    >
      <feTurbulence
        type="fractalNoise"
        baseFrequency="0.001 0.005"
        numOctaves="1"
        seed="17"
        result="turbulence"
      />
      <feComponentTransfer in="turbulence" result="mapped">
        <feFuncR type="gamma" amplitude="1" exponent="10" offset="0.5" />
        <feFuncG type="gamma" amplitude="0" exponent="1" offset="0" />
        <feFuncB type="gamma" amplitude="0" exponent="1" offset="0.5" />
      </feComponentTransfer>
      <feGaussianBlur in="turbulence" stdDeviation="3" result="softMap" />
      <feSpecularLighting
        in="softMap"
        surfaceScale="5"
        specularConstant="1"
        specularExponent="100"
        lightingColor="white"
        result="specLight"
      >
        <fePointLight x="-200" y="-200" z="300" />
      </feSpecularLighting>
      <feComposite
        in="specLight"
        operator="arithmetic"
        k1="0"
        k2="1"
        k3="1"
        k4="0"
        result="litImage"
      />
      <feDisplacementMap
        in="SourceGraphic"
        in2="softMap"
        scale="200"
        xChannelSelector="R"
        yChannelSelector="G"
      />
    </filter>
  </svg>
);

// WebGL Shader Background Component
const ShaderBackground = ({ color1 = [0.03, 0.03, 0.03], color2 = [0.18, 0.18, 0.22] }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl");
    if (!gl) {
      console.error("WebGL not supported");
      return;
    }

    // Vertex shader source
    const vsSource = `
      attribute vec2 position;
      varying vec2 vUv;
      void main() {
        vUv = position * 0.5 + 0.5;
        gl_Position = vec4(position, 0.0, 1.0);
      }
    `;

    // Fragment shader source
    const fsSource = `
      precision highp float;
      uniform float time;
      uniform float intensity;
      uniform vec3 color1;
      uniform vec3 color2;
      varying vec2 vUv;

      void main() {
        vec2 uv = vUv;
        float noise = sin(uv.x * 20.0 + time) * cos(uv.y * 15.0 + time * 0.8);
        noise += sin(uv.x * 35.0 - time * 2.0) * cos(uv.y * 25.0 + time * 1.2) * 0.5;
        
        vec3 color = mix(color1, color2, noise * 0.5 + 0.5);
        color = mix(color, vec3(1.0), pow(abs(noise), 2.0) * intensity);
        
        float glow = 1.0 - length(uv - 0.5) * 2.0;
        glow = pow(glow, 2.0);
        
        gl_FragColor = vec4(color * glow, glow * 0.8);
      }
    `;

    // Shader compilation helper
    const compileShader = (source, type) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error("Shader compile error:", gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compileShader(vsSource, gl.VERTEX_SHADER);
    const fs = compileShader(fsSource, gl.FRAGMENT_SHADER);
    if (!vs || !fs) return;

    // Link program
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(program));
      return;
    }

    gl.useProgram(program);

    // Quad geometry (2 triangles covering screen)
    const vertices = new Float32Array([
      -1, -1,
       1, -1,
      -1,  1,
      -1,  1,
       1, -1,
       1,  1,
    ]);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    const positionLoc = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);

    // Uniform locations
    const timeLoc = gl.getUniformLocation(program, "time");
    const intensityLoc = gl.getUniformLocation(program, "intensity");
    const c1Loc = gl.getUniformLocation(program, "color1");
    const c2Loc = gl.getUniformLocation(program, "color2");

    let animationFrameId;
    let startTime = Date.now();

    const resizeCanvas = () => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth * dpr;
      const height = canvas.clientHeight * dpr;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      }
    };

    const render = () => {
      resizeCanvas();

      const elapsedSeconds = (Date.now() - startTime) / 1000.0;
      const intensity = 1.0 + Math.sin(elapsedSeconds * 2.0) * 0.3;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.uniform1f(timeLoc, elapsedSeconds);
      gl.uniform1f(intensityLoc, intensity * 0.2); // toned down intensity to keep text extremely readable
      gl.uniform3fv(c1Loc, color1);
      gl.uniform3fv(c2Loc, color2);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
    };
  }, [color1, color2]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full absolute inset-0 -z-10 pointer-events-none block"
    />
  );
};

/* -----------------------------------------------------------------------------
 * VECTOR BRAND LOGO COMPONENTS
 * Inline vectors designed to match theme styling flawlessly
 * -------------------------------------------------------------------------- */

const BRAND_LOGOS = [
  // Tailwind CSS
  () => (
    <svg
      className="h-[22px] sm:h-[28px] w-auto select-none opacity-60 hover:opacity-100 transition-opacity duration-300"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 262 33"
    >
      <path
        className="fill-cyan-500"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M27 0C19.8 0 15.3 3.6 13.5 10.8C16.2 7.2 19.35 5.85 22.95 6.75C25.004 7.263 26.472 8.754 28.097 10.403C30.744 13.09 33.808 16.2 40.5 16.2C47.7 16.2 52.2 12.6 54 5.4C51.3 9 48.15 10.35 44.55 9.45C42.496 8.937 41.028 7.446 39.403 5.797C36.756 3.11 33.692 0 27 0ZM13.5 16.2C6.3 16.2 1.8 19.8 0 27C2.7 23.4 5.85 22.05 9.45 22.95C11.504 23.464 12.972 24.954 14.597 26.603C17.244 29.29 20.308 32.4 27 32.4C34.2 32.4 38.7 28.8 40.5 21.6C37.8 25.2 34.65 26.55 31.05 25.65C28.996 25.137 27.528 23.646 25.903 21.997C23.256 19.31 20.192 16.2 13.5 16.2Z"
      />
      <path
        className="fill-foreground/75 dark:fill-foreground/80"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M80.996 13.652H76.284V22.772C76.284 25.204 77.88 25.166 80.996 25.014V28.7C74.688 29.46 72.18 27.712 72.18 22.772V13.652H68.684V9.69996H72.18V4.59596L76.284 3.37996V9.69996H80.996V13.652ZM98.958 9.69996H103.062V28.7H98.958V25.964C97.514 27.978 95.272 29.194 92.308 29.194C87.14 29.194 82.846 24.824 82.846 19.2C82.846 13.538 87.14 9.20596 92.308 9.20596C95.272 9.20596 97.514 10.422 98.958 12.398V9.69996ZM92.954 25.28C96.374 25.28 98.958 22.734 98.958 19.2C98.958 15.666 96.374 13.12 92.954 13.12C89.534 13.12 86.95 15.666 86.95 19.2C86.95 22.734 89.534 25.28 92.954 25.28ZM109.902 6.84996C108.458 6.84996 107.28 5.63396 107.28 4.22796C107.281 3.53297 107.558 2.86682 108.049 2.37539C108.541 1.88395 109.207 1.60728 109.902 1.60596C110.597 1.60596 111.263 1.88395 111.755 2.37539C112.246 2.86682 112.523 3.53297 112.524 4.22796C112.524 5.63396 111.346 6.84996 109.902 6.84996ZM107.85 28.7V9.69996H111.954V28.7H107.85ZM116.704 28.7V0.959961H120.808V28.7H116.704ZM147.446 9.69996H151.778L145.812 28.7H141.784L137.832 15.894L133.842 28.7H129.814L123.848 9.69996H128.18L131.866 22.81L135.856 9.69996H139.77L143.722 22.81L147.446 9.69996ZM156.87 6.84996C155.426 6.84996 154.248 5.63396 154.248 4.22796C154.249 3.53297 154.526 2.86682 155.017 2.37539C155.509 1.88395 156.175 1.60728 156.87 1.60596C157.565 1.60728 158.231 1.88395 158.723 2.37539C159.214 2.86682 159.491 3.53297 159.492 4.22796C159.492 5.63396 158.314 6.84996 156.87 6.84996ZM154.818 28.7V9.69996H158.922V28.7H154.818ZM173.666 9.20596C177.922 9.20596 180.962 12.094 180.962 17.034V28.7H176.858V17.452C176.858 14.564 175.186 13.044 172.602 13.044C169.904 13.044 167.776 14.64 167.776 18.516V28.7H163.672V9.69996H167.776V12.132C169.03 10.156 171.082 9.20596 173.666 9.20596ZM200.418 2.09996H204.522V28.7H200.418V25.964C198.974 27.978 196.732 29.194 193.768 29.194C188.6 29.194 184.306 24.824 184.306 19.2C184.306 13.538 188.6 9.20596 193.768 9.20596C196.732 9.20596 198.974 10.422 200.418 12.398V2.09996ZM194.414 25.28C197.834 25.28 200.418 22.734 200.418 19.2C200.418 15.666 197.834 13.12 194.414 13.12C190.994 13.12 188.41 15.666 188.41 19.2C188.41 22.734 190.994 25.28 194.414 25.28ZM218.278 29.194C212.54 29.194 208.246 24.824 208.246 19.2C208.246 13.538 212.54 9.20596 218.278 9.20596C222.002 9.20596 225.232 11.144 226.752 14.108L223.218 16.16C222.382 14.374 220.52 13.234 218.24 13.234C214.896 13.234 212.35 15.78 212.35 19.2C212.35 22.62 214.896 25.166 218.24 25.166C220.52 25.166 222.382 23.988 223.294 22.24L226.828 24.254C225.232 27.256 222.002 29.194 218.278 29.194ZM233.592 14.944C233.592 18.402 243.814 16.312 243.814 23.342C243.814 27.142 240.508 29.194 236.404 29.194C232.604 29.194 229.868 27.484 228.652 24.748L232.186 22.696C232.794 24.406 234.314 25.432 236.404 25.432C238.228 25.432 239.634 24.824 239.634 23.304C239.634 19.922 229.412 21.822 229.412 15.02C229.412 11.448 232.49 9.20596 236.366 9.20596C239.482 9.20596 242.066 10.65 243.396 13.158L239.938 15.096C239.254 13.614 237.924 12.93 236.366 12.93C234.884 12.93 233.592 13.576 233.592 14.944ZM251.11 14.944C251.11 18.402 261.332 16.312 261.332 23.342C261.332 27.142 258.026 29.194 253.922 29.194C250.122 29.194 247.386 27.484 246.17 24.748L249.704 22.696C250.312 24.406 251.832 25.432 253.922 25.432C255.746 25.432 257.152 24.824 257.152 23.304C257.152 19.922 246.93 21.822 246.93 15.02C246.93 11.448 250.008 9.20596 253.884 9.20596C257 9.20596 259.584 10.65 260.914 13.158L257.456 15.096C256.772 13.614 255.442 12.93 253.884 12.93C252.402 12.93 251.11 13.576 251.11 14.944Z"
      />
    </svg>
  ),
];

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
    <div className="relative w-full min-h-[100dvh] bg-slate-950 flex flex-col justify-between md:justify-center md:gap-6 py-8 md:py-0 px-2 sm:px-6 overflow-hidden select-none isolate text-white">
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

      {/* Top Glass Navigation Bar */}
      <div className="absolute top-0 left-0 right-0 z-50 flex items-center justify-between px-6 py-4 backdrop-blur-md bg-slate-950/20 border-b border-white/5 pointer-events-auto">
        <div className="text-sm font-semibold tracking-wider text-cyan-300">BUILD RIGHT</div>
        <div className="flex gap-6 items-center">
          <button onClick={onDocsClick} className="text-sm font-medium text-slate-300 hover:text-white transition cursor-pointer">Docs</button>
          <button onClick={onAboutClick} className="text-sm font-medium text-slate-300 hover:text-white transition cursor-pointer">About Us</button>
          <button onClick={onPrimaryClick} className="text-sm font-medium bg-white/10 hover:bg-white/20 border border-white/20 rounded-full px-4 py-1.5 transition cursor-pointer">Login</button>
        </div>
      </div>

      {/* Permanent canvas background */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        {themeColors.length > 0 && <PixelCanvas colors={themeColors} gap={6} speed={30} />}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,rgba(2,6,23,0.85)_100%)] pointer-events-none" />
      </div>

      {/* Top Container: Tahoe Glass Header */}
      <div className="flex flex-col items-center justify-center text-center order-1 md:order-1 mt-28 sm:mt-0 pointer-events-none w-full">
        <h1 className="tahoe-glass-text flex flex-row items-center justify-center gap-1.5 sm:gap-4 lg:gap-6 px-1 w-full flex-wrap text-[2.8rem] xs:text-[3.2rem] sm:text-6xl md:text-8xl lg:text-9xl leading-none">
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
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-medium mb-5">
            Trusted by industry leaders
          </div>
          <div className="relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,white_15%,white_85%,transparent)]">
            <div className="flex w-max gap-12 py-1 animate-marquee">
              <div className="flex gap-12 items-center">{BRAND_LOGOS.map((Logo, i) => <Logo key={i} />)}</div>
              <div className="flex gap-12 items-center" aria-hidden="true">{BRAND_LOGOS.map((Logo, i) => <Logo key={`c-${i}`} />)}</div>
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

      {/* Desktop-only Marquee Block */}
      <div
        className={cn("hidden md:flex absolute bottom-8 left-0 right-0 w-full z-10 pointer-events-auto flex-col items-center justify-center gap-4 transition-all duration-1000 transform order-3 md:order-4", isLoaded ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8")}
        style={{ transitionDelay: "600ms" }}
      >
        <span className="text-xs uppercase tracking-wider text-slate-400 font-medium select-none">
          Trusted by industry leaders
        </span>
        <div className="relative w-full max-w-5xl overflow-hidden [mask-image:linear-gradient(to_right,transparent,white_15%,white_85%,transparent)]">
          <div className="flex w-max gap-16 py-3 animate-marquee">
            <div className="flex gap-16 items-center">{BRAND_LOGOS.map((Logo, i) => <Logo key={i} />)}</div>
            <div className="flex gap-16 items-center" aria-hidden="true">{BRAND_LOGOS.map((Logo, i) => <Logo key={`c-${i}`} />)}</div>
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
        "fixed bottom-6 sm:bottom-auto sm:top-6 left-1/2 -translate-x-1/2 z-50 pt-0 sm:pt-0 pointer-events-auto",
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

const getRoleBadge = (role) => {
  switch (role) {
    case "Supervisor":
      return <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">Supervisor 🟣</span>;
    case "Radio Operator":
      return <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Radio Operator 🟢</span>;
    case "Field Responder":
      return <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">Field Responder 🔵</span>;
    case "Command Staff":
      return <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/30">Command Staff 🔴</span>;
    default:
      return <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-300 border border-slate-500/30">{role}</span>;
  }
};

export default function PagerApp() {
  const BACKEND_URL = "https://dispatch-cjus.onrender.com";
  const WS_URL = "wss://dispatch-cjus.onrender.com/ws";

  const [auth, setAuth] = useState(null);
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [input, setInput] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [ws, setWs] = useState(null);
  const [loginData, setLoginData] = useState({ username: "", password: "", role: "Field Responder" });
  const [isRegistering, setIsRegistering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [registrationPending, setRegistrationPending] = useState(false);
  const [registrationToken, setRegistrationToken] = useState(null);
  const [registrationUsername, setRegistrationUsername] = useState(null);
  const [activeUsers, setActiveUsers] = useState([]);
  const messagesEndRef = useRef(null);
  const [view, setView] = useState("home");
  const [toasts, setToasts] = useState([]);
  const wsRef = useRef(null);
  const [myStatus, setMyStatus] = useState("available");
  const [typingUsers, setTypingUsers] = useState({});
  const [isTypingSent, setIsTypingSent] = useState(false);
  const typingTimeoutRef = useRef(null);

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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleLogin = async (e) => {
    e.preventDefault();
    const endpoint = isRegistering ? "/register" : "/login";

    if (isRegistering && loginData.password !== loginData.confirmPassword) {
      alert("Passwords do not match");
      return;
    }

    try {
      const res = await fetch(`${BACKEND_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => null);
        alert("Request failed: " + (errText || res.statusText));
        return;
      }

      const data = await res.json();
      if (isRegistering) {
        // registration flow: show verification step instead of auto-auth
        setRegistrationToken(data.access_token);
        setRegistrationUsername(data.username || loginData.username);
        setRegistrationPending(true);
      } else {
        setAuth(data);
        connectWebSocket(data.access_token, data.username);
      }
    } catch (e) {
      alert("Error: " + e.message);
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

    socket.onerror = () => alert("WebSocket error");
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
      { name: "About Us", view: "about", icon: Users },
      { name: "Login", view: "login", icon: LogIn }
    ];

    let content = null;

    if (view === "home") {
      content = (
        <PixelHero
          word1="Build Right"
          word2="Studios."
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
          className="min-h-screen flex items-center justify-center font-light relative overflow-hidden w-full px-4 py-24 sm:py-32"
          style={{
            background: `url("/dark_water_background.png") center center`,
            animation: "moveBackground 60s linear infinite",
          }}
        >
          <GlassFilter />
          <div className="mx-auto max-w-4xl w-full z-10 my-12">
            <GlassEffect className="rounded-[32px] p-8 md:p-12 w-full h-full text-white">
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
            </GlassEffect>
          </div>
        </div>
      );
    } else if (view === "about") {
      content = (
        <div
          className="min-h-screen flex items-center justify-center font-light relative overflow-hidden w-full px-4 py-24 sm:py-32"
          style={{
            background: `url("/dark_water_background.png") center center`,
            animation: "moveBackground 60s linear infinite",
          }}
        >
          <GlassFilter />
          <div className="mx-auto max-w-4xl w-full z-10 my-12">
            <GlassEffect className="rounded-[32px] p-8 md:p-12 w-full h-full text-white text-center">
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
            </GlassEffect>
          </div>
        </div>
      );
    } else if (view === "login") {
      const loginLabel = isRegistering ? "Create account" : "Welcome back";
      const loginSubLabel = isRegistering ? "Finish signup and join Dispatch" : "Sign in to your account";

      content = (
        <div
          className="min-h-screen h-full flex items-center justify-center font-light relative overflow-hidden w-full px-4 pt-24"
          style={{
            background: `url("/dark_water_background.png") center center`,
            animation: "moveBackground 60s linear infinite",
          }}
        >
          <GlassFilter />
          <div className="mx-auto grid min-h-screen max-w-7xl grid-cols-1 xl:grid-cols-[1.2fr_0.8fr] gap-10 px-6 py-10 lg:px-12 w-full items-center z-10 mt-12">
            <GlassEffect className="hidden xl:flex rounded-[32px] p-10 w-full h-full">
              <motion.section
                initial={{ opacity: 0, x: -80 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.7 }}
                className="relative flex h-full flex-col justify-between gap-10"
              >
                <div>
                  <div className="inline-flex items-center justify-center rounded-3xl bg-slate-800/80 px-4 py-2 text-xs uppercase tracking-[0.3em] text-slate-300 shadow-sm shadow-slate-950/20">
                    <span className="text-cyan-300">Build Right Studios</span>
                  </div>
                  <h2 className="mt-10 text-5xl font-extrabold tracking-tight text-white sm:text-6xl">
                    Dispatch Login
                  </h2>
                  <p className="mt-4 max-w-xl text-slate-400 sm:text-lg">
                    Fast real-time alerts and direct messages for your team.
                  </p>
                </div>

                <div className="relative flex min-h-[420px] items-center justify-center rounded-[28px] border border-white/10 bg-white/5 p-8 shadow-inner">
                  <div className="absolute inset-0 rounded-[28px] bg-[radial-gradient(circle_at_center,_rgba(59,130,246,0.14),_transparent_20%),radial-gradient(circle_at_top_left,_rgba(139,92,246,0.16),_transparent_22%)]" />
                  <div className="relative flex h-full w-full items-center justify-center">
                    <div className="absolute inset-0 rounded-[28px] border border-white/10" />
                    <div className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400/90 shadow-[0_0_0_12px_rgba(56,189,248,0.18)]" />

                    <div className="absolute left-[12%] top-[18%] w-32 rounded-3xl border border-white/20 bg-black/40 p-3 text-center text-xs uppercase tracking-[0.15em] text-slate-300 shadow-lg">
                      Real-time Alerts
                    </div>
                    <div className="absolute right-[10%] top-[20%] w-32 rounded-3xl border border-white/20 bg-black/40 p-3 text-center text-xs uppercase tracking-[0.15em] text-slate-300 shadow-lg">
                      Team Chat
                    </div>
                    <div className="absolute left-[10%] bottom-[18%] w-32 rounded-3xl border border-white/20 bg-black/40 p-3 text-center text-xs uppercase tracking-[0.15em] text-slate-300 shadow-lg">
                      Call Alerts
                    </div>
                    <div className="absolute right-[12%] bottom-[22%] w-32 rounded-3xl border border-white/20 bg-black/40 p-3 text-center text-xs uppercase tracking-[0.15em] text-slate-300 shadow-lg">
                      Broadcasts
                    </div>
                    <div className="absolute top-[46%] left-[48%] w-36 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20 bg-black/55 p-4 text-center text-sm font-semibold text-white shadow-xl">
                      Dispatch Hub
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 text-sm text-slate-500">
                  <div className="rounded-3xl border border-white/10 bg-black/40 p-4 text-slate-300">
                    <p className="font-semibold text-slate-100">All sign in and signup fields use the same design.</p>
                    <p className="mt-2 text-slate-400">No Google button. Just username, password, and strong Dispatch branding.</p>
                  </div>
                </div>
              </motion.section>
            </GlassEffect>

            <GlassEffect className="rounded-[32px] p-10 w-full h-full">
              <motion.section
                initial={{ opacity: 0, x: 80 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.7, delay: 0.1 }}
                className="relative flex h-full flex-col justify-between"
              >
                <div className="mb-8 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm uppercase tracking-[0.25em] text-cyan-400/80">Dispatch login</p>
                    <h1 className="mt-4 text-3xl font-extrabold text-white">{loginLabel}</h1>
                    <p className="mt-2 text-slate-300">{loginSubLabel}</p>
                  </div>
                </div>

                {registrationPending ? (
                  <div className="space-y-6 rounded-[28px] border border-white/10 bg-white/5 p-8 text-center">
                    <p className="text-sm uppercase tracking-[0.3em] text-cyan-300">Verify account</p>
                    <p className="text-slate-300">Registration succeeded for <span className="font-semibold text-white">{registrationUsername}</span>.</p>
                    <button
                      onClick={() => {
                        const authObj = { access_token: registrationToken, token_type: "bearer", username: registrationUsername };
                        setAuth(authObj);
                        connectWebSocket(registrationToken, registrationUsername);
                        setRegistrationPending(false);
                        setRegistrationToken(null);
                        setIsRegistering(false);
                      }}
                      className="mt-4 inline-flex w-full items-center justify-center rounded-3xl bg-white/20 border border-white/30 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/30 hover:scale-[1.02] active:scale-[0.98]"
                      style={{ transitionTimingFunction: "cubic-bezier(0.175, 0.885, 0.32, 2.2)" }}
                    >
                      Verify & Continue
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleLogin} className="space-y-6">
                    <div className="space-y-3">
                      <label className="block text-sm font-medium text-slate-200">Username</label>
                      <input
                        type="text"
                        placeholder="Username"
                        value={loginData.username}
                        onChange={(e) => setLoginData({ ...loginData, username: e.target.value })}
                        className="w-full rounded-3xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder-slate-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                      />
                    </div>

                    {isRegistering && (
                      <div className="space-y-3">
                        <label className="block text-sm font-medium text-slate-200">Email (optional)</label>
                        <input
                          type="email"
                          placeholder="you@company.com"
                          value={loginData.email || ""}
                          onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                          className="w-full rounded-3xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder-slate-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                        />
                      </div>
                    )}

                    {isRegistering && (
                      <div className="space-y-3">
                        <label className="block text-sm font-medium text-slate-200">Operational Role</label>
                        <select
                          value={loginData.role || "Field Responder"}
                          onChange={(e) => setLoginData({ ...loginData, role: e.target.value })}
                          className="w-full rounded-3xl border border-white/20 bg-slate-900 px-4 py-3 text-white placeholder-slate-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                        >
                          <option value="Supervisor">Supervisor</option>
                          <option value="Radio Operator">Radio Operator</option>
                          <option value="Field Responder">Field Responder</option>
                          <option value="Command Staff">Command Staff</option>
                        </select>
                      </div>
                    )}

                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-sm text-slate-300">
                        <label className="font-medium">Password</label>
                      </div>
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          placeholder="Enter your password"
                          value={loginData.password}
                          onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                          className="w-full rounded-3xl border border-white/20 bg-white/10 px-4 py-3 pr-12 text-white placeholder-slate-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-100"
                        >
                          {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                        </button>
                      </div>
                    </div>

                    {isRegistering && (
                      <div className="space-y-3">
                        <label className="block text-sm font-medium text-slate-200">Confirm Password</label>
                        <input
                          type={showPassword ? "text" : "password"}
                          placeholder="Confirm password"
                          value={loginData.confirmPassword || ""}
                          onChange={(e) => setLoginData({ ...loginData, confirmPassword: e.target.value })}
                          className="w-full rounded-3xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder-slate-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      className="w-full rounded-3xl bg-white/20 border border-white/30 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/30 hover:scale-[1.02] active:scale-[0.98] outline-none"
                      style={{ transitionTimingFunction: "cubic-bezier(0.175, 0.885, 0.32, 2.2)" }}
                    >
                      {isRegistering ? "Create Account" : "Sign in →"}
                    </button>
                  </form>
                )}

                <div className="mt-6 flex flex-col gap-4 text-sm text-slate-300 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    onClick={() => {
                      setIsRegistering(!isRegistering);
                      setLoginData({ username: "", password: "", confirmPassword: "", email: "" });
                      setRegistrationPending(false);
                    }}
                    className="font-medium text-cyan-300 hover:text-cyan-200"
                  >
                    {isRegistering ? "Already have an account? Login" : "Don't have an account? Create one"}
                  </button>
                  {!isRegistering && <span className="text-slate-400">Forgot password?</span>}
                </div>
              </motion.section>
            </GlassEffect>
          </div>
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

      <div className="max-w-7xl mx-auto px-4 py-6">
        <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold">Build Right Studios Dispatch</h1>
            <p className="text-slate-400">Real-time alerts & direct messages</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-2xl px-3 py-2">
              <span className={cn("h-2.5 w-2.5 rounded-full", STATUS_COLORS[myStatus] || "bg-emerald-400")} />
              <select
                value={myStatus}
                onChange={handleStatusChange}
                className="bg-transparent text-sm text-white focus:outline-none cursor-pointer border-none font-semibold"
              >
                <option value="available" className="bg-slate-900 text-white">🟢 Available</option>
                <option value="busy" className="bg-slate-900 text-white">🟡 Busy</option>
                <option value="dnd" className="bg-slate-900 text-white">🔴 Do Not Disturb</option>
              </select>
            </div>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700"
            >
              <LogOut size={18} /> Logout
            </button>
          </div>
        </header>

        <main className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-6">
          <aside className="space-y-6 order-2 xl:order-1">
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold">Online Users</h2>
                <span className="text-slate-400 text-sm">{activeUsers.length}</span>
              </div>
              <div className="space-y-2">
                {activeUsers.map((userObj) => {
                  const isString = typeof userObj === "string";
                  const username = isString ? userObj : userObj.username;
                  const role = isString ? "Field Responder" : (userObj.role || "Field Responder");
                  const status = isString ? "available" : (userObj.status || "available");

                  return (
                    <button
                      key={username}
                      onClick={() => setSelectedUser(username)}
                      className={`flex flex-col gap-1.5 w-full rounded-xl p-3 text-left transition ${
                        selectedUser === username
                          ? "bg-indigo-600/20 border border-indigo-500"
                          : "bg-slate-800 border border-slate-700 hover:bg-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-2">
                          <span className={cn("h-2.5 w-2.5 rounded-full", STATUS_COLORS[status] || "bg-emerald-400")} />
                          <span className="font-semibold text-sm">{username}</span>
                        </div>
                        {selectedUser === username && <span className="text-indigo-300 text-xs">Selected</span>}
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {getRoleBadge(role)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
              <button
                onClick={handleCallAlert}
                className="w-full rounded-xl bg-rose-600 px-4 py-3 font-semibold hover:bg-rose-500"
              >
                <Phone size={18} className="inline-block mr-2" />
                {selectedUser ? `Call ${selectedUser}` : "General Call Alert"}
              </button>
              <button
                onClick={handleBroadcast}
                className="w-full rounded-xl bg-amber-500 text-slate-950 px-4 py-3 font-semibold hover:bg-amber-400"
              >
                <Bell size={18} className="inline-block mr-2" /> Broadcast Alert
              </button>
            </section>
          </aside>

          <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-950/20 backdrop-blur-md p-6 order-1 xl:order-2">
            <ShaderBackground />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(56,189,248,0.12),transparent_35%),radial-gradient(circle_at_bottom_right,rgba(168,85,247,0.1),transparent_40%)]" />
            <div className="relative flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-semibold">Messages</h2>
                <p className="text-slate-400">{selectedUser ? `Direct chat with ${selectedUser}` : "Global channel"}</p>
              </div>
              <div className="flex items-center gap-2 text-slate-400">
                <Users size={18} /> {users.length} registered users
              </div>
            </div>

            <div className="max-h-[56vh] space-y-3 overflow-y-auto rounded-3xl border border-slate-800 bg-slate-950/40 p-5 shadow-inner">
              {messages.map((message, idx) => {
                const isSelf = message.sender === auth.username || message.caller === auth.username;
                const timestampStr = new Date(message.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                // 1. User Join Event
                if (message.type === "user_join") {
                  return (
                    <div key={`msg-${idx}-${message.timestamp || idx}`} className="flex justify-center py-1">
                      <Alert variant="success" appearance="light" size="sm" className="max-w-[400px]">
                        <AlertIcon>
                          <RiUserAddLine className="h-4 w-4" />
                        </AlertIcon>
                        <AlertContent className="flex items-center justify-between w-full gap-4">
                          <span className="text-slate-300 font-semibold text-xs">
                            {message.username} joined the dispatch
                          </span>
                          <span className="text-[10px] text-slate-500 whitespace-nowrap">{timestampStr}</span>
                        </AlertContent>
                      </Alert>
                    </div>
                  );
                }

                // 2. User Left Event
                if (message.type === "user_left") {
                  return (
                    <div key={`msg-${idx}-${message.timestamp || idx}`} className="flex justify-center py-1">
                      <Alert variant="destructive" appearance="light" size="sm" className="max-w-[400px]">
                        <AlertIcon>
                          <RiUserSharedLine className="h-4 w-4" />
                        </AlertIcon>
                        <AlertContent className="flex items-center justify-between w-full gap-4">
                          <span className="text-slate-300 font-semibold text-xs">
                            {message.username} left the dispatch
                          </span>
                          <span className="text-[10px] text-slate-500 whitespace-nowrap">{timestampStr}</span>
                        </AlertContent>
                      </Alert>
                    </div>
                  );
                }

                // 3. Broadcast Event
                if (message.type === "broadcast") {
                  return (
                    <Alert key={`msg-${idx}-${message.timestamp || idx}`} variant="warning" appearance="solid" size="md">
                      <AlertIcon>
                        <RiAlertFill className="h-5 w-5 text-slate-950" />
                      </AlertIcon>
                      <AlertContent className="w-full">
                        <AlertTitle className="text-slate-950 font-bold flex items-center justify-between">
                          <span>📢 EMERGENCY BROADCAST</span>
                          <span className="text-xs text-slate-800">{timestampStr}</span>
                        </AlertTitle>
                        <AlertDescription className="text-slate-900 font-medium mt-1">
                          <p>{message.content}</p>
                          <div className="mt-2 flex items-center justify-between gap-4">
                            <span className="text-xs text-slate-800">Sent by: {message.sender}</span>
                            <Button 
                              variant="mono" 
                              size="sm" 
                              onClick={() => alert("Broadcast Alert Acknowledged")}
                              className="bg-slate-950 text-white hover:bg-slate-900 border-none font-semibold text-xs py-1 px-3 rounded-lg"
                            >
                              Acknowledge
                            </Button>
                          </div>
                        </AlertDescription>
                      </AlertContent>
                    </Alert>
                  );
                }

                // 4. Call Initiated / Call Alert Event
                if (message.type === "call_initiated" || message.type === "call_alert") {
                  const caller = message.caller || message.sender;
                  const isGeneral = !message.targets || message.targets.length === 0;
                  
                  return (
                    <Alert key={`msg-${idx}-${message.timestamp || idx}`} variant="destructive" appearance="light" size="md" className="border-rose-500/40 bg-rose-950/20">
                      <AlertIcon>
                        <RiVolumeUpLine className="h-5 w-5 text-rose-400 animate-pulse" />
                      </AlertIcon>
                      <AlertContent className="w-full">
                        <AlertTitle className="text-rose-400 font-extrabold flex items-center justify-between">
                          <span>🚨 EMERGENCY CALL INITIATED</span>
                          <span className="text-xs text-slate-400">{timestampStr}</span>
                        </AlertTitle>
                        <AlertDescription className="text-slate-300 mt-1">
                          <p className="font-semibold text-white">
                            {caller} triggered an emergency voice alert.
                          </p>
                          <p className="text-xs text-slate-400 mt-1">
                            Targets: {isGeneral ? "All Dispatchers" : message.targets.join(", ")}
                          </p>
                          {!isSelf && (
                            <div className="mt-2.5">
                              <Button 
                                variant="destructive" 
                                size="sm" 
                                onClick={() => alert("Emergency call acknowledged")}
                                className="font-bold text-xs"
                              >
                                Respond / Acknowledge
                              </Button>
                            </div>
                          )}
                        </AlertDescription>
                      </AlertContent>
                    </Alert>
                  );
                }

                // 5. Direct Messages (Incoming or Sent)
                if (message.type === "dm" || message.type === "dm_sent") {
                  const isIncoming = message.type === "dm";
                  const sender = isIncoming ? message.sender : auth.username;
                  const target = isIncoming ? auth.username : message.target;
                  const role = message.role || "Field Responder";

                  return (
                    <Alert key={`msg-${idx}-${message.timestamp || idx}`} variant="info" appearance="outline" size="md" className="border-sky-500/25 bg-sky-950/10">
                      <AlertIcon>
                        <RiMessage3Line className="h-5 w-5 text-sky-400" />
                      </AlertIcon>
                      <AlertContent className="w-full">
                        <AlertTitle className="text-sky-300 font-bold flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <span>💬 {isIncoming ? `Direct Message from ${sender}` : `Direct Message to ${target}`}</span>
                            {isIncoming && getRoleBadge(role)}
                          </div>
                          <span className="text-xs text-slate-400">{timestampStr}</span>
                        </AlertTitle>
                        <AlertDescription className="text-slate-100 mt-1">
                          <p>{message.content}</p>
                          {isIncoming && (
                            <div className="mt-2.5">
                              <Button 
                                variant="primary" 
                                mode="link" 
                                underlined="solid"
                                size="sm"
                                onClick={() => setSelectedUser(sender)}
                                className="text-xs font-semibold text-sky-400 hover:text-sky-300"
                              >
                                Reply Direct
                              </Button>
                            </div>
                          )}
                        </AlertDescription>
                      </AlertContent>
                    </Alert>
                  );
                }

                // 6. Channel Messages (Global Chat)
                const role = message.role || "Field Responder";
                return (
                  <Alert key={`msg-${idx}-${message.timestamp || idx}`} variant="mono" appearance="outline" size="md" className="border-slate-800 bg-slate-950/60">
                    <AlertIcon>
                      <RiMessage3Line className="h-5 w-5 text-slate-400" />
                    </AlertIcon>
                    <AlertContent className="w-full">
                      <AlertTitle className="text-indigo-400 font-bold flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <span>{message.sender}</span>
                          {getRoleBadge(role)}
                        </div>
                        <span className="text-xs text-slate-500">{timestampStr}</span>
                      </AlertTitle>
                      <AlertDescription className="text-slate-200 mt-1">
                        <p>{message.content || JSON.stringify(message)}</p>
                        {!isSelf && (
                          <div className="mt-2 flex gap-3">
                            <Button 
                              variant="primary" 
                              mode="link" 
                              underlined="solid"
                              size="sm"
                              onClick={() => setSelectedUser(message.sender)}
                              className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold"
                            >
                              Reply DM
                            </Button>
                            <Button 
                              variant="primary" 
                              mode="link" 
                              underline="solid"
                              size="sm"
                              onClick={() => {
                                setSelectedUser(message.sender);
                                setTimeout(() => {
                                  // Trigger call to the specific selected user
                                  const msg = {
                                    type: "call_alert",
                                    targets: [message.sender],
                                    content: `Calling ${message.sender}`,
                                  };
                                  if (ws) ws.send(JSON.stringify(msg));
                                }, 50);
                              }}
                              className="text-xs text-rose-400 hover:text-rose-300 font-semibold flex items-center gap-1"
                            >
                              <RiPhoneLine className="h-3.5 w-3.5" /> Call User
                            </Button>
                          </div>
                        )}
                      </AlertDescription>
                    </AlertContent>
                  </Alert>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            <div className="h-6 mt-2 flex items-center">
              {typingUsernames.length > 0 && (
                <div className="flex items-center gap-2 text-xs text-indigo-400 px-2 py-0.5">
                  <span className="font-semibold">
                    {typingUsernames.join(", ")} {typingUsernames.length === 1 ? "is" : "are"} typing
                  </span>
                  <span className="flex gap-0.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </span>
                </div>
              )}
            </div>

            <form onSubmit={handleSendMessage} className="mt-2 flex flex-col gap-4 sm:flex-row">
              <input
                value={input}
                onChange={handleInputChange}
                placeholder={selectedUser ? `Message ${selectedUser}` : "Message the channel"}
                className="flex-1 rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-500"
              >
                <Send size={18} /> Send
              </button>
            </form>
          </section>
        </main>
      </div>
    </div>
  );
}
