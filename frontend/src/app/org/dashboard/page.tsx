"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { OrgAnalyticsCharts } from "@/components/org/OrgAnalyticsCharts";
import { apiRequest } from "@/lib/api";
import { cn, getScoreBadgeClasses } from "@/lib/utils";
import type { OrgDashboardData } from "@/types/api";

export default function OrgDashboardPage() {
  const [data, setData] = useState<OrgDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<OrgDashboardData>("/org/dashboard")
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="flex h-80 items-center justify-center gap-2 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <span className="text-sm font-medium">Loading Organization Dashboard…</span>
      </div>
    );
  }

  const statCards = [
    {
      label: "Open Vacancies",
      value: `${data.stats.open_vacancies}/${data.stats.total_vacancies}`,
      icon: Briefcase,
      accent: "from-sky-500 to-cyan-500",
    },
    {
      label: "Total Applicants",
      value: data.stats.total_applicants,
      icon: Users,
      accent: "from-indigo-500 to-violet-500",
    },
    {
      label: "Shortlisted",
      value: data.stats.shortlisted,
      icon: CheckCircle2,
      accent: "from-emerald-500 to-teal-500",
    },
    {
      label: "Avg Match Score",
      value: data.stats.avg_match_score ? `${data.stats.avg_match_score}/100` : "—",
      icon: TrendingUp,
      accent: "from-amber-500 to-orange-500",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header Banner */}
      <div className="liquid-glass-strong liquid-sheen flex flex-wrap items-center justify-between gap-4 rounded-[26px] p-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1 text-[11px] font-bold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            Privacy-first hiring · Resume &amp; match score only
          </span>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {data.org_name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Post campus vacancies and manage student applicants ranked by AI resume &amp; readiness match.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/org/vacancies?new=true"
            className="spring-press inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/25"
          >
            <Plus className="h-4 w-4" />
            Post New Vacancy
          </Link>
          <Link
            href="/org/applicants"
            className="spring-press inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/80 px-5 py-2.5 text-xs font-bold text-slate-800 shadow-xs hover:bg-white"
          >
            Manage Applicants
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className="liquid-glass spring-press flex items-center gap-4 rounded-[22px] p-5"
            >
              <div
                className={cn(
                  "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-md",
                  s.accent
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500">{s.label}</p>
                <p className="mt-0.5 text-2xl font-extrabold text-slate-900">{s.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Analytics Charts */}
      <OrgAnalyticsCharts charts={data.charts} />

      {/* Bottom Split: Top Matched Applicants & Active Vacancies */}
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="liquid-glass rounded-[24px] p-6 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Top Matched Applicants</h2>
              <p className="text-xs text-slate-500">Ranked by AI match score</p>
            </div>
            <Link
              href="/org/applicants"
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700"
            >
              View all →
            </Link>
          </div>

          {data.top_applicants.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/50 p-8 text-center">
              <Users className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700">No applicants yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Students who apply from their Career Hub will appear here with their resume and match score.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.top_applicants.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/80 bg-white/70 p-4 shadow-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{a.student_name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {a.job_title}
                      {a.student_college ? ` · ${a.student_college}` : ""}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                        {a.status}
                      </span>
                      {a.has_resume && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                          <FileText className="h-2.5 w-2.5" />
                          Resume attached
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "rounded-xl border px-3 py-1.5 text-sm font-extrabold",
                        getScoreBadgeClasses(a.match_score)
                      )}
                    >
                      {a.match_score}/100
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="liquid-glass rounded-[24px] p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Your Vacancies</h2>
            <Link
              href="/org/vacancies"
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700"
            >
              Manage →
            </Link>
          </div>

          {data.recent_vacancies.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/50 p-8 text-center">
              <Briefcase className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700">Post your first role</p>
              <Link
                href="/org/vacancies?new=true"
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Post Vacancy
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {data.recent_vacancies.map((v) => (
                <div
                  key={v.id}
                  className="rounded-2xl border border-white/80 bg-white/70 p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{v.title}</p>
                      <p className="text-xs text-slate-500">
                        {v.location} · {v.job_type === "internship" ? "Internship" : "Full-Time"}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                        v.status === "open"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-200 text-slate-600"
                      )}
                    >
                      {v.status}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs font-semibold text-slate-600">
                    <span>{v.applicants_count} applicant{v.applicants_count === 1 ? "" : "s"}</span>
                    <span>Avg {v.avg_match_score || "—"}/100</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
