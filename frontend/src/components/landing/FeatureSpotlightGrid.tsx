"use client";

import React, { useRef } from "react";
import { Briefcase, Code2, Eye, FileText, Mic, TrendingUp } from "lucide-react";

const FEATURES = [
  {
    icon: Mic,
    title: "3-Round AI Voice Interviews",
    description:
      "Real-time voice-to-voice Technical (with live Monaco code editor), HR, and Managerial rounds tailored to your resume and JD.",
    color: "from-indigo-500 to-violet-500",
    glowTint: "rgba(129, 140, 248, 0.22)",
    glowBorder: "rgba(165, 180, 252, 0.72)",
  },
  {
    icon: Eye,
    title: "Soft-Skill Bot & Proctoring",
    description:
      "In-browser MediaPipe analysis tracks posture, eye contact, and hand gestures while guarding against tab switching and missing faces.",
    color: "from-cyan-500 to-blue-500",
    glowTint: "rgba(34, 211, 238, 0.22)",
    glowBorder: "rgba(103, 232, 249, 0.72)",
  },
  {
    icon: FileText,
    title: "ATS Resume Builder & Analyser",
    description:
      "Build from scratch or upload PDF/DOCX to get JD-specific missing keywords, impact metric fixes, and formatting upgrades.",
    color: "from-emerald-500 to-teal-500",
    glowTint: "rgba(52, 211, 153, 0.22)",
    glowBorder: "rgba(110, 231, 183, 0.72)",
  },
  {
    icon: TrendingUp,
    title: "Analytics, Streaks & Modules",
    description:
      "Track score trends across rounds, protect your daily practice streak, earn badges, and auto-generate targeted micro-learning.",
    color: "from-amber-500 to-orange-500",
    glowTint: "rgba(251, 191, 36, 0.20)",
    glowBorder: "rgba(253, 224, 71, 0.68)",
  },
  {
    icon: Code2,
    title: "Arena Hub Drills",
    description:
      "Level up with timed coding challenges, debugging games, extempore prompts, and filler-word elimination sprints.",
    color: "from-rose-500 to-pink-500",
    glowTint: "rgba(251, 113, 133, 0.22)",
    glowBorder: "rgba(253, 164, 175, 0.72)",
  },
  {
    icon: Briefcase,
    title: "Smart Career Hub",
    description:
      "Discover internships and graduate roles dynamically matched to your resume skills and Rehearse.A! interview scores.",
    color: "from-violet-500 to-purple-500",
    glowTint: "rgba(167, 139, 250, 0.22)",
    glowBorder: "rgba(196, 181, 253, 0.72)",
  },
];

export function FeatureSpotlightGrid() {
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const { clientX, clientY } = e;
    for (const card of cardRefs.current) {
      if (!card) continue;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${clientX - rect.left}px`);
      card.style.setProperty("--my", `${clientY - rect.top}px`);
    }
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className="spotlight-grid grid gap-5 md:grid-cols-2 lg:grid-cols-3"
    >
      {FEATURES.map((f, idx) => {
        const Icon = f.icon;
        return (
          <div
            key={f.title}
            ref={(el) => {
              cardRefs.current[idx] = el;
            }}
            style={
              {
                "--glow-tint": f.glowTint,
                "--glow-border": f.glowBorder,
              } as React.CSSProperties
            }
            className="spotlight-card spring-press group relative overflow-hidden rounded-[24px] border border-white/25 bg-slate-950/72 p-6 shadow-2xl backdrop-blur-2xl"
          >
            {/* Cursor-tracking glass surface glow */}
            <div className="spotlight-surface pointer-events-none absolute inset-0 rounded-[24px]" />
            {/* Cursor-tracking specular border rim */}
            <div className="spotlight-border pointer-events-none absolute inset-0 rounded-[24px]" />

            <div className="relative z-10">
              <div
                className={`mb-4 inline-flex h-11 w-11 items-center justify-center rounded-[14px] bg-gradient-to-br ${f.color} text-white shadow-lg transition-transform duration-300 group-hover:scale-105`}
                style={{
                  boxShadow:
                    "inset 0 1px 0 rgba(255,255,255,0.45), 0 10px 22px -8px rgba(0,0,0,0.45)",
                }}
              >
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.45)]">
                {f.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-100/95">
                {f.description}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
