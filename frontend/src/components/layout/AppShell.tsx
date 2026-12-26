"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  Briefcase,
  FileBarChart2,
  FileText,
  Flame,
  LayoutDashboard,
  Loader2,
  Map as MapIcon,
  MessageSquareText,
  Mic2,
  Plus,
  Swords,
} from "lucide-react";
import { renderDockIcon } from "@/components/layout/AnimatedDockIcons";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { FloatingCoachWidget } from "@/components/chat/FloatingCoachWidget";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { SpotlightSearch } from "@/components/layout/SpotlightSearch";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

const DOCK_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, tint: "from-indigo-500 to-violet-500" },
  { href: "/resumes", label: "Resume & JD", icon: FileText, tint: "from-sky-500 to-cyan-500" },
  { href: "/interviews", label: "Interviews", icon: Mic2, tint: "from-rose-500 to-orange-400" },
  { href: "/reports", label: "Scorecards", icon: FileBarChart2, tint: "from-emerald-500 to-teal-500" },
  { href: "/modules", label: "Modules", icon: BookOpen, tint: "from-amber-500 to-orange-500" },
  { href: "/arena", label: "Arena", icon: Swords, tint: "from-fuchsia-500 to-pink-500" },
  { href: "/career", label: "Career", icon: Briefcase, tint: "from-blue-500 to-indigo-500" },
  { href: "/roadmap", label: "Roadmap", icon: MapIcon, tint: "from-indigo-500 to-sky-500" },
  { href: "/coach", label: "AI Coach", icon: MessageSquareText, tint: "from-violet-500 to-cyan-500" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const isLiveRoom = pathname.startsWith("/interviews/") && pathname.endsWith("/room");

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    } else if (!loading && user?.role === "organization") {
      router.replace("/org/dashboard");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center gap-3">
        <div className="macos-wallpaper">
          <div className="macos-orb macos-orb-1" />
          <div className="macos-orb macos-orb-2" />
          <div className="macos-orb macos-orb-3" />
        </div>
        <div className="liquid-glass relative z-10 flex items-center gap-3 rounded-2xl px-5 py-3.5">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <p className="text-sm font-medium text-slate-700">Opening Rehearse.A!…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen">
      {/* Drifting macOS Liquid Wallpaper */}
      <div className="macos-wallpaper">
        <div className="macos-orb macos-orb-1" />
        <div className="macos-orb macos-orb-2" />
        <div className="macos-orb macos-orb-3" />
      </div>

      <div className="relative z-10 flex min-h-screen flex-col gap-4 p-3 sm:p-4">
        {/* Clean Production macOS Top Navbar */}
        <header className="liquid-glass-strong sticky top-3 z-30 flex h-16 items-center justify-between gap-3 rounded-[22px] px-3 sm:top-4 sm:px-5">
          {/* Left: Profile menu + Glass Twin Rehearse.A! logo linking home */}
          <div className="flex shrink-0 items-center gap-3">
            <ProfileDropdown />
            <span className="hidden h-5 w-px bg-slate-300/60 md:block" aria-hidden="true" />
            <Link
              href="/"
              title="Go to Rehearse.A! home"
              className="spring-press hidden items-center rounded-xl py-1 pr-1 md:flex"
            >
              <BrandLogo />
            </Link>
          </div>

          {/* Center: Spotlight Cmd+K Command Search */}
          <div className="flex flex-1 justify-center px-2">
            <SpotlightSearch />
          </div>

          {/* Right: Primary Action + Streak + Notifications */}
          <div className="flex shrink-0 items-center gap-2">
            {!isLiveRoom && (
              <Link
                href="/interviews"
                className="liquid-sheen spring-press hidden items-center gap-1.5 rounded-full border border-white/35 bg-gradient-to-r from-indigo-600 to-cyan-600 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-indigo-500/25 lg:inline-flex"
              >
                <Plus className="h-3.5 w-3.5" />
                New Interview
              </Link>
            )}
            <div className="hidden items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-50/80 px-3 py-1.5 text-xs font-bold text-amber-700 backdrop-blur-md sm:inline-flex">
              <Flame className="h-3.5 w-3.5" />
              {user.current_streak}d
            </div>
            <NotificationBell />
          </div>
        </header>

        {/* Main Content Surface */}
        <main className={cn("liquid-pop flex-1 px-1 sm:px-2", !isLiveRoom && "pb-28")}>
          {children}
        </main>
      </div>

      {/* Floating macOS Liquid Glass Dock (Sole Navigation Bar) */}
      {!isLiveRoom && (
        <nav
          aria-label="Application Dock"
          className="liquid-dock fixed bottom-4 left-1/2 z-30 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-end gap-2 rounded-[24px] px-3 pb-1.5 pt-2"
        >
          {DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className="dock-item group flex shrink-0 flex-col items-center px-0.5 pb-0.5 pt-1"
              >
                <span className="pointer-events-none absolute -top-11 hidden whitespace-nowrap rounded-lg bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 shadow-md backdrop-blur-md transition-opacity duration-150 group-hover:opacity-100 sm:block">
                  {item.label}
                </span>
                <span
                  className={cn(
                    "dock-icon pointer-events-none flex h-11 w-11 items-center justify-center rounded-[14px] bg-gradient-to-br text-white",
                    item.tint
                  )}
                  style={{
                    boxShadow:
                      "inset 0 1px 0 rgba(255,255,255,0.45), 0 8px 18px -6px rgba(15,23,42,0.32)",
                  }}
                >
                  {renderDockIcon(item.href) ?? <Icon className="h-5 w-5" />}
                </span>
                <span
                  className={cn(
                    "mt-1 h-1 w-1 rounded-full transition-colors",
                    active ? "bg-slate-800" : "bg-transparent"
                  )}
                />
              </Link>
            );
          })}
        </nav>
      )}

      <FloatingCoachWidget />
    </div>
  );
}
