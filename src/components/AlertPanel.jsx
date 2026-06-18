import React from "react";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "./ui/alert-1";
import { cn } from "../utils/helpers";
import { 
  RiAlertFill, 
  RiUserAddLine, 
  RiUserSharedLine, 
  RiVolumeUpLine, 
  RiMessage3Line 
} from "@remixicon/react";

export const AlertPanel = React.memo(({ toasts, onCloseToast }) => {
  return (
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
            onClose={() => onCloseToast(toast.id)}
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
  );
});

AlertPanel.displayName = "AlertPanel";
