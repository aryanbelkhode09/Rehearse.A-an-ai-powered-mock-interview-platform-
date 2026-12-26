"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Download,
  FileText,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { apiDownloadPdf, apiRequest, apiUpload } from "@/lib/api";
import { cn, getScoreBadgeClasses } from "@/lib/utils";
import type { JobDescription, ResumeRecord } from "@/types/api";

export default function ResumesHubPage() {
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [jds, setJds] = useState<JobDescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Upload state
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadJdId, setUploadJdId] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showUpload, setShowUpload] = useState(false);

  // JD form state
  const [showJdModal, setShowJdModal] = useState(false);
  const [jdTitle, setJdTitle] = useState("");
  const [jdCompany, setJdCompany] = useState("");
  const [jdText, setJdText] = useState("");
  const [jdDifficulty, setJdDifficulty] = useState("medium");
  const [savingJd, setSavingJd] = useState(false);

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const [r, j] = await Promise.all([
        apiRequest<ResumeRecord[]>("/resumes"),
        apiRequest<JobDescription[]>("/jds"),
      ]);
      setResumes(r);
      setJds(j);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load resumes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      if (uploadTitle.trim()) fd.append("title", uploadTitle.trim());
      if (uploadJdId) fd.append("target_jd_id", uploadJdId);
      await apiUpload<ResumeRecord>("/resumes/upload", fd);
      setShowUpload(false);
      setSelectedFile(null);
      setUploadTitle("");
      setUploadJdId("");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleCreateJd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingJd(true);
    setError("");
    try {
      await apiRequest<JobDescription>("/jds", {
        method: "POST",
        body: JSON.stringify({
          title: jdTitle,
          company: jdCompany || undefined,
          raw_text: jdText,
          difficulty: jdDifficulty,
        }),
      });
      setShowJdModal(false);
      setJdTitle("");
      setJdCompany("");
      setJdText("");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save JD.");
    } finally {
      setSavingJd(false);
    }
  };

  const handleDeleteResume = async (id: string) => {
    await apiRequest(`/resumes/${id}`, { method: "DELETE" });
    setResumes((prev) => prev.filter((r) => r.id !== id));
  };

  const handleDeleteJd = async (id: string) => {
    await apiRequest(`/jds/${id}`, { method: "DELETE" });
    setJds((prev) => prev.filter((j) => j.id !== id));
  };

  if (loading) {
    return (
      <div className="flex h-80 items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <span className="text-sm font-medium">Loading Resume &amp; JD Studio…</span>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Resume Builder &amp; AI Analyser
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Build ATS-friendly resumes from scratch or upload PDF/DOCX to match against target job descriptions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setShowUpload((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <Upload className="h-4 w-4 text-indigo-600" />
            Upload PDF / DOCX
          </button>
          <Link
            href="/resumes/builder"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs  transition hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            Build ATS Resume
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Upload Drawer */}
      {showUpload && (
        <form
          onSubmit={handleUpload}
          className="rounded-xl border border-slate-200 bg-slate-50 p-6 shadow-sm"
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Upload Existing Resume (PDF / DOCX / TXT)
            </h2>
            <button
              type="button"
              onClick={() => setShowUpload(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-600">
                Resume File
              </label>
              <input
                type="file"
                required
                accept=".pdf,.docx,.txt"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-indigo-700"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-600">
                Title (optional)
              </label>
              <input
                type="text"
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Backend SDE Resume"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-600">
                Target JD (optional)
              </label>
              <select
                value={uploadJdId}
                onChange={(e) => setUploadJdId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
              >
                <option value="">General Software Role</option>
                {jds.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} {j.company ? `— ${j.company}` : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Upload &amp; Run ATS Analysis
            </button>
          </div>
        </form>
      )}

      {/* Resumes Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Your Resumes ({resumes.length})</h2>
        </div>

        {resumes.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white py-14 text-center">
            <FileText className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">No resumes yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Build an ATS-friendly resume or upload a PDF/DOCX to get instant AI feedback.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {resumes.map((r) => {
              const missingCount = r.analysis_feedback?.missing_keywords?.length || 0;
              return (
                <div
                  key={r.id}
                  className="flex flex-col justify-between liquid-glass spring-press rounded-[22px] p-5 transition hover:border-slate-200 hover:shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                        {r.source_type === "uploaded" ? "Uploaded" : "ATS Builder"}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-xs font-bold",
                          r.ats_score !== null
                            ? getScoreBadgeClasses(r.ats_score)
                            : "border-slate-200 bg-slate-50 text-slate-500"
                        )}
                      >
                        ATS {r.ats_score ?? "—"}
                      </span>
                    </div>

                    <h3 className="mt-3 text-base font-bold text-slate-900">{r.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500 line-clamp-2">
                      {r.analysis_feedback?.summary || "Click Analyze to generate JD-tailored suggestions."}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(r.analysis_feedback?.matched_keywords || []).slice(0, 4).map((kw) => (
                        <span
                          key={kw}
                          className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700"
                        >
                          {kw}
                        </span>
                      ))}
                      {missingCount > 0 && (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                          +{missingCount} missing
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
                    <Link
                      href={`/resumes/${r.id}`}
                      className="flex-1 rounded-xl bg-slate-100 px-3 py-2 text-center text-xs font-bold text-indigo-700 transition hover:bg-slate-100"
                    >
                      AI Analyser
                    </Link>
                    <button
                      type="button"
                      onClick={() => apiDownloadPdf(`/resumes/${r.id}/pdf`, `RehearseA_${r.title}.pdf`)}
                      title="Download ATS PDF"
                      className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteResume(r.id)}
                      title="Delete resume"
                      className="rounded-xl border border-slate-200 bg-white p-2 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Target Job Descriptions */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Target Job Descriptions ({jds.length})
            </h2>
            <p className="text-xs text-slate-500">
              Save JDs to tailor keyword matching and future 3-round mock interviews.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowJdModal((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add JD
          </button>
        </div>

        {showJdModal && (
          <form
            onSubmit={handleCreateJd}
            className="liquid-glass liquid-sheen rounded-[24px] p-6"
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <input
                type="text"
                required
                value={jdTitle}
                onChange={(e) => setJdTitle(e.target.value)}
                placeholder="Role title (e.g. Backend Engineer)"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
              />
              <input
                type="text"
                value={jdCompany}
                onChange={(e) => setJdCompany(e.target.value)}
                placeholder="Company (optional)"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
              />
              <select
                value={jdDifficulty}
                onChange={(e) => setJdDifficulty(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
              >
                <option value="easy">Easy (Intern / Campus)</option>
                <option value="medium">Medium (SDE-1)</option>
                <option value="hard">Hard (Product / High-bar)</option>
              </select>
            </div>
            <textarea
              required
              minLength={20}
              rows={4}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste the full Job Description here (required skills, responsibilities, preferred tech stack)…"
              className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowJdModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingJd}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {savingJd && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save &amp; Extract Skills
              </button>
            </div>
          </form>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {jds.map((j) => (
            <div
              key={j.id}
              className="liquid-glass spring-press rounded-[22px] p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <Briefcase className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{j.title}</h3>
                    <p className="text-xs text-slate-500">
                      {j.company || "Target Company"} · <span className="capitalize">{j.difficulty}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteJd(j.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600 line-clamp-2">
                {j.raw_text}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(j.parsed_skills?.required || []).map((sk) => (
                  <span
                    key={sk}
                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700"
                  >
                    {sk}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
