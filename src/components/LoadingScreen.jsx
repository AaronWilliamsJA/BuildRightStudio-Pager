import React from "react";
import { Loader2 } from "lucide-react";

export const LoadingScreen = ({ message = "Loading, please wait..." }) => {
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
      <Loader2 className="h-8 w-8 text-cyan-400 animate-spin mb-4" />
      <p className="text-sm font-light text-slate-400">{message}</p>
    </div>
  );
};
