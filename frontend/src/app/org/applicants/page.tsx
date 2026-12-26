"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Download,
  FileText,
  GraduationCap,
  Loader2,
  Mail,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { apiDownloadPdf, apiRequest } from "@/lib/api";
import { cn, getScoreBadgeClasses } from "@/lib/utils";
import type { OrgApplicant, OrgResumePreview } from "@/types/api";

const STATUS_OPTIONS = [
  { value: "applied", label: "Applied" },
  { value: "shortlisted", label: "Shortlisted" },
  { value: "interviewing", label: "Interviewing" },
  { value: "hired", label: "Hired" },
  { value: "rejected", label: "Rejected" },
];

function OrgApplicantsContent() {
  const searchParams = useSearchParams();
  const [applicants, setApplicants] = useState<OrgApplicant[]>([]);
  const [vacancies, setVacancies] = useState<Array<{ id: string; title: string }>>([]);
  const [jobFilter, setJobFilter] = useState(searchParams.get("job_id") || "");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [resumePreview, setResumePreview] = useState<OrgResumePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (jobFilter) qs.set("job_id", jobFilter);
      if (statusFilter) qs.set("status", statusFilter);
      const query = qs.toString() ? `?${qs.toString()}` : "";
      const res = await apiRequest<{
        applicants: OrgApplicant[];
        vacancies: Array<{ id: string; title: string }>;
      }>(`/org/applicants${query}`);
      setApplicants(res.applicants);
      setVacancies(res.vacancies);
    } finally {
      setLoading(false);
    }
  }, [jobFilter, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const updateApplicant = async (
    appId: string,
    patch: { status?: string; org_notes?: string }
  ) => {
    setSavingId(appId);
    try {
      const updated = await apiRequest<OrgApplicant>(`/org/applications/${appId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setApplicants((prev) => prev.map((a) => (a.id === appId ? updated : a)));
    } finally {
      setSavingId(null);
    }
  };

  const openResume = async (appId: string) => {
    setPreviewLoading(true);
    setPreviewError("");
    try {
      const data = await apiRequest<OrgResumePreview>(
        `/org/applications/${appId}/resume`
      );
      setResumePreview(data);
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : "Resume is not available for this student."
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const downloadResume = async (appRow: OrgApplicant) => {
    const safeName = appRow.student_name.replace(/[^a-zA-Z0-9_-]+/g, "_");
    await apiDownloadPdf(
      `/org/applications/${appRow.id}/resume?download=true`,
      `${safeName}_Resume.pdf`
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1 text-[11px] font-bold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            Student resumes &amp; match score only
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
            Applied Students
          </h1>
          <p className="text-sm text-slate-600">
            Manage applications, review resumes, and shortlist candidates by match score.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={jobFilter}
            onChange={(e) => setJobFilter(e.target.value)}
            className="rounded-xl border border-white/80 bg-white/85 px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs outline-none"
          >
            <option value="">All Vacancies</option>
            {vacancies.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-white/80 bg-white/85 px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs outline-none"
          >
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {previewError && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
          <span>{previewError}</span>
          <button type="button" onClick={() => setPreviewError("")}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex h-60 items-center justify-center gap-2 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <span className="text-sm">Loading applicants…</span>
        </div>
      ) : applicants.length === 0 ? (
        <div className="liquid-glass rounded-[24px] p-12 text-center">
          <Users className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-3 text-base font-bold text-slate-800">No matching applicants</p>
          <p className="mt-1 text-sm text-slate-500">
            Adjust filters or wait for students to apply to your open vacancies.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {applicants.map((a) => (
            <div key={a.id} className="liquid-glass rounded-[24px] p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-lg font-extrabold text-slate-900">{a.student_name}</h3>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-xs font-extrabold",
                        getScoreBadgeClasses(a.match_score)
                      )}
                    >
                      {a.match_score}/100 · {a.readiness_tag}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-indigo-700">{a.job_title}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" />
                      {a.student_email}
                    </span>
                    {a.student_college && (
                      <span className="inline-flex items-center gap-1">
                        <GraduationCap className="h-3.5 w-3.5" />
                        {a.student_college}
                        {a.student_graduation_year ? ` (${a.student_graduation_year})` : ""}
                      </span>
                    )}
                  </div>

                  {/* Visual 1-100 Match Meter */}
                  <div className="mt-3 max-w-sm">
                    <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-600">
                      <span>Match Score</span>
                      <span className="font-mono font-bold text-slate-900">{a.match_score} / 100</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          a.match_score >= 78
                            ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                            : a.match_score >= 60
                            ? "bg-gradient-to-r from-indigo-500 to-cyan-500"
                            : "bg-gradient-to-r from-amber-500 to-orange-500"
                        )}
                        style={{ width: `${Math.min(100, Math.max(1, a.match_score))}%` }}
                      />
                    </div>
                  </div>

                  {/* Matched & Missing Skills */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {a.matched_skills.map((sk) => (
                      <span
                        key={sk}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700"
                      >
                        ✓ {sk}
                      </span>
                    ))}
                    {a.missing_skills.map((sk) => (
                      <span
                        key={sk}
                        className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Actions: Status Manager + Resume Only */}
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[200px]">
                  <select
                    value={a.status}
                    disabled={savingId === a.id}
                    onChange={(e) => updateApplicant(a.id, { status: e.target.value })}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-xs outline-none focus:border-indigo-500"
                  >
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        Status: {o.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={!a.has_resume || previewLoading}
                    onClick={() => openResume(a.id)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {a.has_resume ? "View Resume" : "No Resume Attached"}
                  </button>

                  {a.has_resume && (
                    <button
                      type="button"
                      onClick={() => downloadResume(a)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Resume PDF
                    </button>
                  )}
                </div>
              </div>

              {/* Recruiter Notes */}
              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200/70 pt-3">
                <input
                  type="text"
                  value={notesDraft[a.id] ?? a.org_notes}
                  onChange={(e) => setNotesDraft((prev) => ({ ...prev, [a.id]: e.target.value }))}
                  placeholder="Add private recruiter note (e.g., strong SQL project)…"
                  className="flex-1 rounded-xl border border-slate-200 bg-white/80 px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  disabled={savingId === a.id}
                  onClick={() =>
                    updateApplicant(a.id, { org_notes: notesDraft[a.id] ?? a.org_notes })
                  }
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Save Note
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Resume Preview Modal (Resume ONLY — no interview transcripts/logs) */}
      {resumePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div className="liquid-glass-strong max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-[28px] p-6 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {resumePreview.student_name} — Resume
                </h2>
                <p className="text-xs text-slate-500">
                  {resumePreview.resume_title} · Match Score:{" "}
                  <strong className="text-indigo-700">{resumePreview.match_score}/100</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResumePreview(null)}
                className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {resumePreview.structured_data?.summary && (
              <div className="mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Summary
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">
                  {resumePreview.structured_data.summary}
                </p>
              </div>
            )}

            {(resumePreview.structured_data?.skills || []).length > 0 && (
              <div className="mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Skills
                </h3>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {resumePreview.structured_data.skills?.map((sk) => (
                    <span
                      key={sk}
                      className="rounded-lg bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {(resumePreview.structured_data?.projects || []).length > 0 && (
              <div className="mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Projects
                </h3>
                <div className="mt-1.5 space-y-2">
                  {resumePreview.structured_data.projects?.map((p, idx) => (
                    <div key={idx} className="rounded-xl bg-white/80 p-3 text-xs">
                      <p className="font-bold text-slate-900">
                        {p.name}{" "}
                        {p.tech_stack && (
                          <span className="font-normal text-slate-500">· {p.tech_stack}</span>
                        )}
                      </p>
                      {p.description && <p className="mt-1 text-slate-600">{p.description}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(resumePreview.structured_data?.education || []).length > 0 && (
              <div className="mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Education
                </h3>
                <div className="mt-1.5 space-y-1.5 text-xs text-slate-700">
                  {resumePreview.structured_data.education?.map((ed, idx) => (
                    <p key={idx}>
                      <strong>{ed.degree}</strong> — {ed.institution} ({ed.year})
                      {ed.gpa ? ` · GPA ${ed.gpa}` : ""}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {resumePreview.raw_text && !resumePreview.structured_data?.summary && (
              <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-700">
                {resumePreview.raw_text}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrgApplicantsPage() {
  return (
    <Suspense>
      <OrgApplicantsContent />
    </Suspense>
  );
}
