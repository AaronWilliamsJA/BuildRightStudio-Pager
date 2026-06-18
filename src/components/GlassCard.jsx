import React from "react";
import { cn } from "../utils/helpers";

export const GlassCard = ({ children, className, ...props }) => {
  return (
    <div 
      className={cn(
        "rounded-[32px] p-8 md:p-12 text-white bg-slate-900/80 border border-slate-800 backdrop-blur-sm shadow-2xl",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
};
