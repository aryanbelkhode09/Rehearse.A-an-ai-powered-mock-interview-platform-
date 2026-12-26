"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

interface WeaknessProfile {
  sessions_analyzed: number;
  clarity_score: number;
  confidence_score: number;
  structure_score: number;
  priority_area: string;
  recurring_patterns: string[];
  recommended_exercise: string;
  action_url: string;
}

function barColor(score: number) {
  if (score >= 72) return "bg-emerald-500";
  if (score >= 55) return "bg-amber-500";
  return "bg-rose-500";
}

export function WeaknessDetectorCard() {
  const [profile, setProfile] = useState<WeaknessProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<WeaknessProfile>("/interviews/weakness-profile")
      .then(setProfile)
      .catch(() => setProfile(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="liquid-glass flex h-44 items-center justify-center rounded-[24px] p-6">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!profile) return null;

  const metrics = [
    { label: "Answer clarity", score: profile.clarity_score },
    { label: "Confidence", score: profile.confidence_score },
    { label: "Answer structure", score: profile.structure_score },
  ];

  return (
    <section className="liquid-glass-strong rounded-[24px] p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-700">
            <AlertCircle className="h-3 w-3" />
            Personal Weakness Detector
          </span>
          <h2 className="mt-2 text-lg font-extrabold text-slate-900">
            Your Interview Performance Profile
          </h2>
          <p className="text-xs text-slate-500">
            Based on {profile.sessions_analyzed} completed mock interview
            {profile.sessions_analyzed === 1 ? "" : "s"} — recurring patterns across sessions.
          </p>
        </div>

        <span className="rounded-full border border-amber-300/70 bg-amber-50/90 px-3 py-1 text-xs font-bold text-amber-800">
          Priority: {profile.priority_area}
        </span>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div className="space-y-3.5">
          {metrics.map((m) => (
            <div key={m.label}>
              <div className="mb-1 flex items-center justify-between text-xs font-semibold">
                <span className="text-slate-700">{m.label}</span>
                <span className="font-mono font-bold text-slate-900">{m.score}/100</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-200/80">
                <div
                  className={cn("h-full rounded-full transition-all", barColor(m.score))}
                  style={{ width: `${Math.max(4, m.score)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-white/80 bg-white/60 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Your Recurring Patterns
          </p>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
            {profile.recurring_patterns.map((pat, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                <span>{pat}</span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-indigo-700">
              {profile.recommended_exercise}
            </span>
            <Link
              href={profile.action_url}
              className="spring-press inline-flex items-center gap-1 rounded-full bg-indigo-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-indigo-700"
            >
              Fix Now <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
