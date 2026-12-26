"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { apiDownloadPdf, apiRequest } from "@/lib/api";
import { cn, getScoreBadgeClasses } from "@/lib/utils";
import type { JobDescription, ResumeRecord } from "@/types/api";

export default function ResumeDetailAnalyserPage() {
  const params = useParams<{ id: string }>();
  const resumeId = params?.id;

  const [resume, setResume] = useState<ResumeRecord | null>(null);
  const [jds, setJds] = useState<JobDescription[]>([]);
  const [selectedJdId, setSelectedJdId] = useState("");
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!resumeId) return;
    try {
      const [r, j] = await Promise.all([
        apiRequest<ResumeRecord>(`/resumes/${resumeId}`),
        apiRequest<JobDescription[]>("/jds"),
      ]);
      setResume(r);
      setJds(j);
      setSelectedJdId(r.target_jd_id || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load resume.");
    } finally {
      setLoading(false);
    }
  }, [resumeId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAnalyze = async () => {
    if (!resume) return;
    setAnalyzing(true);
    setError("");
    try {
      const updated = await apiRequest<ResumeRecord>(`/resumes/${resume.id}/analyze`, {
        method: "POST",
        body: JSON.stringify({ jd_id: selectedJdId || null }),
      });
      setResume(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!resume) return;
    setDownloading(true);
    try {
      await apiDownloadPdf(`/resumes/${resume.id}/pdf`, `RehearseA_${resume.title}.pdf`);
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-80 items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <span className="text-sm">Loading AI Resume Analyser…</span>
      </div>
    );
  }

  if (!resume) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error || "Resume not found."}
      </div>
    );
  }

  const fb = resume.analysis_feedback || {};
  const score = resume.ats_score ?? fb.ats_score ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/resumes"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Resumes
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            {resume.title}
          </h1>
          <p className="text-xs text-slate-500">
            AI-powered ATS report · Engine:{" "}
            <span className="font-semibold uppercase">
              {fb.ai_provider || "heuristic"}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={downloading}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          {downloading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          Download ATS PDF
        </button>
      </div>

      {/* Re-analyze Bar */}
      <div className="flex flex-col gap-3 liquid-glass rounded-[20px] p-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Compare Against Target Job Description
          </label>
          <select
            value={selectedJdId}
            onChange={(e) => setSelectedJdId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
          >
            <option value="">General Software Engineer (Fresher)</option>
            {jds.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} {j.company ? `— ${j.company}` : ""}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={handleAnalyze}
          disabled={analyzing}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs  hover:opacity-95 disabled:opacity-60 sm:mt-5"
        >
          {analyzing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Re-Analyze Resume
        </button>
      </div>

      {/* Score Banner */}
      <section className="grid gap-5 md:grid-cols-4">
        <div className="rounded-xl bg-gradient-to-br from-slate-900 to-indigo-950 p-6 text-white shadow-md md:col-span-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            ATS Match Score
          </span>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="text-5xl font-semibold">{score}</span>
            <span className="text-base text-slate-400">/100</span>
          </div>
          <span
            className={cn(
              "mt-3 inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold",
              getScoreBadgeClasses(score)
            )}
          >
            {score >= 80 ? "Interview Ready" : score >= 65 ? "Good Baseline" : "Needs Polish"}
          </span>
        </div>

        <div className="flex flex-col justify-between liquid-glass liquid-sheen rounded-[24px] p-6 md:col-span-3">
          <div>
            <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900">
              <FileText className="h-4 w-4 text-indigo-600" />
              AI Executive Summary
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {fb.summary || "Run analysis to generate tailored insights."}
            </p>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 text-center">
            <div>
              <p className="text-xl font-semibold text-slate-900">{fb.word_count ?? "—"}</p>
              <p className="text-[11px] font-medium text-slate-500">Words</p>
            </div>
            <div>
              <p className="text-xl font-semibold text-emerald-600">{fb.metrics_detected ?? 0}</p>
              <p className="text-[11px] font-medium text-slate-500">Impact Metrics</p>
            </div>
            <div>
              <p className="text-xl font-semibold text-indigo-600">
                {fb.action_verbs_detected ?? 0}
              </p>
              <p className="text-[11px] font-medium text-slate-500">Action Verbs</p>
            </div>
          </div>
        </div>
      </section>

      {/* Keywords */}
      <section className="grid gap-5 md:grid-cols-2">
        <div className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm">
          <h2 className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Matched Keywords ({fb.matched_keywords?.length || 0})
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {(fb.matched_keywords || []).map((kw) => (
              <span
                key={kw}
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
              >
                {kw}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
          <h2 className="inline-flex items-center gap-2 text-sm font-bold text-amber-800">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Missing JD Keywords ({fb.missing_keywords?.length || 0})
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {(fb.missing_keywords || []).length === 0 ? (
              <p className="text-xs text-slate-500">
                Awesome — no major keyword gaps detected!
              </p>
            ) : (
              (fb.missing_keywords || []).map((kw) => (
                <span
                  key={kw}
                  className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"
                >
                  + {kw}
                </span>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Formatting Fixes & Impact Rewrites */}
      <section className="grid gap-5 md:grid-cols-2">
        <div className="liquid-glass spring-press rounded-[22px] p-5">
          <h2 className="text-sm font-bold text-slate-900">Formatting &amp; ATS Fixes</h2>
          <ul className="mt-3 space-y-2.5">
            {(fb.formatting_fixes || []).map((fix, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                {fix}
              </li>
            ))}
          </ul>
        </div>

        <div className="liquid-glass spring-press rounded-[22px] p-5">
          <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
            <TrendingUp className="h-4 w-4 text-indigo-600" />
            Impact Metric Upgrades
          </h2>
          <div className="mt-3 space-y-3">
            {(fb.impact_suggestions || []).map((s, i) => (
              <div key={i} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                <p className="text-rose-600 line-through">Before: {s.before}</p>
                <p className="mt-1.5 font-semibold text-emerald-700">After: {s.after}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
