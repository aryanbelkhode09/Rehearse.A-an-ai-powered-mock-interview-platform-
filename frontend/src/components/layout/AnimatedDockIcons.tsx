import React from "react";
import { CoachRobotLogo } from "@/components/chat/CoachRobotLogo";

export function DockDashboardIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect className="dock-tile-1" x="7" y="7" width="11.5" height="11.5" rx="3.5" fill="white" />
      <rect className="dock-tile-2" x="21.5" y="7" width="11.5" height="11.5" rx="3.5" fill="#E0E7FF" />
      <rect className="dock-tile-3" x="7" y="21.5" width="11.5" height="11.5" rx="3.5" fill="#E0E7FF" />
      <rect className="dock-tile-4" x="21.5" y="21.5" width="11.5" height="11.5" rx="3.5" fill="white" />
    </svg>
  );
}

export function DockResumeIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="9" y="6" width="22" height="28" rx="4.5" fill="white" fillOpacity="0.95" />
      <rect x="13" y="12" width="10" height="2.4" rx="1.2" fill="#0284C7" fillOpacity="0.65" />
      <rect x="13" y="17.5" width="14" height="2" rx="1" fill="#7DD3FC" />
      <rect x="13" y="22.5" width="14" height="2" rx="1" fill="#7DD3FC" />
      <rect x="13" y="27.5" width="9" height="2" rx="1" fill="#BAE6FD" />
      <rect className="dock-scan-line" x="7" y="10" width="26" height="2.4" rx="1.2" fill="#67E8F9" />
    </svg>
  );
}

export function DockInterviewIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path
        className="dock-wave"
        d="M9 15C6.8 18 6.8 22 9 25"
        stroke="white"
        strokeOpacity="0.7"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        className="dock-wave-delay"
        d="M31 15C33.2 18 33.2 22 31 25"
        stroke="white"
        strokeOpacity="0.7"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="15.5" y="7" width="9" height="16" rx="4.5" fill="white" />
      <path
        d="M12.5 19.5C12.5 23.64 15.86 27 20 27C24.14 27 27.5 23.64 27.5 19.5"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d="M20 27V32M15.5 32H24.5" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function DockScorecardsIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="7" y="7" width="26" height="26" rx="6" fill="white" fillOpacity="0.94" />
      <rect className="dock-bar-1" x="12" y="21" width="4" height="8" rx="2" fill="#10B981" />
      <rect className="dock-bar-2" x="18" y="14" width="4" height="15" rx="2" fill="#059669" />
      <rect className="dock-bar-3" x="24" y="17.5" width="4" height="11.5" rx="2" fill="#14B8A6" />
      <circle className="dock-spark" cx="28" cy="11.5" r="2" fill="#34D399" />
    </svg>
  );
}

export function DockModulesIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M6 12C6 10 7.6 8.5 9.6 8.5H19V30.5H9.6C7.6 30.5 6 29 6 27V12Z" fill="white" fillOpacity="0.95" />
      <path className="dock-page" d="M21 8.5H30.4C32.4 8.5 34 10 34 12V27C34 29 32.4 30.5 30.4 30.5H21V8.5Z" fill="#FEF3C7" />
      <rect x="19" y="8.5" width="2" height="22" rx="1" fill="#F59E0B" />
      <rect x="10" y="14.5" width="6" height="1.9" rx="0.95" fill="#F59E0B" fillOpacity="0.55" />
      <rect x="10" y="19" width="6" height="1.9" rx="0.95" fill="#F59E0B" fillOpacity="0.4" />
      <circle className="dock-spark" cx="27" cy="15" r="2.2" fill="#F97316" />
    </svg>
  );
}

export function DockArenaIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" className="overflow-visible">
      <g className="dock-sword-l">
        <path d="M10 29L27 10L30 13L13 32L10 29Z" fill="white" />
        <path d="M9 24L15 30" stroke="#FDE68A" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      <g className="dock-sword-r">
        <path d="M30 29L13 10L10 13L27 32L30 29Z" fill="#FCE7F3" />
        <path d="M31 24L25 30" stroke="#FDE68A" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      <circle className="dock-spark" cx="20" cy="15" r="2.4" fill="#FEF08A" />
    </svg>
  );
}

export function DockCareerIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <g className="dock-briefcase">
        <path
          d="M15.5 13V10.5C15.5 9.1 16.6 8 18 8H22C23.4 8 24.5 9.1 24.5 10.5V13"
          stroke="white"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <rect x="6.5" y="13" width="27" height="19" rx="4.5" fill="white" fillOpacity="0.96" />
        <path d="M6.5 21C14 23.5 26 23.5 33.5 21" stroke="#6366F1" strokeOpacity="0.35" strokeWidth="2" />
        <rect className="dock-spark" x="17.5" y="19.5" width="5" height="4" rx="1.4" fill="#4F46E5" />
      </g>
    </svg>
  );
}

export function DockRoadmapIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M6 12L15 9L25 13L34 10V29L25 32L15 28L6 31V12Z" fill="white" fillOpacity="0.92" />
      <path d="M15 9V28M25 13V32" stroke="#0EA5E9" strokeOpacity="0.35" strokeWidth="1.8" />
      <g className="dock-pin">
        <path
          d="M20 7C16.7 7 14 9.6 14 12.8C14 17 20 22.5 20 22.5C20 22.5 26 17 26 12.8C26 9.6 23.3 7 20 7Z"
          fill="#4F46E5"
          stroke="white"
          strokeWidth="1.6"
        />
        <circle cx="20" cy="12.8" r="2.2" fill="#A5F3FC" />
      </g>
    </svg>
  );
}

export function renderDockIcon(href: string) {
  switch (href) {
    case "/dashboard":
      return <DockDashboardIcon size={28} />;
    case "/resumes":
      return <DockResumeIcon size={28} />;
    case "/interviews":
      return <DockInterviewIcon size={28} />;
    case "/reports":
      return <DockScorecardsIcon size={28} />;
    case "/modules":
      return <DockModulesIcon size={28} />;
    case "/arena":
      return <DockArenaIcon size={28} />;
    case "/career":
      return <DockCareerIcon size={28} />;
    case "/roadmap":
      return <DockRoadmapIcon size={28} />;
    case "/coach":
      return <CoachRobotLogo size={32} />;
    default:
      return null;
  }
}
