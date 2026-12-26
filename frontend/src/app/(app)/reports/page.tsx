"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Download, FileBarChart2, Loader2, Play, ShieldCheck, Trash2 } from "lucide-react";
import { SoftSkillBotPanel } from "@/components/soft-skill/SoftSkillBotPanel";
import { ApiError, apiDownloadPdf, apiRequest } from "@/lib/api";
import { deleteInterviewRecording } from "@/lib/interviewRecordingStore";
import { cn, getScoreBadgeClasses } from "@/lib/utils";
import type { RecentSessionItem } from "@/types/api";

export default function ReportsHubPage() {
  const [sessions, setSessions] = useState<RecentSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    apiRequest<RecentSessionItem[]>("/interviews/sessions")
      .then((rows) => {
        const completed = rows
          .filter((r) => r.status === "completed")
          .sort((a, b) => (b.overall_score ?? -1) - (a.overall_score ?? -1));
        setSessions(completed);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleDownload = async (s: RecentSessionItem) => {
    setDownloadingId(s.id);
    try {
      await apiDownloadPdf(
        `/interviews/sessions/${s.id}/report/pdf`,
        `RehearseA_Scorecard_${s.role_title.replace(/\s+/g, "_")}.pdf`
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = async (s: RecentSessionItem) => {
    const ok = window.confirm(
      `Delete the "${s.role_title}" mock interview scorecard and its replay data? This cannot be undone.`
    );
    if (!ok) return;
    setErrorMsg("");
    setDeletingId(s.id);
    try {
      await apiRequest(`/interviews/sessions/${s.id}`, { method: "DELETE" });
      await deleteInterviewRecording(s.id);
      setSessions((prev) => prev.filter((item) => item.id !== s.id));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await deleteInterviewRecording(s.id);
        setSessions((prev) => prev.filter((item) => item.id !== s.id));
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : "Could not delete this scorecard."
        );
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          AI Scorecards, Soft-Skill Bot &amp; PDF Reports
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Review 4-axis interview evaluations, webcam soft-skill analytics, transcripts, and export Rehearse.A!-branded PDF scorecards.
        </p>
      </div>

      {/* Live Soft-Skill Bot Calibrator */}
      <SoftSkillBotPanel sessionId={sessions[0]?.id} />

      {/* Scorecards List */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          Completed Interview Scorecards ({sessions.length})
        </h2>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="flex h-40 items-center justify-center gap-2 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <span className="text-sm">Loading scorecards…</span>
          </div>
        ) : sessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
            <FileBarChart2 className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">No scorecards yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Complete a mock interview to unlock your detailed AI scorecard and PDF report.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-col justify-between liquid-glass spring-press rounded-[22px] p-5 transition hover:border-indigo-200 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-400">
                      {new Date(s.created_at).toLocaleDateString()}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-xs font-bold",
                        s.overall_score !== null
                          ? getScoreBadgeClasses(s.overall_score)
                          : "border-slate-200 bg-slate-50 text-slate-500"
                      )}
                    >
                      {s.overall_score ?? "—"} / 100
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-base font-bold text-slate-900">{s.role_title}</h3>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <span className="text-slate-400">Tech: </span>
                      <span className="font-mono font-bold text-slate-800">
                        {s.technical_score ?? "—"}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <span className="text-slate-400">Comm: </span>
                      <span className="font-mono font-bold text-slate-800">
                        {s.communication_score ?? "—"}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <span className="text-slate-400">Clarity: </span>
                      <span className="font-mono font-bold text-slate-800">
                        {s.clarity_score ?? "—"}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                      <span className="text-slate-400">Conf: </span>
                      <span className="font-mono font-bold text-slate-800">
                        {s.confidence_score ?? "—"}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Proctoring Integrity: {s.integrity_score}%
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                  <Link
                    href={`/reports/${s.id}?replay=1#replay`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Replay Interview
                  </Link>
                  <Link
                    href={`/reports/${s.id}`}
                    className="rounded-xl bg-indigo-50 px-3 py-2 text-center text-xs font-bold text-indigo-700 transition hover:bg-indigo-100"
                  >
                    Scorecard
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDownload(s)}
                    disabled={downloadingId === s.id}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {downloadingId === s.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(s)}
                    disabled={deletingId === s.id}
                    title="Delete mock interview"
                    aria-label={`Delete ${s.role_title} scorecard`}
                    className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 transition hover:bg-rose-100 disabled:opacity-60"
                  >
                    {deletingId === s.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
