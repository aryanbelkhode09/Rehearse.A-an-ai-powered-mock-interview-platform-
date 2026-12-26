import React, { useId } from "react";
import { cn } from "@/lib/utils";

interface CoachRobotLogoProps {
  size?: number;
  className?: string;
}

export function CoachRobotLogo({ size = 34, className }: CoachRobotLogoProps) {
  const uid = useId().replace(/:/g, "");
  const gradBody = `rb_${uid}`;
  const gradVisor = `rv_${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0 overflow-visible", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradBody} x1="8" y1="8" x2="36" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DBEAFE" />
        </linearGradient>
        <linearGradient id={gradVisor} x1="12" y1="16" x2="32" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0F172A" />
          <stop offset="1" stopColor="#1E293B" />
        </linearGradient>
      </defs>

      {/* Antenna */}
      <path d="M22 12V7.5" stroke="#E0F2FE" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="22" cy="6" r="2.6" fill="#22D3EE" />

      {/* Ears */}
      <rect x="7" y="19" width="3.5" height="8" rx="1.75" fill="#93C5FD" />
      <rect x="33.5" y="19" width="3.5" height="8" rx="1.75" fill="#93C5FD" />

      {/* Head */}
      <rect
        x="10"
        y="12"
        width="24"
        height="19"
        rx="8"
        fill={`url(#${gradBody})`}
        stroke="#93C5FD"
        strokeOpacity="0.6"
        strokeWidth="1.2"
      />

      {/* Visor */}
      <rect x="13.5" y="16" width="17" height="10" rx="4.5" fill={`url(#${gradVisor})`} />

      {/* Blinking Eyes */}
      <ellipse className="robot-eye" cx="18.2" cy="21" rx="2" ry="2.2" fill="#22D3EE" />
      <ellipse className="robot-eye" cx="25.8" cy="21" rx="2" ry="2.2" fill="#22D3EE" />

      {/* Cute smile */}
      <path
        d="M19.5 23.8C20.3 24.6 23.7 24.6 24.5 23.8"
        stroke="#67E8F9"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Body */}
      <rect x="13.5" y="32" width="17" height="11" rx="5.5" fill={`url(#${gradBody})`} />
      <circle cx="22" cy="37.5" r="2.2" fill="#6366F1" />

      {/* Left arm */}
      <path d="M13.5 34.5L9.5 39" stroke="#E0F2FE" strokeWidth="3.2" strokeLinecap="round" />

      {/* Waving right arm */}
      <g className="robot-wave-arm">
        <path
          d="M30.5 34.5L36.5 27.5"
          stroke="#FFFFFF"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <circle cx="37.5" cy="26.2" r="2.6" fill="#38BDF8" />
        {/* Tiny wave sparks */}
        <path
          d="M41 21.5L43 20.5M42 25.5L44.2 25.8"
          stroke="#A5F3FC"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
