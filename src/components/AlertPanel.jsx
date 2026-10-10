import React from "react";
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from "./ui/alert-1";
import { cn } from "../lib/utils";
import {
  RiAlertFill,
  RiCheckboxCircleFill,
  RiErrorWarningFill,
  RiInformationFill,
  RiMessage3Line,
} from "@remixicon/react";

const DEFAULT_ICONS = {
  success: RiCheckboxCircleFill,
  destructive: RiErrorWarningFill,
  warning: RiAlertFill,
  info: RiInformationFill,
  primary: RiMessage3Line,
};

export const AlertPanel = React.memo(({ toasts, onCloseToast }) => {
  return (
    <div
      className="pointer-events-none fixed left-1/2 top-3 z-[9999] flex w-[calc(100%-24px)] max-w-[380px] -translate-x-1/2 flex-col gap-2 sm:left-auto sm:right-5 sm:top-5 sm:translate-x-0"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const IconComp = DEFAULT_ICONS[toast.type] || RiInformationFill;
        const solid = toast.type === "warning";
        return (
          <Alert
            key={toast.id}
            variant={toast.type}
            appearance={solid ? "solid" : "light"}
            size="md"
            close
            onClose={() => onCloseToast(toast.id)}
            onClick={toast.onClick}
            className={cn("pointer-events-auto border border-slate-800/80 shadow-2xl backdrop-blur-lg", toast.onClick && "cursor-pointer")}
          >
            <AlertIcon>
              <IconComp className={cn("h-5 w-5", solid && "text-slate-950")} />
            </AlertIcon>
            <AlertContent className="w-full">
              <AlertTitle className={cn("text-sm font-bold", solid && "text-slate-950")}>{toast.title}</AlertTitle>
              {toast.description && (
                <AlertDescription className={cn("mt-0.5 text-xs", solid ? "font-semibold text-slate-900" : "text-slate-300")}>
                  {toast.description}
                </AlertDescription>
              )}
            </AlertContent>
          </Alert>
        );
      })}
    </div>
  );
});

AlertPanel.displayName = "AlertPanel";
