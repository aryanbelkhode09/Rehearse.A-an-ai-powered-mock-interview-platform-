"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Mic2,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { cn, getScoreBadgeClasses } from "@/lib/utils";

interface MatchedJob {
  id: string;
  title: string;
  company: string;
  location: string;
  work_mode: string;
  job_type: string;
  description: string;
  apply_url: string | null;
  external_apply_url?: string | null;
  portal_url?: string;
  posted_by_org?: boolean;
  matched_skills: string[];
  missing_skills: string[];
  match_score: number;
  readiness_tag: string;
  saved_status: string | null;
}

interface CareerMatchesResponse {
  interview_readiness_avg: number;
  resume_skills_count: number;
  jobs: MatchedJob[];
}

export default function CareerHubPage() {
  const [data, setData] = useState<CareerMatchesResponse | null>(null);
  const [filter, setFilter] = useState<"all" | "internship" | "full_time" | "saved">("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<CareerMatchesResponse>("/career/matches");
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleSave = async (job: MatchedJob, status: "saved" | "applied" | "unsave") => {
    await apiRequest(`/career/jobs/${job.id}/save`, {
      method: "POST",
      body: JSON.stringify({ status }),
    });
    setData((prev) =>
      prev
        ? {
            ...prev,
            jobs: prev.jobs.map((j) =>
              j.id === job.id ? { ...j, saved_status: status === "unsave" ? null : status } : j
            ),
          }
        : prev
    );
  };

  const handleApplyOnPortal = (job: MatchedJob) => {
    if (job.saved_status !== "applied") {
      void toggleSave(job, "applied");
    }
  };

  if (loading || !data) {
    return (
      <div className="flex h-80 items-center justify-center gap-2 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <span className="text-sm">Matching roles to your resume &amp; interview scores…</span>
      </div>
    );
  }

  const visibleJobs = data.jobs.filter((j) => {
    if (filter === "saved") return Boolean(j.saved_status);
    if (filter === "internship" || filter === "full_time") return j.job_type === filter;
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="rounded-xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-cyan-200">
              Dynamic Resume + Interview Matching
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Career Hub
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Roles ranked using 60% Resume skill overlap + 40% your Rehearse.A! interview readiness score.
            </p>
          </div>
          <div className="flex gap-3">
            <div className="rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-center">
              <p className="text-[10px] font-bold uppercase text-slate-300">Skills Detected</p>
              <p className="text-2xl font-extrabold text-cyan-300">{data.resume_skills_count}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/10 px-4 py-3 text-center">
              <p className="text-[10px] font-bold uppercase text-slate-300">Avg Interview</p>
              <p className="text-2xl font-extrabold text-emerald-300">
                {data.interview_readiness_avg}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "all", label: "All Roles" },
          { id: "internship", label: "Internships" },
          { id: "full_time", label: "Full-Time (2026)" },
          { id: "saved", label: "Saved / Applied" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as typeof filter)}
            className={cn(
              "rounded-full px-4 py-1.5 text-xs font-bold transition",
              filter === tab.id
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Jobs Grid */}
      {visibleJobs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-14 text-center text-sm text-slate-500">
          No jobs match this filter yet.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {visibleJobs.map((j) => (
            <div
              key={j.id}
              className="flex flex-col justify-between liquid-glass liquid-sheen rounded-[24px] p-6 transition hover:border-slate-200 hover:shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-indigo-600">
                      <Briefcase className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">{j.title}</h2>
                        {j.posted_by_org && (
                          <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-bold text-cyan-700">
                            Partner Org
                          </span>
                        )}
                      </div>
                      <p className="inline-flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">{j.company}</span>
                        <span className="inline-flex items-center gap-0.5">
                          <MapPin className="h-3 w-3" /> {j.location}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-xs font-bold",
                        getScoreBadgeClasses(j.match_score)
                      )}
                    >
                      {j.match_score}% Match
                    </span>
                    <p className="mt-1 text-[10px] font-bold uppercase text-slate-400">
                      {j.readiness_tag}
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-600">{j.description}</p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {j.matched_skills.map((sk) => (
                    <span
                      key={sk}
                      className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700"
                    >
                      ✓ {sk}
                    </span>
                  ))}
                  {j.missing_skills.slice(0, 4).map((sk) => (
                    <span
                      key={sk}
                      className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700"
                    >
                      + {sk}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <Link
                  href="/interviews"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-indigo-700 transition hover:bg-slate-100"
                >
                  <Mic2 className="h-3.5 w-3.5" /> Practice Mock
                </Link>

                <button
                  type="button"
                  onClick={() => toggleSave(j, j.saved_status === "saved" ? "unsave" : "saved")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition",
                    j.saved_status === "saved"
                      ? "border-slate-200 bg-indigo-600 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  )}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  {j.saved_status === "saved" ? "Saved" : "Save"}
                </button>

                {j.external_apply_url ? (
                  <a
                    href={j.external_apply_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleApplyOnPortal(j)}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm transition",
                      j.saved_status === "applied"
                        ? "border border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700"
                        : "bg-gradient-to-r from-indigo-600 to-cyan-600 text-white hover:opacity-95"
                    )}
                  >
                    {j.saved_status === "applied" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <ExternalLink className="h-3.5 w-3.5" />
                    )}
                    {j.saved_status === "applied"
                      ? "Applied · Open Portal"
                      : "Apply now on portal"}
                  </a>
                ) : (
                  <Link
                    href={`/career/${j.id}/portal`}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm transition",
                      j.saved_status === "applied"
                        ? "border border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700"
                        : "bg-gradient-to-r from-indigo-600 to-cyan-600 text-white hover:opacity-95"
                    )}
                  >
                    {j.saved_status === "applied" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <ExternalLink className="h-3.5 w-3.5" />
                    )}
                    {j.saved_status === "applied"
                      ? "Applied · View Portal"
                      : "Apply now on portal"}
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
