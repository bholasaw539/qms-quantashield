import React from "react";

export function QuantaShieldLogo({ size = 34, showWordmark = false }: { size?: number; showWordmark?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="qsLogoStroke" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="55%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
          <linearGradient id="qsLogoFill" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E1B4B" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
        </defs>
        <path
          d="M32 4L55 13V30.5C55 44.5 45.2 55.2 32 60C18.8 55.2 9 44.5 9 30.5V13L32 4Z"
          fill="url(#qsLogoFill)"
          stroke="url(#qsLogoStroke)"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <polygon
          points="32,14 46,22 46,38 32,46 18,38 18,22"
          stroke="#60A5FA"
          strokeOpacity="0.55"
          strokeWidth="1.5"
          fill="none"
        />
        <line x1="32" y1="14" x2="32" y2="30" stroke="#A78BFA" strokeWidth="1.4" strokeOpacity="0.8" />
        <line x1="46" y1="22" x2="32" y2="30" stroke="#60A5FA" strokeWidth="1.4" strokeOpacity="0.8" />
        <line x1="18" y1="22" x2="32" y2="30" stroke="#60A5FA" strokeWidth="1.4" strokeOpacity="0.8" />
        <line x1="46" y1="38" x2="32" y2="30" stroke="#A78BFA" strokeWidth="1.4" strokeOpacity="0.65" />
        <line x1="18" y1="38" x2="32" y2="30" stroke="#A78BFA" strokeWidth="1.4" strokeOpacity="0.65" />
        <line x1="32" y1="46" x2="32" y2="30" stroke="#60A5FA" strokeWidth="1.4" strokeOpacity="0.8" />
        <circle cx="32" cy="14" r="2.6" fill="#E5E7EB" />
        <circle cx="46" cy="22" r="2.3" fill="#60A5FA" />
        <circle cx="18" cy="22" r="2.3" fill="#60A5FA" />
        <circle cx="46" cy="38" r="2.3" fill="#A78BFA" />
        <circle cx="18" cy="38" r="2.3" fill="#A78BFA" />
        <circle cx="32" cy="46" r="2.6" fill="#E5E7EB" />
        <circle cx="32" cy="30" r="4.6" fill="#0F172A" stroke="url(#qsLogoStroke)" strokeWidth="2.2" />
        <circle cx="32" cy="30" r="1.9" fill="#E5E7EB" />
      </svg>
      {showWordmark && (
        <div className="leading-tight">
          <div className="text-sm font-semibold tracking-wide" style={{ color: "var(--qs-text)" }}>
            QMS QuantaShield
          </div>
          <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
            PQ Security Platform
          </div>
        </div>
      )}
    </div>
  );
}
