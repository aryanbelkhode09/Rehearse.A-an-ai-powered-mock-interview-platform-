"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  FileBarChart2,
  FileText,
  Flame,
  LogOut,
  Pencil,
  User as UserIcon,
  Zap,
} from "lucide-react";
import { getDefault3DAvatar } from "@/components/ui/Avatar3DFrame";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

export function ProfileDropdown() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  if (!user) return null;

  const initials = user.full_name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const avatarSrc = user.avatar_url || getDefault3DAvatar(user.email || user.id);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Open profile menu"
        className="spring-press flex items-center gap-2.5 rounded-full border border-white/80 bg-white/70 py-1 pl-1 pr-3 shadow-sm backdrop-blur-md hover:bg-white/90"
      >
        <img
          src={avatarSrc}
          alt={user.full_name}
          className="h-8 w-8 rounded-full object-cover shadow-sm ring-1 ring-white/90"
        />
        <div className="hidden text-left sm:block">
          <p className="max-w-[120px] truncate text-xs font-bold leading-tight text-slate-900">
            {user.full_name}
          </p>
          <p className="text-[10px] font-semibold leading-tight text-slate-500">
            {user.xp_points} XP
          </p>
        </div>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 text-slate-400 transition-transform",
            open && "rotate-180 text-indigo-600"
          )}
        />
      </button>

      {open && (
        <div className="liquid-glass-strong liquid-pop absolute left-0 z-50 mt-2.5 w-72 overflow-hidden rounded-[22px]">
          {/* Header summary */}
          <div className="border-b border-white/60 bg-white/40 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <img
                src={avatarSrc}
                alt={user.full_name}
                className="h-11 w-11 shrink-0 rounded-[14px] object-cover shadow-md ring-1 ring-white/90"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">
                  {user.full_name}
                </p>
                <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                {(user.college || user.graduation_year) && (
                  <p className="mt-0.5 truncate text-[10px] font-medium text-indigo-600">
                    {[user.college, user.graduation_year ? `Batch ${user.graduation_year}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 rounded-xl border border-white/70 bg-white/60 px-2.5 py-1.5 font-semibold text-amber-700">
                <Flame className="h-3.5 w-3.5" />
                {user.current_streak}d streak
              </div>
              <div className="flex items-center gap-1.5 rounded-xl border border-white/70 bg-white/60 px-2.5 py-1.5 font-semibold text-indigo-700">
                <Zap className="h-3.5 w-3.5" />
                {user.xp_points} XP
              </div>
            </div>
          </div>

          {/* Menu actions */}
          <div className="space-y-0.5 p-2">
            <Link
              href="/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white/75 hover:text-indigo-700"
            >
              <UserIcon className="h-4 w-4 text-slate-400" />
              View Profile
            </Link>
            <Link
              href="/profile?edit=true"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white/75 hover:text-indigo-700"
            >
              <Pencil className="h-4 w-4 text-slate-400" />
              Edit Profile
            </Link>
            <Link
              href="/reports"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white/75 hover:text-indigo-700"
            >
              <FileBarChart2 className="h-4 w-4 text-slate-400" />
              My Scorecards
            </Link>
            <Link
              href="/resumes"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white/75 hover:text-indigo-700"
            >
              <FileText className="h-4 w-4 text-slate-400" />
              My Resumes
            </Link>
          </div>

          <div className="border-t border-white/60 p-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                logout();
                router.push("/login");
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/10"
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
