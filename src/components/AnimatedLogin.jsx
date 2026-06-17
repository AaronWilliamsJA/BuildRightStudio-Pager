import React, { useState, useEffect, useRef } from "react";
import { motion, useAnimation, useInView, useMotionTemplate, useMotionValue } from "framer-motion";
import { Bell, Phone, Shield, Users, AlertTriangle, MapPin, Wifi, Send, Activity } from "lucide-react";
import { cn } from "../lib/utils";

/* ==========================================================================
 * AnimatedInput – Input with radial blue glow that follows the cursor
 * ========================================================================== */
export const AnimatedInput = React.forwardRef(function AnimatedInput(
  { className, type, ...props },
  ref
) {
  const radius = 100;
  const [visible, setVisible] = useState(false);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  function handleMouseMove({ currentTarget, clientX, clientY }) {
    const { left, top } = currentTarget.getBoundingClientRect();
    mouseX.set(clientX - left);
    mouseY.set(clientY - top);
  }

  const background = useMotionTemplate`
    radial-gradient(
      ${visible ? radius + "px" : "0px"} circle at ${mouseX}px ${mouseY}px,
      #3b82f6,
      transparent 80%
    )
  `;

  return (
    <motion.div
      style={{ background }}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      className="group/input rounded-lg p-[2px] transition duration-300"
    >
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-md border-none bg-zinc-800 px-3 py-2 text-sm text-white transition duration-400 placeholder:text-neutral-500 focus-visible:ring-[2px] focus-visible:ring-neutral-600 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 shadow-[0px_0px_1px_1px_#404040]",
          className
        )}
        ref={ref}
        {...props}
      />
    </motion.div>
  );
});

AnimatedInput.displayName = "AnimatedInput";

/* ==========================================================================
 * BoxReveal – Animated entrance: content fades-up while a coloured slab
 *             slides across to "reveal" it
 * ========================================================================== */
export function BoxReveal({
  children,
  width = "fit-content",
  boxColor,
  duration,
  overflow = "hidden",
  className,
}) {
  const mainControls = useAnimation();
  const slideControls = useAnimation();
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true });

  useEffect(() => {
    if (isInView) {
      slideControls.start("visible");
      mainControls.start("visible");
    } else {
      slideControls.start("hidden");
      mainControls.start("hidden");
    }
  }, [isInView, mainControls, slideControls]);

  return (
    <section
      ref={ref}
      style={{ position: "relative", width, overflow }}
      className={className}
    >
      <motion.div
        variants={{
          hidden: { opacity: 0, y: 75 },
          visible: { opacity: 1, y: 0 },
        }}
        initial="hidden"
        animate={mainControls}
        transition={{ duration: duration ?? 0.5, delay: 0.25 }}
      >
        {children}
      </motion.div>
      <motion.div
        variants={{ hidden: { left: 0 }, visible: { left: "100%" } }}
        initial="hidden"
        animate={slideControls}
        transition={{ duration: duration ?? 0.5, ease: "easeIn" }}
        style={{
          position: "absolute",
          top: 4,
          bottom: 4,
          left: 0,
          right: 0,
          zIndex: 20,
          background: boxColor ?? "#5046e6",
          borderRadius: 4,
        }}
      />
    </section>
  );
}

/* ==========================================================================
 * LoginRipple – Concentric pulsing rings behind the orbit display
 * ========================================================================== */
export function LoginRipple({
  mainCircleSize = 210,
  mainCircleOpacity = 0.24,
  numCircles = 11,
  className = "",
}) {
  return (
    <section
      className={cn(
        "absolute inset-0 flex items-center justify-center overflow-hidden",
        "[mask-image:linear-gradient(to_bottom,white,transparent)]",
        className
      )}
      style={{ background: "rgba(2, 6, 23, 0.85)" }}
    >
      {Array.from({ length: numCircles }, (_, i) => {
        const size = mainCircleSize + i * 70;
        const opacity = mainCircleOpacity - i * 0.03;
        const animationDelay = `${i * 0.06}s`;
        const borderStyle = i === numCircles - 1 ? "dashed" : "solid";
        const borderOpacity = 5 + i * 5;

        return (
          <span
            key={i}
            className="absolute animate-ripple rounded-full border"
            style={{
              width: `${size}px`,
              height: `${size}px`,
              opacity,
              animationDelay,
              borderStyle,
              borderWidth: "1px",
              borderColor: `rgba(148, 163, 184, ${borderOpacity / 100})`,
              background: "rgba(248, 250, 252, 0.03)",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
            }}
          />
        );
      })}
    </section>
  );
}

/* ==========================================================================
 * OrbitingCircles – Wrapper that makes its children orbit a centre point
 * ========================================================================== */
export function OrbitingCircles({
  className,
  children,
  reverse = false,
  duration = 20,
  delay = 10,
  radius = 50,
  path = true,
}) {
  return (
    <>
      {path && (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="pointer-events-none absolute inset-0 w-full h-full"
        >
          <circle
            className="stroke-white/10"
            strokeWidth="1"
            cx="50%"
            cy="50%"
            r={radius}
            fill="none"
          />
        </svg>
      )}
      <div
        style={{
          "--duration": duration,
          "--radius": radius,
          "--delay": -delay,
        }}
        className={cn(
          "pointer-events-none absolute inset-0 transform-gpu animate-orbit flex items-center justify-center",
          "[animation-delay:calc(var(--delay)*1000ms)]",
          reverse && "[animation-direction:reverse]",
        )}
      >
        <div
          className={cn(
            "flex items-center justify-center rounded-full",
            className
          )}
        >
          {children}
        </div>
      </div>
    </>
  );
}

/* ==========================================================================
 * DispatchOrbitDisplay – Centre "Dispatch Hub" text with orbiting icons
 * ========================================================================== */
const DISPATCH_ORBIT_ICONS = [
  { icon: Bell,          cls: "w-[30px] h-[30px] border-none bg-transparent", iconCls: "w-3.5 h-3.5", duration: 20, delay: 20, radius: 100, path: false, reverse: false },
  { icon: Phone,         cls: "w-[30px] h-[30px] border-none bg-transparent", iconCls: "w-3.5 h-3.5", duration: 20, delay: 10, radius: 100, path: false, reverse: false },
  { icon: Shield,        cls: "w-[50px] h-[50px] border-none bg-transparent", iconCls: "w-5 h-5",     radius: 210, duration: 20, path: false, reverse: false },
  { icon: Users,         cls: "w-[50px] h-[50px] border-none bg-transparent", iconCls: "w-5 h-5",     radius: 210, duration: 20, delay: 20, path: false, reverse: false },
  { icon: AlertTriangle, cls: "w-[30px] h-[30px] border-none bg-transparent", iconCls: "w-3.5 h-3.5", duration: 20, delay: 20, radius: 150, path: false, reverse: true },
  { icon: MapPin,        cls: "w-[30px] h-[30px] border-none bg-transparent", iconCls: "w-3.5 h-3.5", duration: 20, delay: 10, radius: 150, path: false, reverse: true },
  { icon: Send,          cls: "w-[50px] h-[50px] border-none bg-transparent", iconCls: "w-5 h-5",     radius: 270, duration: 20, path: false, reverse: true },
  { icon: Activity,      cls: "w-[50px] h-[50px] border-none bg-transparent", iconCls: "w-5 h-5",     radius: 270, duration: 20, delay: 60, path: false, reverse: true },
  { icon: Wifi,          cls: "w-[50px] h-[50px] border-none bg-transparent", iconCls: "w-5 h-5",     radius: 320, duration: 20, delay: 20, path: false, reverse: false },
];

export function DispatchOrbitDisplay() {
  return (
    <section className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-lg">
      <span className="pointer-events-none whitespace-pre-wrap bg-gradient-to-b from-white to-slate-900/10 bg-clip-text text-center text-7xl font-semibold leading-none text-transparent">
        Dispatch Hub
      </span>
      {DISPATCH_ORBIT_ICONS.map((item, index) => {
        const Icon = item.icon;
        return (
          <OrbitingCircles
            key={index}
            className={item.cls}
            duration={item.duration}
            delay={item.delay}
            radius={item.radius}
            path={item.path}
            reverse={item.reverse}
          >
            <Icon className={cn(item.iconCls, "text-cyan-400")} />
          </OrbitingCircles>
        );
      })}
    </section>
  );
}

/* ==========================================================================
 * BottomGradient – Subtle gradient line under buttons on hover
 * ========================================================================== */
export function BottomGradient() {
  return (
    <>
      <span className="group-hover/btn:opacity-100 block transition duration-500 opacity-0 absolute h-px w-full -bottom-px inset-x-0 bg-gradient-to-r from-transparent via-cyan-500 to-transparent" />
      <span className="group-hover/btn:opacity-100 blur-sm block transition duration-500 opacity-0 absolute h-px w-1/2 mx-auto -bottom-px inset-x-10 bg-gradient-to-r from-transparent via-indigo-500 to-transparent" />
    </>
  );
}
