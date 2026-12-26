"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  FileBarChart2,
  FilePlus2,
  FileText,
  LayoutDashboard,
  Map as MapIcon,
  MessageSquareText,
  Mic2,
  Pencil,
  Search,
  Swords,
  User,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface QuickItem {
  id: string;
  label: string;
  subtitle: string;
  href: string;
  group: "Pages" | "Quick Actions";
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
}

const ITEMS: QuickItem[] = [
  {
    id: "act-interview",
    label: "Start 3-Round Mock Interview",
    subtitle: "Launch Technical (Live Coding), HR & Managerial rounds",
    href: "/interviews",
    group: "Quick Actions",
    icon: Mic2,
    keywords: "mock voice interview start new launch round coding",
  },
  {
    id: "act-resume",
    label: "Build ATS Resume",
    subtitle: "Create a single-column resume with live PDF preview",
    href: "/resumes/builder",
    group: "Quick Actions",
    icon: FilePlus2,
    keywords: "resume builder cv pdf ats create new",
  },
  {
    id: "act-edit-profile",
    label: "Edit Profile",
    subtitle: "Update name, college, graduation batch & target role",
    href: "/profile?edit=true",
    group: "Quick Actions",
    icon: Pencil,
    keywords: "edit profile account settings college batch role",
  },
  {
    id: "pg-dashboard",
    label: "Dashboard",
    subtitle: "Readiness scores, trends, streaks & badges",
    href: "/dashboard",
    group: "Pages",
    icon: LayoutDashboard,
    keywords: "home overview stats analytics streaks badges",
  },
  {
    id: "pg-resumes",
    label: "Resume & JD",
    subtitle: "Upload PDF/DOCX resumes and analyze JD keyword gaps",
    href: "/resumes",
    group: "Pages",
    icon: FileText,
    keywords: "resumes jd job description upload analyser ats",
  },
  {
    id: "pg-reports",
    label: "Scorecards & Soft-Skill Bot",
    subtitle: "Review evaluations, transcripts & download PDF scorecards",
    href: "/reports",
    group: "Pages",
    icon: FileBarChart2,
    keywords: "scorecards reports pdf transcript soft skill webcam",
  },
  {
    id: "pg-modules",
    label: "Adaptive Modules",
    subtitle: "Targeted micro-learning drills from weak areas",
    href: "/modules",
    group: "Pages",
    icon: BookOpen,
    keywords: "modules learn study practice weak areas drills",
  },
  {
    id: "pg-arena",
    label: "Arena Hub",
    subtitle: "Timed coding, debugging, extempore & filler elimination",
    href: "/arena",
    group: "Pages",
    icon: Swords,
    keywords: "arena games coding debugging extempore filler",
  },
  {
    id: "pg-career",
    label: "Career Hub",
    subtitle: "Matched internships and 2026 graduate roles",
    href: "/career",
    group: "Pages",
    icon: Briefcase,
    keywords: "jobs internships career hub matches apply",
  },
  {
    id: "pg-roadmap",
    label: "Dream Job Roadmap",
    subtitle: "Basic-to-advanced path with embedded mock interviews",
    href: "/roadmap",
    group: "Pages",
    icon: MapIcon,
    keywords: "roadmap dream job career plan path stages basic advanced",
  },
  {
    id: "pg-coach",
    label: "AI Coach Chat",
    subtitle: "Chat with your personalized placement mentor",
    href: "/coach",
    group: "Pages",
    icon: MessageSquareText,
    keywords: "chatbot coach mentor chat ai help",
  },
  {
    id: "pg-profile",
    label: "View Profile",
    subtitle: "Account overview, XP, streaks & academic info",
    href: "/profile",
    group: "Pages",
    icon: User,
    keywords: "profile account me user",
  },
];

export function SpotlightSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ITEMS;
    return ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.includes(q)
    );
  }, [query]);

  const selectItem = (item: QuickItem) => {
    setOpen(false);
    router.push(item.href);
  };

  return (
    <>
      {/* Trigger Pill inside Navbar */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="spring-press flex w-full max-w-md items-center justify-between gap-3 rounded-full border border-white/75 bg-white/60 px-4 py-2 text-left text-xs text-slate-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md hover:bg-white/85"
      >
        <span className="inline-flex items-center gap-2 truncate">
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">Search pages, drills, actions…</span>
        </span>
        <kbd className="hidden shrink-0 rounded-md border border-slate-200/80 bg-white/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-500 sm:inline-block">
          Enter
        </kbd>
      </button>

      {/* Spotlight Glass Modal */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/25 px-4 pt-[12vh] backdrop-blur-xs"
          onClick={() => setOpen(false)}
        >
          <div
            className="liquid-glass-strong liquid-pop w-full max-w-xl overflow-hidden rounded-[26px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-white/60 px-5 py-3.5">
              <Search className="h-4 w-4 text-indigo-600" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActiveIndex((i) => Math.max(0, i - 1));
                  } else if (e.key === "Enter" && filtered[activeIndex]) {
                    e.preventDefault();
                    selectItem(filtered[activeIndex]);
                  }
                }}
                placeholder="Jump to a page or run a quick action…"
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md border border-slate-200 bg-white/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 hover:bg-white"
              >
                ESC
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  No matches for &quot;{query}&quot;.
                </p>
              ) : (
                filtered.map((item, idx) => {
                  const Icon = item.icon;
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectItem(item)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition",
                        active ? "bg-white/90 shadow-xs" : "hover:bg-white/50"
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                            active
                              ? "bg-gradient-to-br from-indigo-600 to-cyan-500 text-white"
                              : "bg-slate-200/70 text-slate-600"
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900">
                            {item.label}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <ArrowRight
                        className={cn(
                          "h-3.5 w-3.5 shrink-0 transition",
                          active ? "translate-x-0.5 text-indigo-600" : "text-slate-300"
                        )}
                      />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
