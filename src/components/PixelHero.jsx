import React, { useState, useEffect } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "../lib/utils";
import { PixelCanvas } from "./PixelCanvas";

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

export const PixelHero = React.memo(({
  word1 = "Build Right",
  word2 = "Studios.",
  description = "Interfaces with refined motion. Real-time dispatcher page system and team emergency alerts.",
  primaryCta = "Go to Login",
  primaryCtaMobile = "Login",
  onPrimaryClick,
}) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [themeColors, setThemeColors] = useState([]);

  useEffect(() => {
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
        className={cn(
          "pointer-events-auto flex flex-row items-center justify-center gap-3 mt-4 md:mt-10 mb-4 md:mb-0 order-4 md:order-3 transition-all duration-1000 transform px-1",
          isLoaded ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
        )}
        style={{ transitionDelay: "450ms" }}
      >
        <button
          onClick={onPrimaryClick}
          className="relative inline-flex h-10 md:h-12 items-center justify-center gap-1.5 md:gap-2 rounded-xl bg-gradient-to-b from-blue-600/90 to-blue-600 px-4 md:px-8 text-xs md:text-sm font-semibold text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.3),0_2px_4px_rgba(0,0,0,0.15),0_12px_24px_rgba(0,0,0,0.15)] ring-1 ring-blue-500/20 transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
        >
          <span className="inline md:hidden">{primaryCtaMobile}</span>
          <span className="hidden md:inline">{primaryCta}</span>
          <ArrowRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
        </button>
      </div>

      <div
        className={cn(
          "hidden md:flex mt-12 w-full z-10 pointer-events-auto flex-col items-center justify-center gap-4 transition-all duration-1000 transform order-3 md:order-4",
          isLoaded ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8"
        )}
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
                  <span className="text-slate-700 text-xs">✦</span>
                </span>
              ))}
            </div>
            <div className="flex gap-14 items-center" aria-hidden="true">
              {SPONSORS.map((s, i) => (
                <span key={`c-${i}`} className="flex items-center gap-4">
                  <SponsorItem {...s} />
                  <span className="text-slate-700 text-xs">✦</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

PixelHero.displayName = "PixelHero";
