"use client";

import React, { useRef } from "react";
import { cn } from "@/lib/utils";

export const PRESET_3D_AVATARS = [
  { id: "student-3d-1", label: "Classic Navy", src: "/avatars/student-3d-1.jpg" },
  { id: "student-3d-2", label: "Teal Scholar", src: "/avatars/student-3d-2.jpg" },
  { id: "student-3d-3", label: "Slate Dev", src: "/avatars/student-3d-3.jpg" },
  { id: "student-3d-4", label: "Lilac Pro", src: "/avatars/student-3d-4.jpg" },
];

export const INTERVIEWER_3D_AVATARS: Record<string, string> = {
  friendly_hr: "/avatars/interviewer-maya.jpg",
  strict_recruiter: "/avatars/interviewer-vikram.jpg",
  senior_executive: "/avatars/interviewer-arthur.jpg",
  startup_founder: "/avatars/interviewer-arjun.jpg",
};

export function getInterviewer3DAvatar(mode?: string | null): string {
  if (mode && mode in INTERVIEWER_3D_AVATARS) {
    return INTERVIEWER_3D_AVATARS[mode];
  }
  return INTERVIEWER_3D_AVATARS.friendly_hr;
}

export function getDefault3DAvatar(seed?: string | null): string {
  if (!seed) return PRESET_3D_AVATARS[0].src;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % PRESET_3D_AVATARS.length;
  return PRESET_3D_AVATARS[idx].src;
}

interface Avatar3DFrameProps {
  src: string;
  alt: string;
  sizeClass?: string;
  roundedClass?: string;
  className?: string;
}

/**
 * Interactive 3D avatar frame with smooth cursor-following perspective tilt
 * and specular glass glare highlight (zero React re-renders on mouse move).
 */
export function Avatar3DFrame({
  src,
  alt,
  sizeClass = "h-24 w-24",
  roundedClass = "rounded-[24px]",
  className,
}: Avatar3DFrameProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const glareRef = useRef<HTMLDivElement>(null);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotY = (px - 0.5) * 24;
    const rotX = (0.5 - py) * 24;
    el.style.transform = `perspective(520px) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg) scale3d(1.06, 1.06, 1.06)`;
    if (glareRef.current) {
      glareRef.current.style.opacity = "1";
      glareRef.current.style.background = `radial-gradient(circle at ${px * 100}% ${py * 100}%, rgba(255,255,255,0.52), rgba(255,255,255,0) 60%)`;
    }
  };

  const handleLeave = () => {
    if (cardRef.current) {
      cardRef.current.style.transform = "perspective(520px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)";
    }
    if (glareRef.current) {
      glareRef.current.style.opacity = "0";
    }
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={cn(
        "relative overflow-hidden border-2 border-white/90 bg-gradient-to-br from-indigo-100 via-sky-50 to-violet-100 shadow-[0_14px_30px_-10px_rgba(79,70,229,0.45)] transition-transform duration-200 ease-out will-change-transform",
        sizeClass,
        roundedClass,
        className
      )}
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="h-full w-full select-none object-cover"
      />
      <div
        ref={glareRef}
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200"
      />
      <div
        className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/50"
        style={{ borderRadius: "inherit" }}
      />
    </div>
  );
}
