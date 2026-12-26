"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Briefcase,
  Building2,
  ChevronDown,
  LayoutDashboard,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  UserCircle2,
  Users,
} from "lucide-react";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

const ORG_DOCK_ITEMS = [
  { href: "/org/dashboard", label: "Dashboard", icon: LayoutDashboard, tint: "from-indigo-500 to-violet-500" },
  { href: "/org/vacancies", label: "Vacancies", icon: Briefcase, tint: "from-sky-500 to-cyan-500" },
  { href: "/org/applicants", label: "Applicants", icon: Users, tint: "from-emerald-500 to-teal-500" },
  { href: "/org/profile", label: "Profile", icon: Building2, tint: "from-amber-500 to-orange-500" },
];

function OrgProfileDropdown() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  if (!user) return null;
  const displayOrg = user.org_name || user.full_name;
  const initials = displayOrg
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="spring-press flex items-center gap-2.5 rounded-full border border-white/70 bg-white/70 py-1 pl-1 pr-3 text-left shadow-xs backdrop-blur-md hover:bg-white/90"
      >
        {user.avatar_url ? (
          <img
            src={user.avatar_url}
            alt={displayOrg}
            className="h-8 w-8 rounded-full object-cover ring-1 ring-white/80"
          />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-cyan-600 to-indigo-600 text-[11px] font-bold text-white">
            {initials}
          </div>
        )}
        <div className="hidden min-w-0 sm:block">
          <p className="max-w-[140px] truncate text-xs font-bold text-slate-900">{displayOrg}</p>
          <p className="text-[10px] font-medium text-cyan-700">Organization</p>
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
      </button>

      {open && (
        <div className="liquid-glass-strong absolute left-0 top-12 z-50 w-56 rounded-2xl p-2 shadow-xl">
          <div className="border-b border-slate-200/70 px-3 py-2">
            <p className="truncate text-xs font-bold text-slate-900">{displayOrg}</p>
            <p className="truncate text-[11px] text-slate-500">{user.email}</p>
          </div>
          <div className="mt-1 space-y-0.5">
            <Link
              href="/org/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-white/80"
            >
              <UserCircle2 className="h-4 w-4 text-indigo-600" />
              View Profile
            </Link>
            <Link
              href="/org/profile?edit=true"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-white/80"
            >
              <Pencil className="h-4 w-4 text-cyan-600" />
              Edit Profile
            </Link>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                logout();
                router.push("/login");
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50/90"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function OrgShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    } else if (!loading && user && user.role !== "organization") {
      router.replace("/dashboard");
    }
  }, [loading, user, router]);

  if (loading || !user || user.role !== "organization") {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center gap-3">
        <div className="macos-wallpaper">
          <div className="macos-orb macos-orb-1" />
          <div className="macos-orb macos-orb-2" />
          <div className="macos-orb macos-orb-3" />
        </div>
        <div className="liquid-glass relative z-10 flex items-center gap-3 rounded-2xl px-5 py-3.5">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <p className="text-sm font-medium text-slate-700">Opening Organization Portal…</p>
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
        {/* Top Frosted Utility Navbar */}
        <header className="liquid-glass-strong sticky top-3 z-30 flex h-16 items-center justify-between gap-3 rounded-[22px] px-3 sm:top-4 sm:px-5">
          <div className="flex shrink-0 items-center gap-3">
            <OrgProfileDropdown />
            <span className="hidden h-5 w-px bg-slate-300/60 md:block" aria-hidden="true" />
            <Link
              href="/"
              title="Go to Rehearse.A! home"
              className="spring-press hidden items-center rounded-xl py-1 pr-1 md:flex"
            >
              <BrandLogo />
            </Link>
          </div>

          <div className="hidden items-center gap-2 rounded-full border border-cyan-200/80 bg-cyan-50/75 px-3.5 py-1.5 text-xs font-bold text-cyan-800 sm:inline-flex">
            <Building2 className="h-3.5 w-3.5" />
            Recruiter Workspace · {user.org_name || user.full_name}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/org/vacancies?new=true"
              className="liquid-sheen spring-press inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-gradient-to-r from-indigo-600 to-cyan-600 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-indigo-500/25"
            >
              <Plus className="h-3.5 w-3.5" />
              Post Vacancy
            </Link>
            <NotificationBell />
          </div>
        </header>

        {/* Main Content */}
        <main className="liquid-pop flex-1 px-1 pb-28 sm:px-2">{children}</main>

        {/* Floating Animated macOS Bottom Dock for Organization */}
        <nav
          aria-label="Organization Dock"
          className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2"
        >
          <div className="liquid-dock flex items-center gap-2 rounded-[24px] px-3 py-2 sm:gap-3 sm:px-4">
            {ORG_DOCK_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== "/org/dashboard" && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="dock-item group flex flex-col items-center px-0.5 pb-0.5 pt-1"
                >
                  <span className="pointer-events-none absolute -top-11 whitespace-nowrap rounded-lg bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100">
                    {item.label}
                  </span>
                  <div
                    className={cn(
                      "dock-icon pointer-events-none flex h-12 w-12 items-center justify-center rounded-[16px] bg-gradient-to-br text-white shadow-lg sm:h-13 sm:w-13",
                      item.tint,
                      active && "ring-2 ring-white/90"
                    )}
                    style={{
                      boxShadow:
                        "inset 0 1px 0 rgba(255,255,255,0.45), 0 10px 22px -8px rgba(15,23,42,0.35)",
                    }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span
                    className={cn(
                      "mt-1 h-1 w-1 rounded-full transition-all",
                      active ? "bg-slate-800" : "bg-transparent"
                    )}
                  />
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
