"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  MapPin,
  Mic2,
  Send,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { cn, getScoreBadgeClasses } from "@/lib/utils";

interface ResumeOption {
  id: string;
  title: string;
  is_primary: boolean;
  ats_score: number | null;
}

interface JobPortalDetail {
  id: string;
  title: string;
  company: string;
  location: string;
  work_mode: string;
  job_type: string;
  status: string;
  description: string;
  required_skills: string[];
  matched_skills: string[];
  missing_skills: string[];
  match_score: number;
  readiness_tag: string;
  posted_by_org: boolean;
  org_logo_url: string | null;
  org_description: string | null;
  org_location: string | null;
  external_apply_url: string | null;
  saved_status: string | null;
  has_applied: boolean;
  application_status: string | null;
  applied_at: string | null;
  applied_resume_id: string | null;
  posted_at: string;
  resumes: ResumeOption[];
}

export default function JobApplicationPortalPage() {
  const params = useParams<{ jobId: string }>();
  const jobId = params?.jobId;
  const { user } = useAuth();

  const [job, setJob] = useState<JobPortalDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedResumeId, setSelectedResumeId] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [coverNote, setCoverNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    application_id: string;
    applied_at: string;
    status: string;
  } | null>(null);

  const load = useCallback(async () => {
    if (!jobId) return;
    try {
      const data = await apiRequest<JobPortalDetail>(`/career/jobs/${jobId}`);
      setJob(data);
      const defaultResume =
        data.applied_resume_id ||
        data.resumes.find((r) => r.is_primary)?.id ||
        data.resumes[0]?.id ||
        "";
      setSelectedResumeId(defaultResume);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load job portal.");
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobId || submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        application_id: string;
        applied_at: string;
        status: string;
        resume_id: string | null;
      }>(`/career/jobs/${jobId}/apply`, {
        method: "POST",
        body: JSON.stringify({
          resume_id: selectedResumeId || undefined,
          portfolio_url: portfolioUrl.trim() || undefined,
          cover_note: coverNote.trim() || undefined,
        }),
      });
      setSubmittedReceipt({
        application_id: res.application_id,
        applied_at: res.applied_at,
        status: res.status,
      });
      setJob((prev) =>
        prev
          ? {
              ...prev,
              has_applied: true,
              saved_status: "applied",
              application_status: res.status,
              applied_at: res.applied_at,
              applied_resume_id: res.resume_id,
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Application submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-80 items-center justify-center gap-2 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <span className="text-sm font-medium">Opening application portal…</span>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="mx-auto max-w-2xl rounded-[24px] border border-slate-200 bg-white p-10 text-center shadow-sm">
        <Briefcase className="mx-auto h-10 w-10 text-slate-400" />
        <h1 className="mt-3 text-lg font-bold text-slate-900">Portal Listing Not Found</h1>
        <p className="mt-1 text-sm text-slate-500">{error || "This role may have been closed or removed."}</p>
        <Link
          href="/career"
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Career Hub
        </Link>
      </div>
    );
  }

  const companyInitials = job.company
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/career"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 transition hover:text-indigo-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Career Hub
        </Link>

        {job.external_apply_url && (
          <a
            href={job.external_apply_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-cyan-200 bg-cyan-50 px-4 py-1.5 text-xs font-bold text-cyan-700 transition hover:bg-cyan-100"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open External Company Site
          </a>
        )}
      </div>

      {/* Company Portal Hero Header */}
      <div className="rounded-[28px] bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-xl sm:p-8">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div className="flex items-start gap-4">
            {job.org_logo_url ? (
              <img
                src={job.org_logo_url}
                alt={job.company}
                className="h-16 w-16 shrink-0 rounded-2xl border border-white/25 bg-white object-cover shadow-lg"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-gradient-to-br from-indigo-500 to-cyan-500 text-xl font-extrabold text-white shadow-lg">
                {companyInitials || <Building2 className="h-7 w-7" />}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-cyan-200">
                  {job.posted_by_org ? "Partner Org Portal" : "Campus Application Portal"}
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-200">
                  {job.job_type === "internship" ? "Internship" : "Full-Time"}
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide capitalize text-slate-200">
                  {job.work_mode}
                </span>
              </div>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                {job.title}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                <span className="font-bold text-white">{job.company}</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {job.location}
                </span>
              </p>
            </div>
          </div>

          <div className="shrink-0 rounded-2xl border border-white/15 bg-white/10 px-5 py-3 text-center backdrop-blur-md">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-300">
              Your Role Match
            </p>
            <p className="mt-0.5 text-3xl font-extrabold text-cyan-300">
              {job.match_score}%
            </p>
            <p className="text-[10px] font-bold text-emerald-300">{job.readiness_tag}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: Role Details & Skills */}
        <div className="space-y-5 lg:col-span-2">
          <div className="liquid-glass rounded-[24px] p-6">
            <h2 className="text-sm font-bold text-slate-900">About This Role</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {job.description || "Join the engineering team to build high-impact products."}
            </p>
            {job.org_description && (
              <div className="mt-4 border-t border-slate-200/70 pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  About {job.company}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {job.org_description}
                </p>
              </div>
            )}
          </div>

          <div className="liquid-glass rounded-[24px] p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Required Skills</h2>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                  getScoreBadgeClasses(job.match_score)
                )}
              >
                {job.matched_skills.length}/{job.required_skills.length} Matched
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {job.matched_skills.map((sk) => (
                <span
                  key={sk}
                  className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                >
                  ✓ {sk}
                </span>
              ))}
              {job.missing_skills.map((sk) => (
                <span
                  key={sk}
                  className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700"
                >
                  + {sk}
                </span>
              ))}
            </div>

            <Link
              href={`/interviews?role=${encodeURIComponent(job.title)}`}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100"
            >
              <Mic2 className="h-4 w-4" />
              Practice Mock Interview for {job.title}
            </Link>
          </div>
        </div>

        {/* Right: Official Application Submission Form */}
        <div className="lg:col-span-3">
          <div className="liquid-glass-strong rounded-[26px] p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Apply to {job.company}
                </h2>
                <p className="text-xs text-slate-500">
                  Application Portal for {job.title}
                </p>
              </div>
              {job.has_applied && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Applied · {job.application_status || "submitted"}
                </span>
              )}
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3.5 py-2.5 text-[11px] font-medium text-emerald-800">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              Privacy Protected: Only your selected resume &amp; match readiness are shared — never your private mock interview videos or transcripts.
            </div>

            {submittedReceipt && (
              <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
                <p className="flex items-center gap-2 font-bold">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  Application submitted to {job.company}!
                </p>
                <p className="mt-1 text-xs text-emerald-800">
                  Status: <strong className="capitalize">{submittedReceipt.status}</strong> · Reference ID:{" "}
                  <span className="font-mono">{submittedReceipt.application_id.slice(0, 8)}</span>
                </p>
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Full Name
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={user?.full_name || ""}
                    className="w-full rounded-xl border border-slate-200 bg-slate-100/80 px-3.5 py-2.5 text-sm text-slate-700"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Email Address
                  </label>
                  <input
                    type="email"
                    readOnly
                    value={user?.email || ""}
                    className="w-full rounded-xl border border-slate-200 bg-slate-100/80 px-3.5 py-2.5 text-sm text-slate-700"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Attach Resume
                  </label>
                  <Link
                    href="/resumes"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline"
                  >
                    <FileText className="h-3 w-3" />
                    Manage Resumes
                  </Link>
                </div>
                {job.resumes.length > 0 ? (
                  <select
                    value={selectedResumeId}
                    onChange={(e) => setSelectedResumeId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {job.resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                        {r.is_primary ? " (Primary)" : ""}
                        {r.ats_score ? ` · ATS ${Math.round(r.ats_score)}%` : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 px-4 py-3 text-xs text-amber-800">
                    No resume uploaded yet. You can still apply now, or{" "}
                    <Link href="/resumes" className="font-bold underline">
                      upload your resume first
                    </Link>{" "}
                    for stronger consideration.
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Portfolio / GitHub / LinkedIn (Optional)
                </label>
                <div className="relative">
                  <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="url"
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    placeholder="https://github.com/your-username"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Short Note for Hiring Team (Optional)
                </label>
                <textarea
                  rows={3}
                  value={coverNote}
                  onChange={(e) => setCoverNote(e.target.value)}
                  placeholder={`Share why you're excited about the ${job.title} role at ${job.company}...`}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="spring-press inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:opacity-95 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : job.has_applied ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {job.has_applied
                  ? "Update Submitted Application"
                  : `Submit Application to ${job.company}`}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
