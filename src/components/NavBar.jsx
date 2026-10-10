import React from "react";
import { motion } from "framer-motion";
import { cn } from "../lib/utils";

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
              type="button"
              aria-label={item.name}
              aria-current={isActive ? "page" : undefined}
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
