import * as React from 'react';
import { cn } from '../../lib/utils';
import { Button } from './button-1';
import { cva } from 'class-variance-authority';
import { X } from 'lucide-react';

const alertVariants = cva('flex items-stretch w-full gap-2 group-[.toaster]:w-(--width)', {
  variants: {
    variant: {
      secondary: '',
      primary: '',
      destructive: '',
      success: '',
      info: '',
      mono: '',
      warning: '',
    },
    icon: {
      primary: '',
      destructive: '',
      success: '',
      info: '',
      warning: '',
    },
    appearance: {
      solid: '',
      outline: '',
      light: '',
      stroke: 'text-white',
    },
    size: {
      lg: 'rounded-2xl p-5 gap-4 text-base [&>[data-slot=alert-icon]>svg]:size-6 *:data-slot=alert-icon:mt-0.5 [&_[data-slot=alert-close]]:mt-1',
      md: 'rounded-xl p-4 gap-3 text-sm [&>[data-slot=alert-icon]>svg]:size-5 *:data-slot=alert-icon:mt-0 [&_[data-slot=alert-close]]:mt-0.5',
      sm: 'rounded-lg px-3 py-2.5 gap-2 text-xs [&>[data-slot=alert-icon]>svg]:size-4 *:data-alert-icon:mt-0.5 [&_[data-slot=alert-close]]:mt-0.25 [&_[data-slot=alert-close]_svg]:size-3.5',
    },
  },
  compoundVariants: [
    /* Solid */
    {
      variant: 'secondary',
      appearance: 'solid',
      className: 'bg-slate-800 border border-slate-700/50 text-white',
    },
    {
      variant: 'primary',
      appearance: 'solid',
      className: 'bg-indigo-600 text-white shadow-md shadow-indigo-950/20',
    },
    {
      variant: 'destructive',
      appearance: 'solid',
      className: 'bg-rose-600 text-white shadow-md shadow-rose-950/20',
    },
    {
      variant: 'success',
      appearance: 'solid',
      className: 'bg-emerald-600 text-white shadow-md shadow-emerald-950/20',
    },
    {
      variant: 'info',
      appearance: 'solid',
      className: 'bg-sky-600 text-white shadow-md shadow-sky-950/20',
    },
    {
      variant: 'warning',
      appearance: 'solid',
      className: 'bg-amber-500 text-slate-950 shadow-md shadow-amber-950/20',
    },
    {
      variant: 'mono',
      appearance: 'solid',
      className: 'bg-slate-950 border border-slate-800 text-white',
    },

    /* Outline */
    {
      variant: 'secondary',
      appearance: 'outline',
      className: 'border border-slate-700 bg-slate-900/60 text-slate-200 [&_[data-slot=alert-close]]:text-slate-400',
    },
    {
      variant: 'primary',
      appearance: 'outline',
      className: 'border border-indigo-500/50 bg-indigo-950/20 text-indigo-300 [&_[data-slot=alert-close]]:text-indigo-400',
    },
    {
      variant: 'destructive',
      appearance: 'outline',
      className: 'border border-rose-500/50 bg-rose-950/20 text-rose-300 [&_[data-slot=alert-close]]:text-rose-400',
    },
    {
      variant: 'success',
      appearance: 'outline',
      className: 'border border-emerald-500/50 bg-emerald-950/20 text-emerald-300 [&_[data-slot=alert-close]]:text-emerald-400',
    },
    {
      variant: 'info',
      appearance: 'outline',
      className: 'border border-sky-500/50 bg-sky-950/20 text-sky-300 [&_[data-slot=alert-close]]:text-sky-400',
    },
    {
      variant: 'warning',
      appearance: 'outline',
      className: 'border border-amber-500/50 bg-amber-950/20 text-amber-300 [&_[data-slot=alert-close]]:text-amber-400',
    },
    {
      variant: 'mono',
      appearance: 'outline',
      className: 'border border-slate-800 bg-slate-950/50 text-slate-200 [&_[data-slot=alert-close]]:text-slate-400',
    },

    /* Light */
    {
      variant: 'secondary',
      appearance: 'light',
      className: 'bg-slate-900/80 border border-slate-800/80 text-slate-200',
    },
    {
      variant: 'primary',
      appearance: 'light',
      className: 'text-slate-200 bg-indigo-950/30 border border-indigo-500/20 [&_[data-slot=alert-icon]]:text-indigo-400 dark:bg-indigo-950/40 dark:border-indigo-900/30',
    },
    {
      variant: 'destructive',
      appearance: 'light',
      className: 'bg-rose-950/30 border border-rose-500/20 text-slate-200 [&_[data-slot=alert-icon]]:text-rose-400 dark:bg-rose-950/40 dark:border-rose-900/30',
    },
    {
      variant: 'success',
      appearance: 'light',
      className: 'bg-emerald-950/30 border border-emerald-500/20 text-slate-200 [&_[data-slot=alert-icon]]:text-emerald-400 dark:bg-emerald-950/40 dark:border-emerald-900/30',
    },
    {
      variant: 'info',
      appearance: 'light',
      className: 'bg-sky-950/30 border border-sky-500/20 text-slate-200 [&_[data-slot=alert-icon]]:text-sky-400 dark:bg-sky-950/40 dark:border-sky-900/30',
    },
    {
      variant: 'warning',
      appearance: 'light',
      className: 'bg-amber-950/30 border border-amber-500/20 text-slate-200 [&_[data-slot=alert-icon]]:text-amber-400 dark:bg-amber-950/40 dark:border-amber-900/30',
    },

    /* Mono */
    {
      variant: 'mono',
      icon: 'primary',
      className: '[&_[data-slot=alert-icon]]:text-indigo-400',
    },
    {
      variant: 'mono',
      icon: 'warning',
      className: '[&_[data-slot=alert-icon]]:text-amber-400',
    },
    {
      variant: 'mono',
      icon: 'success',
      className: '[&_[data-slot=alert-icon]]:text-emerald-400',
    },
    {
      variant: 'mono',
      icon: 'destructive',
      className: '[&_[data-slot=alert-icon]]:text-rose-400',
    },
    {
      variant: 'mono',
      icon: 'info',
      className: '[&_[data-slot=alert-icon]]:text-sky-400',
    },
  ],
  defaultVariants: {
    variant: 'secondary',
    appearance: 'solid',
    size: 'md',
  },
});

export function Alert({ className, variant, size, icon, appearance, close = false, onClose, children, ...props }) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant, size, icon, appearance }), className)}
      {...props}
    >
      {children}
      {close && (
        <Button
          size="sm"
          variant="inverse"
          mode="icon"
          onClick={onClose}
          aria-label="Dismiss"
          data-slot="alert-close"
          className={cn('group shrink-0 size-4')}
        >
          <X className="opacity-60 group-hover:opacity-100 size-4" />
        </Button>
      )}
    </div>
  );
}

export function AlertTitle({ className, ...props }) {
  return <div data-slot="alert-title" className={cn('grow tracking-tight', className)} {...props} />;
}

export function AlertIcon({ children, className, ...props }) {
  return (
    <div data-slot="alert-icon" className={cn('shrink-0', className)} {...props}>
      {children}
    </div>
  );
}

export function AlertToolbar({ children, className, ...props }) {
  return (
    <div data-slot="alert-toolbar" className={cn(className)} {...props}>
      {children}
    </div>
  );
}

export function AlertDescription({ className, ...props }) {
  return (
    <div
      data-slot="alert-description"
      className={cn('text-sm [&_p]:leading-relaxed [&_p]:mb-2', className)}
      {...props}
    />
  );
}

export function AlertContent({ className, ...props }) {
  return (
    <div
      data-slot="alert-content"
      className={cn('space-y-2 [&_[data-slot=alert-title]]:font-semibold', className)}
      {...props}
    />
  );
}
