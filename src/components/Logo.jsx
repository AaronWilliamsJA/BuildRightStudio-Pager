import React from "react";

/** BRS Pager mark: a beacon emitting signal arcs. */
export function LogoMark({ size = 36, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="brs-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#brs-logo-bg)" />
      <circle cx="32" cy="38" r="6" fill="#fff" />
      <path d="M21 30a15 15 0 0 1 22 0" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <path d="M14 23a25 25 0 0 1 36 0" stroke="#fff" strokeOpacity="0.7" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <rect x="29.5" y="44" width="5" height="9" rx="2.5" fill="#fff" />
    </svg>
  );
}
