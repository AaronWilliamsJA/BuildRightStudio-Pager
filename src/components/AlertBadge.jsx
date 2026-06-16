import * as React from "react";
import { cn } from "../lib/utils";

const badgeStyles = {
  error: "bg-red-500",
  success: "bg-emerald-500",
  info: "bg-blue-500",
};

export function AlertBadge({ className, variant = "info", icon: Icon, label, action, ...props }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-white", badgeStyles[variant], className)} {...props}>
      <span className="inline-flex items-center gap-1.5">
        {Icon && <Icon className="h-4 w-4" aria-hidden={true} />}
        {label}
      </span>
      {action && (
        <>
          <span className={cn("h-5 w-px", variant === "error" && "bg-red-400", variant === "success" && "bg-emerald-400", variant === "info" && "bg-blue-400")} />
          <a href={action.href} className="inline-flex items-center gap-1.5 text-white/90 hover:text-white">
            {action.label}
            {action.icon && <action.icon className="h-4 w-4" aria-hidden={true} />}
          </a>
        </>
      )}
    </span>
  );
}
