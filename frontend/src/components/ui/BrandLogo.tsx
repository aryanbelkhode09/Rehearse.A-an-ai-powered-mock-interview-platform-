import React, { useId } from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  compact?: boolean;
  dark?: boolean;
  className?: string;
}

export function BrandLogo({ compact = false, dark = false, className }: BrandLogoProps) {
  const uid = useId().replace(/:/g, "");
  const gradA = `gtA_${uid}`;
  const gradB = `gtB_${uid}`;

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width="36"
        height="36"
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        style={{
          filter: "drop-shadow(0 6px 14px rgba(15, 23, 42, 0.24))",
        }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradA} x1="8" y1="10" x2="34" y2="38" gradientUnits="userSpaceOnUse">
            <stop stopColor="#6366F1" />
            <stop offset="1" stopColor="#06B6D4" />
          </linearGradient>
          <linearGradient id={gradB} x1="16" y1="10" x2="40" y2="38" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F43F5E" stopOpacity="0.92" />
            <stop offset="1" stopColor="#A855F7" stopOpacity="0.88" />
          </linearGradient>
        </defs>
        <rect width="48" height="48" rx="13" fill="#0F172A" />
        <rect
          x="0.75"
          y="0.75"
          width="46.5"
          height="46.5"
          rx="12.25"
          stroke="white"
          strokeOpacity="0.24"
          strokeWidth="1.5"
        />
        <rect
          x="11"
          y="13"
          width="16"
          height="22"
          rx="8"
          transform="rotate(-12 11 13)"
          fill={`url(#${gradA})`}
        />
        <rect
          x="21"
          y="13"
          width="16"
          height="22"
          rx="8"
          transform="rotate(12 37 13)"
          fill={`url(#${gradB})`}
          style={{ mixBlendMode: "screen" }}
        />
      </svg>

      {!compact && (
        <span
          className={cn(
            "text-xl font-extrabold tracking-tight",
            dark ? "text-white" : "text-slate-900"
          )}
        >
          Rehearse
          <span className="bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-400 bg-clip-text text-transparent">
            .A!
          </span>
        </span>
      )}
    </div>
  );
}
