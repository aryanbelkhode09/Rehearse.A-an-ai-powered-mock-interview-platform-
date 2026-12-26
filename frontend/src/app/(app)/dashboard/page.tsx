"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Code2,
  Flame,
  Info,
  Loader2,
  Lock,
  Mic2,
  Shield,
  ShieldCheck,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-react";
import { RoundBreakdownChart, ScoreTrendChart } from "@/components/dashboard/Charts";
import { WeaknessDetectorCard } from "@/components/dashboard/WeaknessDetectorCard";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { cn, getScoreBadgeClasses } from "@/lib/utils";
import type { DashboardSummary } from "@/types/api";

function getBadgeIcon(iconName: string) {
  switch (iconName) {
    case "flame":
      return Flame;
    case "mic":
      return Mic2;
    case "shield":
      return Shield;
    case "book-open":
      return BookOpen;
    case "code-2":
      return Code2;
    case "check-circle":
      return CheckCircle2;
    case "trophy":
      return Trophy;
    default:
      return Award;
  }
}

function DashboardContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const upcomingFeature = searchParams.get("upcoming");

  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<DashboardSummary>("/dashboard/summary");
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load dashboard");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex h-80 items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <span className="text-sm font-medium">Loading your analytics…</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error || "Unable to load dashboard summary."}
      </div>
    );
  }

  const xpFloor = (data.level - 1) * 250;
  const xpProgressPct = Math.min(
    100,
    Math.max(4, Math.round(((data.xp_points - xpFloor) / 250) * 100))
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {upcomingFeature && (
        <div className="flex items-start gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
          <p>
            <span className="font-bold">{upcomingFeature}</span> is coming soon.
          </p>
        </div>
      )}

      {/* Hero Welcome Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-40 w-40 rounded-full bg-indigo-500/20 blur-2xl" />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-cyan-200">
              Level {data.level} Placement Candidate
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Welcome back, {user?.full_name?.split(" ")[0] || "Student"}!
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-slate-300">
              {data.total_sessions > 0
                ? `You have improved ${data.score_delta >= 0 ? "+" : ""}${data.score_delta} points across ${data.total_sessions} mock interviews. Keep pushing Clarity to unlock your next tier.`
                : "Kick off your prep by uploading a resume or starting your first 3-round voice mock interview."}
            </p>
          </div>

          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 text-cyan-200">
                <Zap className="h-3.5 w-3.5" />
                {data.xp_points} XP Total
              </span>
              <span className="text-slate-300">
                Next Level: {data.next_level_xp} XP
              </span>
            </div>
            <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-cyan-400 transition-all"
                style={{ width: `${xpProgressPct}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-300">
              <span>
                {data.badges_earned}/{data.badges_total} badges earned
              </span>
              <span>
                {data.modules_completed}/{data.modules_total} modules done
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="liquid-glass spring-press rounded-[22px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Avg Readiness
            </span>
            <TrendingUp className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">
              {data.average_score}
            </span>
            <span className="text-sm font-medium text-slate-400">/100</span>
            {data.score_delta !== 0 && (
              <span className="ml-auto inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                {data.score_delta > 0 ? `+${data.score_delta}` : data.score_delta}
              </span>
            )}
          </div>
        </div>

        <div className="liquid-glass spring-press rounded-[22px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Mock Interviews
            </span>
            <Mic2 className="h-4 w-4 text-cyan-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">
              {data.total_sessions}
            </span>
            <span className="text-xs font-medium text-slate-500">
              completed sessions
            </span>
          </div>
        </div>

        <div className="liquid-glass spring-press rounded-[22px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Practice Streak
            </span>
            <Flame className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">
              {data.current_streak}
            </span>
            <span className="text-xs font-medium text-slate-500">
              days (best: {data.longest_streak}d)
            </span>
          </div>
        </div>

        <div className="liquid-glass spring-press rounded-[22px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Proctoring Integrity
            </span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">
              {data.average_integrity}%
            </span>
            <span className="text-xs font-medium text-slate-500">
              avg clean score
            </span>
          </div>
        </div>
      </section>

      {/* Personal Interview Weakness Detector (cross-session) */}
      <WeaknessDetectorCard />

      {/* Analytics Charts */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="liquid-glass liquid-sheen rounded-[24px] p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Session-Wise Score Trends
              </h2>
              <p className="text-xs text-slate-500">
                Overall readiness compared with Technical &amp; Clarity
              </p>
            </div>
          </div>
          <ScoreTrendChart data={data.score_trends} />
        </div>

        <div className="liquid-glass liquid-sheen rounded-[24px] p-6">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Score by Round
            </h2>
            <p className="text-xs text-slate-500">
              Technical, HR &amp; Managerial averages
            </p>
          </div>
          <RoundBreakdownChart data={data.round_breakdown} />
        </div>
      </section>

      {/* Weak Areas + 14-Day Streak Activity */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="liquid-glass liquid-sheen rounded-[24px] p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Weak-Area Breakdown
              </h2>
              <p className="text-xs text-slate-500">
                Ranked from lowest to highest to guide your next drills
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {data.weak_areas.map((w, idx) => (
              <div
                key={w.area}
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {w.area}
                    </span>
                    {idx === 0 && w.score > 0 && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                        Focus Priority
                      </span>
                    )}
                  </div>
                  <span
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-xs font-bold",
                      w.score > 0
                        ? getScoreBadgeClasses(w.score)
                        : "border-slate-200 bg-white text-slate-500"
                    )}
                  >
                    {w.score > 0 ? `${w.score}%` : "No data"}
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      w.score >= 80
                        ? "bg-emerald-500"
                        : w.score >= 65
                        ? "bg-amber-500"
                        : "bg-indigo-500"
                    )}
                    style={{ width: `${w.score}%` }}
                  />
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {w.recommendation}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          {/* 14-day streak heatmap */}
          <div className="liquid-glass liquid-sheen rounded-[24px] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                14-Day Activity
              </h2>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                <Flame className="h-3.5 w-3.5" />
                {data.current_streak}d active
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Practice daily to protect your streak badge.
            </p>
            <div className="mt-4 grid grid-cols-7 gap-2">
              {data.streak_calendar.map((day) => {
                const label = day.date.slice(5);
                return (
                  <div
                    key={day.date}
                    title={`${day.date}: ${day.active ? `${day.xp_earned} XP` : "No practice"}`}
                    className={cn(
                      "flex aspect-square flex-col items-center justify-center rounded-lg border text-[10px] font-semibold transition",
                      day.active
                        ? "border-emerald-300 bg-emerald-500 text-white shadow-sm"
                        : "border-slate-200 bg-slate-50 text-slate-400"
                    )}
                  >
                    <span>{label.slice(3)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Adaptive Modules */}
          <div className="liquid-glass liquid-sheen rounded-[24px] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Adaptive Modules
              </h2>
              <span className="text-xs font-semibold text-indigo-600">
                {data.modules_completed}/{data.modules_total} done
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {data.adaptive_modules.slice(0, 3).map((mod) => (
                <div
                  key={mod.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 transition hover:border-indigo-200"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                      {mod.weak_area_tag}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                      <Clock className="h-3 w-3" />
                      {mod.estimated_min}m · +{mod.xp_reward} XP
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-slate-900">
                    {mod.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                    {mod.description}
                  </p>
                  {mod.status === "completed" && (
                    <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Completed
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Badges & Recent Sessions */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="liquid-glass liquid-sheen rounded-[24px] p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Badges &amp; Streaks
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              {data.badges_earned}/{data.badges_total}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {data.badges.map((badge) => {
              const Icon = getBadgeIcon(badge.icon);
              return (
                <div
                  key={badge.id}
                  className={cn(
                    "relative rounded-xl border p-3 transition",
                    badge.earned
                      ? "border-indigo-200 bg-indigo-50/50"
                      : "border-slate-100 bg-slate-50 opacity-65"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-lg",
                        badge.earned
                          ? "bg-gradient-to-br from-indigo-600 to-cyan-500 text-white"
                          : "bg-slate-200 text-slate-400"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    {!badge.earned && <Lock className="h-3.5 w-3.5 text-slate-400" />}
                  </div>
                  <p className="mt-2 text-xs font-bold text-slate-900">
                    {badge.name}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-snug text-slate-500 line-clamp-2">
                    {badge.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="liquid-glass liquid-sheen rounded-[24px] p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Recent Interview Sessions
              </h2>
              <p className="text-xs text-slate-500">
                Track every completed 3-round session and proctoring integrity
              </p>
            </div>
            <Link
              href="/reports"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View All Scorecards <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data.recent_sessions.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
              No sessions yet — your mock interview history will appear here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    <th className="pb-3 pr-4">Role</th>
                    <th className="pb-3 pr-4">Overall</th>
                    <th className="pb-3 pr-4">Tech</th>
                    <th className="pb-3 pr-4">Clarity</th>
                    <th className="pb-3 pr-4">Integrity</th>
                    <th className="pb-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recent_sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        <Link
                          href={`/reports/${s.id}`}
                          className="text-indigo-700 hover:underline"
                        >
                          {s.role_title}
                        </Link>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-xs font-bold",
                            s.overall_score !== null
                              ? getScoreBadgeClasses(s.overall_score)
                              : "border-slate-200 bg-slate-50 text-slate-500"
                          )}
                        >
                          {s.overall_score ?? "—"}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                        {s.technical_score ?? "—"}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                        {s.clarity_score ?? "—"}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-emerald-600">
                        {s.integrity_score}%
                      </td>
                      <td className="py-3">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-700">
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-80 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
